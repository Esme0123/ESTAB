import { useState } from "react"
import { motion } from "framer-motion"
import { Send, User, AtSign, Smartphone, MessageCircle, Loader2 } from "lucide-react"
import { api } from "../services/api"
import LocationMap from "../components/LocationMap"

const container = {
  hidden: {},
  show: { transition: { staggerChildren: 0.1, delayChildren: 0.1 } },
}

const item = {
  hidden: { opacity: 0, y: 24 },
  show: { opacity: 1, y: 0, transition: { duration: 0.55, ease: "easeOut" } },
}

function Contacto() {
  const [form, setForm] = useState({ nombre: "", correo: "", telefono: "", mensaje: "" })
  const [enviando, setEnviando] = useState(false)
  const [resultado, setResultado] = useState(null)

  const handleChange = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value })
    if (resultado) setResultado(null)
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setResultado(null)
    setEnviando(true)
    try {
      const data = await api.enviarContacto({
        nombre: form.nombre.trim(),
        correo: form.correo.trim(),
        telefono: form.telefono.trim(),
        mensaje: form.mensaje.trim(),
      })
      setResultado({
        tipo: "exito",
        texto: data.message || "Tu consulta fue enviada correctamente a Estab Group.",
      })
      setForm({ nombre: "", correo: "", telefono: "", mensaje: "" })
    } catch (err) {
      setResultado({
        tipo: "error",
        texto: err.message || "No se pudo enviar la consulta. Inténtalo nuevamente.",
      })
    } finally {
      setEnviando(false)
    }
  }

  const inputClass =
    "w-full rounded-xl border border-slate-200 bg-slate-50 py-3 pl-11 pr-4 text-sm text-navy outline-none transition placeholder:text-slate-400 focus:border-brand-green focus:bg-white focus:ring-2 focus:ring-brand-green/20"

  return (
    <>
      <section className="relative overflow-hidden bg-navy py-20 text-white">
        <motion.img
          src="https://images.unsplash.com/photo-1551190822-a9333d879b1f?auto=format&fit=crop&w=1600&q=70"
          alt=""
          aria-hidden="true"
          className="absolute inset-0 h-full w-full object-cover"
          animate={{ scale: [1, 1.08, 1] }}
          transition={{ duration: 18, repeat: Infinity, ease: "easeInOut" }}
        />
        <div className="absolute inset-0 bg-indigo-950/80" />
        <div className="pointer-events-none absolute inset-0 opacity-20">
          <div className="absolute -left-24 top-10 h-72 w-72 rounded-full bg-brand-green blur-3xl" />
          <div className="absolute -right-16 bottom-0 h-80 w-80 rounded-full bg-pulse blur-3xl" />
        </div>

        <motion.div
          variants={container}
          initial="hidden"
          animate="show"
          className="relative mx-auto max-w-4xl px-4 text-center sm:px-6"
        >
          <motion.span
            variants={item}
            className="inline-block rounded-full border border-brand-green/40 bg-brand-green/10 px-4 py-1.5 text-xs font-semibold uppercase tracking-widest text-brand-green"
          >
            Contáctenos
          </motion.span>
          <motion.h1
            variants={item}
            className="mt-6 text-4xl font-extrabold leading-tight sm:text-5xl"
          >
            Solicita una Cotización o Asesoramiento Especializado
          </motion.h1>
          <motion.p variants={item} className="mx-auto mt-5 max-w-2xl text-lg text-white/70">
            Cuéntanos qué necesitas y un asesor de Estab Group te contactará a la
            brevedad con la mejor solución para tu clínica, laboratorio o empresa.
          </motion.p>
        </motion.div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
        <motion.div
          variants={container}
          initial="hidden"
          whileInView="show"
          viewport={{ once: true, margin: "-80px" }}
          className="mx-auto max-w-3xl rounded-3xl bg-white p-6 shadow-card ring-1 ring-navy/5 sm:p-8"
        >
            <motion.h2 variants={item} className="text-2xl font-extrabold text-navy">
              Formulario de consulta
            </motion.h2>
            <motion.p variants={item} className="mt-1 text-sm text-slate-500">
              Completa tus datos y envía tu consulta directamente a nuestro equipo.
            </motion.p>

            <form onSubmit={handleSubmit} className="mt-8 grid gap-5">
              <motion.div variants={item}>
                <label className="mb-1.5 block text-sm font-semibold text-navy">Nombre</label>
                <div className="relative">
                  <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    name="nombre"
                    value={form.nombre}
                    onChange={handleChange}
                    required
                    placeholder="Tu nombre completo"
                    className={inputClass}
                  />
                </div>
              </motion.div>

              <motion.div variants={item}>
                <label className="mb-1.5 block text-sm font-semibold text-navy">Correo</label>
                <div className="relative">
                  <AtSign className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    name="correo"
                    type="email"
                    value={form.correo}
                    onChange={handleChange}
                    required
                    placeholder="tucorreo@empresa.com"
                    className={inputClass}
                  />
                </div>
              </motion.div>

              <motion.div variants={item}>
                <label className="mb-1.5 block text-sm font-semibold text-navy">Teléfono</label>
                <div className="relative">
                  <Smartphone className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    name="telefono"
                    type="tel"
                    value={form.telefono}
                    onChange={handleChange}
                    required
                    placeholder="+591 7XXXXXXX"
                    className={inputClass}
                  />
                </div>
              </motion.div>

              <motion.div variants={item}>
                <label className="mb-1.5 block text-sm font-semibold text-navy">Mensaje</label>
                <div className="relative">
                  <textarea
                    name="mensaje"
                    rows="4"
                    value={form.mensaje}
                    onChange={handleChange}
                    required
                    placeholder="Describe tu requerimiento: equipos, cantidades, plazos..."
                    className={`${inputClass} resize-none`}
                  />
                </div>
              </motion.div>

              <motion.div variants={item}>
                <button
                  type="submit"
                  disabled={enviando}
                  className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-brand-green px-6 py-3.5 font-bold text-white shadow-lg shadow-brand-green/30 transition hover:bg-brand-green-dark disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {enviando ? (
                    <Loader2 className="h-5 w-5 animate-spin" />
                  ) : (
                    <Send className="h-5 w-5" />
                  )}
                  {enviando ? "Enviando..." : "Enviar consulta"}
                </button>

                {resultado && (
                  <motion.p
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    className={`mt-4 flex items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold ${
                      resultado.tipo === "exito"
                        ? "bg-brand-green/10 text-brand-green-dark"
                        : "bg-red-50 text-red-600"
                    }`}
                  >
                    <MessageCircle className="h-4 w-4" />
                    {resultado.texto}
                  </motion.p>
                )}
              </motion.div>
            </form>
        </motion.div>
      </section>

      <LocationMap />
    </>
  )
}

export default Contacto