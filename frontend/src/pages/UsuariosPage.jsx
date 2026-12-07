import { useEffect, useState } from "react"
import { Link } from "react-router-dom"
import { motion, AnimatePresence } from "framer-motion"
import {
  ShieldCheck,
  UserPlus,
  Pencil,
  Power,
  X,
  Loader2,
  Check,
  Mail,
  User,
  KeyRound,
  ArrowLeft,
} from "lucide-react"
import { api } from "../services/api"
import { isOsiRole, isAdminRole, setStoredUser, useStoredUser } from "../lib/auth"
import { isPasswordSecure, passwordChecks } from "../lib/password"

const MODULOS = [
  { id: "catalogo", label: "Catálogo" },
  { id: "cotizador", label: "Cotizador" },
  { id: "precios", label: "Gestión de Precios" },
  { id: "usuarios", label: "Usuarios y Seguridad" },
]

const ROLES = [
  { id: "admin", label: "Administrador" },
  { id: "ventas", label: "Ventas" },
  { id: "osi", label: "Seguridad (OSI)" },
]

const ROL_BADGE = {
  admin: "bg-emerald-500/15 text-emerald-600 ring-emerald-500/30",
  ventas: "bg-amber-400/15 text-amber-600 ring-amber-400/30",
  osi: "bg-sky-500/15 text-sky-600 ring-sky-500/30",
}

const inputClass =
  "w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm text-navy outline-none transition focus:border-brand-green focus:bg-white focus:ring-2 focus:ring-brand-green/20"

const EMPTY_FORM = {
  id: null,
  nombre: "",
  email: "",
  password: "",
  rol: "ventas",
  permisos: ["catalogo", "cotizador"],
  estado: 1,
}

