import { useEffect, useState } from "react"
import { Link } from "react-router-dom"
import { motion } from "framer-motion"
import { ArrowLeft, FileText, Loader2, RotateCcw, Save } from "lucide-react"
import { api } from "../services/api"
import { isAdminRole, useStoredUser } from "../lib/auth"

const TERMINOS_DEFAULT = [
  "• La presente cotización es una oferta no vinculante y está sujeta a confirmación de stock y disponibilidad.",
  "• La validez de los precios es de 15 días calendario a partir de la fecha de emisión.",
  "• Plazo de entrega estimado de 5 a 10 días hábiles, previa confirmación del pedido.",
  "• Forma de pago: 50% de anticipo y saldo contra entrega (depósito o transferencia bancaria).",
  "• No incluye instalación ni transporte, salvo acuerdo previo con el asesor comercial.",
].join("\n")

function TerminosPage() {
  const user = useStoredUser()
  const autorizado = isAdminRole(user)

  const [terminos, setTerminos] = useState("")
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")
  const [notice, setNotice] = useState("")

  useEffect(() => {
    if (!autorizado) {
      setLoading(false)
      return
    }
    let activo = true
    api
      .getConfiguracion()
      .then((data) => {
        if (!activo) return
        const valor = data?.terminos_cotizacion
        setTerminos(typeof valor === "string" ? valor : "")
        setError("")
      })
      .catch((err) => {
        if (activo) setError(err.message || "No se pudieron cargar los términos.")
      })
      .finally(() => {
        if (activo) setLoading(false)
      })
    return () => {
      activo = false
    }
  }, [autorizado])

  const guardar = async () => {
    setSaving(true)
    setError("")
    setNotice("")
    try {
      const data = await api.updateConfiguracion({
        terminos_cotizacion: terminos,
      })
      if (typeof data?.terminos_cotizacion === "string") {
        setTerminos(data.terminos_cotizacion)
      }
      setNotice("Términos generales guardados correctamente.")
      setTimeout(() => setNotice(""), 5000)
    } catch (err) {
      setError(err.message || "No se pudieron guardar los términos.")
    } finally {
      setSaving(false)
    }
  }

  if (!autorizado) {
    return (
      <section className="mx-auto max-w-3xl px-4 py-24 text-center">
        <FileText className="mx-auto h-14 w-14 text-slate-300" />
        <h1 className="mt-4 text-2xl font-extrabold text-navy">Acceso restringido</h1>
        <p className="mt-2 text-sm text-slate-500">
          Solo un administrador puede modificar los términos generales de cotización.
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
        <div className="relative mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-4 px-4 py-10 sm:px-6">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-[#EAB308]/40 bg-[#EAB308]/10 px-3 py-1 text-xs font-bold uppercase tracking-widest text-[#EAB308]">
              <FileText className="h-3.5 w-3.5" />
              Configuración
            </span>
            <h1 className="mt-3 text-2xl font-extrabold text-white sm:text-3xl">
              Términos de Cotización
            </h1>
            <p className="mt-1 text-sm text-slate-300">
              Plantilla general aplicada por defecto a todas las cotizaciones nuevas.
            </p>
          </div>
        </div>
      </div>

      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        className="mx-auto max-w-4xl px-4 pb-24 pt-8 sm:px-6"
      >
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

        <div className="rounded-3xl bg-white p-6 shadow-card ring-1 ring-navy/5">
          {loading ? (
            <div className="flex items-center justify-center py-16 text-slate-400">
              <Loader2 className="h-6 w-6 animate-spin" />
            </div>
          ) : (
            <>
              <p className="text-sm text-slate-500">
                Escribe un término por línea. Cada cotización copia esta plantilla
                al abrirse, pero el asesor puede ajustarla localmente sin modificar
                esta configuración.
              </p>
              <textarea
                value={terminos}
                onChange={(e) => setTerminos(e.target.value)}
                rows={12}
                className="mt-4 w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm leading-relaxed text-navy outline-none transition focus:border-brand-green focus:bg-white focus:ring-2 focus:ring-brand-green/20"
                placeholder="• Escribe aquí los términos generales de cotización..."
              />
              <div className="mt-5 flex flex-wrap justify-end gap-2">
                <button
                  onClick={() => setTerminos(TERMINOS_DEFAULT)}
                  disabled={saving}
                  className="mr-auto flex cursor-pointer items-center gap-2 rounded-full bg-slate-100 px-4 py-2.5 text-sm font-bold text-slate-600 transition hover:bg-slate-200 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <RotateCcw className="h-4 w-4" />
                  Restaurar plantilla sugerida
                </button>
                <button
                  onClick={guardar}
                  disabled={saving}
                  className="flex cursor-pointer items-center gap-2 rounded-full bg-[#3BB54A] px-5 py-2.5 text-sm font-bold text-white shadow-lg shadow-brand-green/25 transition hover:bg-[#2e943c] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {saving ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Save className="h-4 w-4" />
                  )}
                  {saving ? "Guardando..." : "Guardar términos generales"}
                </button>
              </div>
            </>
          )}
        </div>
      </motion.div>
    </section>
  )
}

export default TerminosPage
