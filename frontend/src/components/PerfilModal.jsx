import { useEffect, useState } from "react"
import { motion } from "framer-motion"
import {
  X,
  User,
  Mail,
  ShieldCheck,
  Loader2,
  Check,
  KeyRound,
  Eye,
  EyeOff,
} from "lucide-react"
import { api } from "../services/api"
import { setStoredUser } from "../lib/auth"
import { passwordChecks, passwordStrength, isPasswordSecure } from "../lib/password"

const MODULO_LABEL = {
  catalogo: "Catálogo",
  cotizador: "Cotizador",
  precios: "Gestión de Precios",
  usuarios: "Usuarios y Seguridad",
}

const ROL_LABEL = { admin: "Administrador", ventas: "Ventas", osi: "Seguridad (OSI)" }

const inputClass =
  "w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-4 text-sm text-navy outline-none transition focus:border-brand-green focus:bg-white focus:ring-2 focus:ring-brand-green/20"

function PasswordChecklist({ value }) {
  const { percent } = passwordStrength(value)
  const checks = passwordChecks(value)
  return (
    <div className="mt-2">
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
        <div
          className={`h-full rounded-full transition-all ${
            percent < 60 ? "bg-red-400" : percent < 100 ? "bg-amber-400" : "bg-brand-green"
          }`}
          style={{ width: `${percent}%` }}
        />
      </div>
      <ul className="mt-2 grid gap-1 sm:grid-cols-2">
        {checks.map((c) => (
          <li
            key={c.key}
            className={`flex items-center gap-1.5 text-[11px] font-semibold ${
              c.ok ? "text-brand-green-dark" : "text-slate-400"
            }`}
          >
            <Check className={`h-3 w-3 ${c.ok ? "opacity-100" : "opacity-30"}`} />
            {c.label}
          </li>
        ))}
      </ul>
    </div>
  )
}