function UsuariosPage() {
  const user = useStoredUser()
  const autorizado = isOsiRole(user) || isAdminRole(user)

  const [usuarios, setUsuarios] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [notice, setNotice] = useState("")
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState(EMPTY_FORM)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState("")

  const cargar = async () => {
    setLoading(true)
    try {
      const lista = await api.getUsuarios()
      setUsuarios(lista)
      setError("")
    } catch (err) {
      setError(err.message || "No se pudieron cargar los usuarios.")
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (autorizado) cargar()
    else setLoading(false)
  }, [autorizado])

  const showNotice = (msg) => {
    setNotice(msg)
    setTimeout(() => setNotice(""), 5000)
  }

  const openCreate = () => {
    setEditing(null)
    setForm(EMPTY_FORM)
    setFormError("")
    setModalOpen(true)
  }

  const openEdit = (u) => {
    setEditing(u)
    setForm({
      id: u.id,
      nombre: u.nombre,
      email: u.email,
      password: "",
      rol: u.rol,
      permisos: u.permisos || [],
      estado: u.estado,
    })
    setFormError("")
    setModalOpen(true)
  }

  const togglePermiso = (modulo) =>
    setForm((f) => ({
      ...f,
      permisos: f.permisos.includes(modulo)
        ? f.permisos.filter((m) => m !== modulo)
        : [...f.permisos, modulo],
    }))

  const handleSubmit = async (e) => {
    e.preventDefault()
    setFormError("")

    if (!form.nombre.trim() || !form.email.trim()) {
      setFormError("Nombre y correo son obligatorios.")
      return
    }
    if (!editing && form.password.length < 8) {
      setFormError("La contraseña temporal debe tener al menos 8 caracteres.")
      return
    }
    if (editing && form.password && !isPasswordSecure(form.password)) {
      setFormError("La nueva contraseña no cumple con los requisitos de seguridad.")
      return
    }

    setSaving(true)
    try {
      if (editing) {
        const payload = {
          nombre: form.nombre.trim(),
          email: form.email.trim(),
          rol: form.rol,
          permisos: form.permisos,
          estado: form.estado,
        }
        if (form.password) payload.password = form.password
        const updated = await api.updateUsuario(editing.id, payload)
        setUsuarios((prev) => prev.map((u) => (u.id === updated.id ? updated : u)))
        if (updated.id === user?.id) {
          setStoredUser({
            nombre: updated.nombre,
            email: updated.email,
            rol: updated.rol,
            permisos: Array.isArray(updated.permisos) ? updated.permisos : [],
            estado: updated.estado,
          })
        }
        showNotice("Usuario actualizado correctamente.")
      } else {
        const creado = await api.createUsuario({
          nombre: form.nombre.trim(),
          email: form.email.trim(),
          password: form.password,
          rol: form.rol,
          permisos: form.permisos,
        })
        setUsuarios((prev) => [...prev, creado])
        showNotice("Usuario creado. Deberá cambiar su contraseña en el primer ingreso.")
      }
      setModalOpen(false)
      setForm(EMPTY_FORM)
      setEditing(null)
    } catch (err) {
      setFormError(err.message || "No se pudo guardar el usuario.")
    } finally {
      setSaving(false)
    }
  }

  const cambiarEstado = async (u) => {
    const nuevoEstado = u.estado === 1 ? 0 : 1
    if (
      !window.confirm(
        nuevoEstado === 0
          ? `¿Dar de baja al usuario "${u.nombre}"?`
          : `¿Reactivar al usuario "${u.nombre}"?`
      )
    ) {
      return
    }
    try {
      const updated = await api.setUsuarioEstado(u.id, nuevoEstado)
      setUsuarios((prev) => prev.map((item) => (item.id === updated.id ? updated : item)))
      showNotice(nuevoEstado === 1 ? "Usuario reactivado." : "Usuario dado de baja.")
    } catch (err) {
      setError(err.message || "No se pudo cambiar el estado del usuario.")
      setTimeout(() => setError(""), 5000)
    }
  }

  if (!autorizado) {
    return (
      <section className="mx-auto max-w-3xl px-4 py-24 text-center">
        <ShieldCheck className="mx-auto h-14 w-14 text-slate-300" />
        <h1 className="mt-4 text-2xl font-extrabold text-navy">Acceso restringido</h1>
        <p className="mt-2 text-sm text-slate-500">
          Este módulo pertenece al Oficial de Seguridad de la Información (OSI).
        </p>
        <Link
          to="/"
          className="mt-6 inline-flex items-center gap-2 rounded-full bg-brand-green px-5 py-2.5 text-sm font-bold text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          Volver al inicio
        </Link>
      </section>
    )
  }

  return (
    <section className="min-h-screen bg-gradient-to-b from-[#1A1C38]/5 via-slate-100 to-emerald-50/20">
      <div className="relative overflow-hidden bg-[#1A1C38]">
        <div className="pointer-events-none absolute inset-0">
          <div className="absolute -left-20 -top-20 h-72 w-72 rounded-full bg-[#3BB54A]/30 blur-3xl" />
          <div className="absolute -bottom-24 -right-16 h-80 w-80 rounded-full bg-[#EAB308]/20 blur-3xl" />
        </div>
        <div className="relative mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-10 sm:px-6">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-brand-green/40 bg-brand-green/10 px-3 py-1 text-xs font-bold uppercase tracking-widest text-brand-green">
              <ShieldCheck className="h-3.5 w-3.5" />
              Seguridad / OSI
            </span>
            <h1 className="mt-3 text-2xl font-extrabold text-white sm:text-3xl">
              Gestión de Usuarios y Permisos
            </h1>
            <p className="mt-1 text-sm text-slate-300">
              Administra cuentas, roles y módulos autorizados del sistema.
            </p>
          </div>
          <button
            onClick={openCreate}
            className="flex cursor-pointer items-center gap-2 rounded-full bg-brand-green px-5 py-2.5 text-sm font-bold text-white shadow-lg shadow-brand-green/25 transition hover:bg-brand-green-dark"
          >
            <UserPlus className="h-4 w-4" />
            Nuevo usuario
          </button>
        </div>
      </div>

      <div className="mx-auto max-w-7xl px-4 pb-24 pt-8 sm:px-6">
        {error && (
          <p className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-600">
            {error}
          </p>
        )}
        {notice && (
          <p className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-700">
            {notice}
          </p>
        )}

        <div className="overflow-hidden rounded-2xl bg-white shadow-card ring-1 ring-navy/5">
          {loading ? (
            <div className="flex items-center justify-center py-16 text-slate-400">
              <Loader2 className="h-6 w-6 animate-spin" />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[860px] text-left text-sm">
                <thead className="bg-[#1A1C38] text-white">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Usuario</th>
                    <th className="px-4 py-3 font-semibold">Rol</th>
                    <th className="px-4 py-3 font-semibold">Permisos</th>
                    <th className="px-4 py-3 font-semibold">Estado</th>
                    <th className="px-4 py-3 text-center font-semibold">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {usuarios.map((u) => (
                    <tr key={u.id} className="transition hover:bg-slate-50">
                      <td className="px-4 py-3">
                        <p className="font-bold text-navy">{u.nombre}</p>
                        <p className="text-xs text-slate-500">{u.email}</p>
                        {u.debe_cambiar_password && (
                          <span className="mt-1 inline-block rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-700">
                            Debe cambiar contraseña
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-block rounded-full px-2.5 py-1 text-[11px] font-bold ring-1 ${
                            ROL_BADGE[u.rol] || "bg-slate-100 text-slate-600 ring-slate-200"
                          }`}
                        >
                          {ROLES.find((r) => r.id === u.rol)?.label || u.rol}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1">
                          {(u.permisos?.length ? u.permisos : ["—"]).map((m) => (
                            <span
                              key={m}
                              className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600"
                            >
                              {MODULOS.find((x) => x.id === m)?.label || m}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${
                            u.estado === 1
                              ? "bg-emerald-100 text-emerald-700"
                              : "bg-red-100 text-red-600"
                          }`}
                        >
                          {u.estado === 1 ? "Activo" : "Dado de baja"}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-center gap-2">
                          <button
                            onClick={() => openEdit(u)}
                            title="Editar usuario"
                            className="flex cursor-pointer items-center gap-1 rounded-lg bg-navy/5 px-2.5 py-1.5 text-xs font-bold text-navy transition hover:bg-navy/10"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            Editar
                          </button>
                          <button
                            onClick={() => cambiarEstado(u)}
                            title={u.estado === 1 ? "Dar de baja" : "Reactivar"}
                            className={`flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-bold transition ${
                              u.estado === 1
                                ? "bg-red-50 text-red-500 hover:bg-red-100"
                                : "bg-brand-green/10 text-brand-green-dark hover:bg-brand-green/20"
                            }`}
                          >
                            <Power className="h-3.5 w-3.5" />
                            {u.estado === 1 ? "Baja" : "Activar"}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      <AnimatePresence>
        {modalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[140] flex items-center justify-center bg-[#0B0D1F]/75 p-4 backdrop-blur-md"
            onClick={() => !saving && setModalOpen(false)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 16 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 16 }}
              className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-3xl bg-white shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between bg-[#1A1C38] px-6 py-4 text-white">
                <h3 className="flex items-center gap-2 text-lg font-bold">
                  {editing ? <Pencil className="h-5 w-5 text-[#3BB54A]" /> : <UserPlus className="h-5 w-5 text-[#3BB54A]" />}
                  {editing ? "Editar usuario" : "Nuevo usuario"}
                </h3>
                <button
                  onClick={() => setModalOpen(false)}
                  aria-label="Cerrar"
                  className="rounded-full bg-white/10 p-2 transition hover:bg-red-500/80"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <form onSubmit={handleSubmit} className="overflow-y-auto p-6">
                <label className="mb-1 block text-sm font-semibold text-navy">Nombre</label>
                <div className="relative mb-4">
                  <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    value={form.nombre}
                    onChange={(e) => setForm({ ...form, nombre: e.target.value })}
                    className={`${inputClass} pl-10`}
                    placeholder="Nombre completo"
                  />
                </div>

                <label className="mb-1 block text-sm font-semibold text-navy">Correo</label>
                <div className="relative mb-4">
                  <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="email"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    className={`${inputClass} pl-10`}
                    placeholder="usuario@estab.com.bo"
                  />
                </div>

                <label className="mb-1 block text-sm font-semibold text-navy">
                  {editing ? "Restablecer contraseña (opcional)" : "Contraseña temporal"}
                </label>
                <div className="relative mb-1">
                  <KeyRound className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="password"
                    value={form.password}
                    onChange={(e) => setForm({ ...form, password: e.target.value })}
                    autoComplete="new-password"
                    className={`${inputClass} pl-10`}
                    placeholder={editing ? "Dejar vacío para conservarla" : "Mínimo 8 caracteres"}
                  />
                </div>
                {form.password && (
                  <ul className="mb-3 grid gap-1 sm:grid-cols-2">
                    {passwordChecks(form.password).map((c) => (
                      <li
                        key={c.key}
                        className={`flex items-center gap-1 text-[11px] font-semibold ${
                          c.ok ? "text-brand-green-dark" : "text-slate-400"
                        }`}
                      >
                        <Check className={`h-3 w-3 ${c.ok ? "opacity-100" : "opacity-30"}`} />
                        {c.label}
                      </li>
                    ))}
                  </ul>
                )}

                <label className="mb-1 mt-2 block text-sm font-semibold text-navy">Rol</label>
                <select
                  value={form.rol}
                  onChange={(e) => setForm({ ...form, rol: e.target.value })}
                  className={`${inputClass} mb-4`}
                >
                  {ROLES.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.label}
                    </option>
                  ))}
                </select>

                <p className="mb-2 text-sm font-semibold text-navy">Módulos autorizados</p>
                <div className="grid gap-2 sm:grid-cols-2">
                  {MODULOS.map((m) => (
                    <label
                      key={m.id}
                      className={`flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-sm font-semibold transition ${
                        form.permisos.includes(m.id)
                          ? "border-brand-green bg-brand-green/10 text-brand-green-dark"
                          : "border-slate-200 bg-slate-50 text-slate-500"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={form.permisos.includes(m.id)}
                        onChange={() => togglePermiso(m.id)}
                        className="accent-brand-green"
                      />
                      {m.label}
                    </label>
                  ))}
                </div>

                {editing && (
                  <label className="mt-4 flex items-center gap-2 text-sm font-semibold text-navy">
                    <input
                      type="checkbox"
                      checked={form.estado === 1}
                      onChange={(e) =>
                        setForm({ ...form, estado: e.target.checked ? 1 : 0 })
                      }
                      className="accent-brand-green"
                    />
                    Usuario activo
                  </label>
                )}

                {formError && (
                  <p className="mt-4 rounded-lg bg-red-50 px-4 py-2 text-sm font-semibold text-red-600">
                    {formError}
                  </p>
                )}

                <div className="mt-6 flex gap-3">
                  <button
                    type="submit"
                    disabled={saving}
                    className="flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-full bg-brand-green px-4 py-2.5 font-semibold text-white shadow-md shadow-brand-green/20 transition hover:bg-brand-green-dark disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                    {saving ? "Guardando..." : editing ? "Guardar cambios" : "Crear usuario"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    className="cursor-pointer rounded-full border border-slate-200 px-4 py-2.5 font-semibold text-slate-500 transition hover:border-slate-400"
                  >
                    Cancelar
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  )
}

export default UsuariosPage
