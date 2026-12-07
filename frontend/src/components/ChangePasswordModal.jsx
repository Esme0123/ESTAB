import { useState } from "react"
import { motion } from "framer-motion"
import { ShieldAlert, Eye, EyeOff, Loader2, KeyRound, Check } from "lucide-react"
import { api } from "../services/api"
import { setStoredUser, logout } from "../lib/auth"
import { passwordChecks, isPasswordSecure } from "../lib/password"

function ChangePasswordModal({ onComplete }) {
  const [nuevaPassword, setNuevaPassword] = useState("")
  const [confirmar, setConfirmar] = useState("")
  const [showPassword, setShowPassword] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")

  const checks = passwordChecks(nuevaPassword)

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError("")

    if (!isPasswordSecure(nuevaPassword)) {
      setError("La nueva contraseña no cumple con todos los requisitos de seguridad.")
      return
    }
    if (nuevaPassword !== confirmar) {
      setError("La confirmación no coincide con la nueva contraseña.")
      return
    }

    setSaving(true)
    try {
      await api.updatePerfil({
        nueva_password: nuevaPassword,
        confirmar_password: confirmar,
      })
      setStoredUser({ debe_cambiar_password: false })
      onComplete?.()
    } catch (err) {
      setError(err.message || "No se pudo actualizar la contraseña.")
    } finally {
      setSaving(false)
    }
  }

  const handleLogout = () => {
    logout()
    window.location.assign("/login")
  }

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center bg-[#0B0D1F]/90 p-4 backdrop-blur-md">
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 16 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        className="w-full max-w-md overflow-hidden rounded-3xl bg-white shadow-2xl ring-1 ring-brand-green/30"
      >
        <div className="bg-[#1A1C38] px-6 py-5 text-white">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#3BB54A]/20 text-[#3BB54A]">
              <ShieldAlert className="h-6 w-6" />
            </span>
            <div>
              <h2 className="text-lg font-extrabold">Cambio de contraseña obligatorio</h2>
              <p className="text-xs text-white/60">
                Por seguridad debes actualizar tu contraseña antes de continuar.
              </p>
            </div>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="p-6">
          <label className="mb-1 block text-sm font-semibold text-navy">
            Nueva contraseña
          </label>
          <div className="relative">
            <KeyRound className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type={showPassword ? "text" : "password"}
              value={nuevaPassword}
              onChange={(e) => setNuevaPassword(e.target.value)}
              autoComplete="new-password"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-11 text-sm text-navy outline-none transition focus:border-brand-green focus:bg-white focus:ring-2 focus:ring-brand-green/20"
              placeholder="Mín. 8 caracteres"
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

          <label className="mb-1 mt-4 block text-sm font-semibold text-navy">
            Confirmar contraseña
          </label>
          <input
            type={showPassword ? "text" : "password"}
            value={confirmar}
            onChange={(e) => setConfirmar(e.target.value)}
            autoComplete="new-password"
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm text-navy outline-none transition focus:border-brand-green focus:bg-white focus:ring-2 focus:ring-brand-green/20"
            placeholder="Repite la nueva contraseña"
          />

          {error && (
            <p className="mt-4 rounded-lg bg-red-50 px-4 py-2 text-sm font-semibold text-red-600">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={saving}
            className="mt-5 flex w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-brand-green px-6 py-3 font-semibold text-white shadow-lg shadow-brand-green/30 transition hover:bg-brand-green-dark disabled:cursor-not-allowed disabled:opacity-60"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
            {saving ? "Actualizando..." : "Actualizar contraseña"}
          </button>

          <button
            type="button"
            onClick={handleLogout}
            className="mt-3 w-full text-center text-xs font-semibold text-slate-400 transition hover:text-pulse"
          >
            Cerrar sesión
          </button>
        </form>
      </motion.div>
    </div>
  )
}

export default ChangePasswordModal