function PerfilModal({ onClose }) {
  const [perfil, setPerfil] = useState(null)
  const [nombre, setNombre] = useState("")
  const [email, setEmail] = useState("")
  const [passwordActual, setPasswordActual] = useState("")
  const [nuevaPassword, setNuevaPassword] = useState("")
  const [confirmar, setConfirmar] = useState("")
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [mensaje, setMensaje] = useState("")
  const [error, setError] = useState("")

  useEffect(() => {
    let activo = true
    api
      .getPerfil()
      .then((data) => {
        if (!activo) return
        setPerfil(data)
        setNombre(data.nombre || "")
        setEmail(data.email || "")
      })
      .catch((err) => activo && setError(err.message || "No se pudo cargar el perfil."))
      .finally(() => activo && setLoading(false))
    return () => {
      activo = false
    }
  }, [])

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError("")
    setMensaje("")

    const cambiaPassword = nuevaPassword !== "" || confirmar !== ""
    if (cambiaPassword) {
      if (!isPasswordSecure(nuevaPassword)) {
        setError("La nueva contraseña no cumple con los requisitos de seguridad.")
        return
      }
      if (nuevaPassword !== confirmar) {
        setError("La confirmación no coincide con la nueva contraseña.")
        return
      }
    }

    setSaving(true)
    try {
      const payload = { nombre: nombre.trim(), email: email.trim() }
      if (cambiaPassword) {
        payload.password_actual = passwordActual
        payload.nueva_password = nuevaPassword
        payload.confirmar_password = confirmar
      }
      const data = await api.updatePerfil(payload)
      setPerfil(data.usuario)
      setStoredUser({
        nombre: data.usuario.nombre,
        email: data.usuario.email,
        rol: data.usuario.rol,
        estado: data.usuario.estado,
        permisos: data.usuario.permisos,
        debe_cambiar_password: data.usuario.debe_cambiar_password,
      })
      setPasswordActual("")
      setNuevaPassword("")
      setConfirmar("")
      setMensaje(data.message || "Perfil actualizado correctamente.")
    } catch (err) {
      setError(err.message || "No se pudo actualizar el perfil.")
    } finally {
      setSaving(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-[130] flex items-center justify-center bg-[#0B0D1F]/75 p-4 backdrop-blur-md"
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 16 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 16 }}
        transition={{ duration: 0.22 }}
        className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-3xl bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between bg-[#1A1C38] px-6 py-4 text-white">
          <h3 className="flex items-center gap-2 text-lg font-bold">
            <User className="h-5 w-5 text-[#3BB54A]" />
            Mi Perfil
          </h3>
          <button
            onClick={onClose}
            aria-label="Cerrar"
            className="rounded-full bg-white/10 p-2 transition hover:bg-red-500/80"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-16 text-slate-400">
            <Loader2 className="h-6 w-6 animate-spin" />
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="overflow-y-auto p-6">
            {perfil && (
              <div className="mb-5 rounded-2xl border border-brand-green/30 bg-brand-green/5 p-4">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Rol asignado
                </p>
                <p className="mt-1 flex items-center gap-2 font-bold text-navy">
                  <ShieldCheck className="h-4 w-4 text-brand-green-dark" />
                  {ROL_LABEL[perfil.rol] || perfil.rol}
                </p>
                <p className="mt-3 text-xs font-bold uppercase tracking-wider text-slate-500">
                  Permisos / módulos
                </p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {(perfil.permisos?.length ? perfil.permisos : ["catalogo"]).map((modulo) => (
                    <span
                      key={modulo}
                      className="rounded-full bg-white px-2.5 py-1 text-[11px] font-bold text-brand-green-dark ring-1 ring-brand-green/30"
                    >
                      {MODULO_LABEL[modulo] || modulo}
                    </span>
                  ))}
                </div>
              </div>
            )}

            <label className="mb-1 block text-sm font-semibold text-navy">Nombre</label>
            <div className="relative mb-4">
              <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                value={nombre}
                onChange={(e) => setNombre(e.target.value)}
                className={inputClass}
                placeholder="Tu nombre completo"
              />
            </div>

            <label className="mb-1 block text-sm font-semibold text-navy">Correo</label>
            <div className="relative mb-4">
              <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className={inputClass}
                placeholder="tucorreo@empresa.com"
              />
            </div>

            <div className="mt-6 rounded-2xl border border-slate-200 p-4">
              <h4 className="flex items-center gap-2 text-sm font-bold text-navy">
                <KeyRound className="h-4 w-4 text-brand-green-dark" />
                Cambiar contraseña
              </h4>

              <label className="mb-1 mt-3 block text-xs font-semibold text-slate-500">
                Contraseña actual
              </label>
              <input
                type="password"
                value={passwordActual}
                onChange={(e) => setPasswordActual(e.target.value)}
                autoComplete="current-password"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm text-navy outline-none transition focus:border-brand-green focus:bg-white focus:ring-2 focus:ring-brand-green/20"
                placeholder="Solo si cambias de contraseña"
              />

              <label className="mb-1 mt-3 block text-xs font-semibold text-slate-500">
                Nueva contraseña
              </label>
              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  value={nuevaPassword}
                  onChange={(e) => setNuevaPassword(e.target.value)}
                  autoComplete="new-password"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 pr-11 text-sm text-navy outline-none transition focus:border-brand-green focus:bg-white focus:ring-2 focus:ring-brand-green/20"
                  placeholder="Mín. 8 caracteres, mayúscula, número y símbolo"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-navy"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {nuevaPassword && <PasswordChecklist value={nuevaPassword} />}

              <label className="mb-1 mt-3 block text-xs font-semibold text-slate-500">
                Confirmar nueva contraseña
              </label>
              <input
                type={showPassword ? "text" : "password"}
                value={confirmar}
                onChange={(e) => setConfirmar(e.target.value)}
                autoComplete="new-password"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm text-navy outline-none transition focus:border-brand-green focus:bg-white focus:ring-2 focus:ring-brand-green/20"
                placeholder="Repite la nueva contraseña"
              />
            </div>

            {error && (
              <p className="mt-4 rounded-lg bg-red-50 px-4 py-2 text-sm font-semibold text-red-600">
                {error}
              </p>
            )}
            {mensaje && (
              <p className="mt-4 rounded-lg bg-brand-green/10 px-4 py-2 text-sm font-semibold text-brand-green-dark">
                {mensaje}
              </p>
            )}

            <div className="mt-6 flex gap-3">
              <button
                type="submit"
                disabled={saving}
                className="flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-full bg-brand-green px-4 py-2.5 font-semibold text-white shadow-md shadow-brand-green/20 transition hover:bg-brand-green-dark disabled:cursor-not-allowed disabled:opacity-60"
              >
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                {saving ? "Guardando..." : "Guardar cambios"}
              </button>
              <button
                type="button"
                onClick={onClose}
                className="cursor-pointer rounded-full border border-slate-200 px-4 py-2.5 font-semibold text-slate-500 transition hover:border-slate-400"
              >
                Cerrar
              </button>
            </div>
          </form>
        )}
      </motion.div>
    </div>
  )
}

export default PerfilModal
