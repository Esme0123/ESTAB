import { useEffect, useMemo, useRef, useState } from "react"
import { motion, AnimatePresence } from "framer-motion"
import {
  X,
  FileText,
  FileSpreadsheet,
  MessageCircle,
  Trash2,
  Calculator,
  Loader2,
  Inbox,
  PackagePlus,
  Settings2,
  Save,
} from "lucide-react"
import { jsPDF } from "jspdf"
import autoTable from "jspdf-autotable"
import * as XLSX from "xlsx-js-style"
import { numeroALetras } from "../utils/numberToLiteral"
import {
  CATEGORIES,
  UNIDADES_SUGERIDAS,
  WHATSAPP_NUMBER,
  EMAIL_CONTACT,
} from "../data/mockProducts"
import { api } from "../services/api"
import { getStoredUser, isAdminRole } from "../lib/auth"

const EMPRESA_NOMBRE = "ESTAB GROUP S.R.L."
const EMPRESA_NIT = "1029129025"
const EMPRESA_DIRECCION =
  "Ciudad Satélite C. Fernando Caballero # 1158, El Alto - La Paz, Bolivia"
const EMPRESA_TELEFONO = "+591 71814954"
const LOGO_URL = "/logo_nombre_2_transparent.png"
const LOGO_ISOTIPO_URL = "/logo-estab.jpeg"
const REFERENCIA_COTIZACION = "COTIZACIÓN DE EQUIPAMIENTO E INSUMOS"

const TERMINOS_DEFAULT = [
  "• La presente cotización es una oferta no vinculante y está sujeta a confirmación de stock y disponibilidad.",
  "• La validez de los precios es de 15 días calendario a partir de la fecha de emisión.",
  "• Plazo de entrega estimado de 5 a 10 días hábiles, previa confirmación del pedido.",
  "• Forma de pago: 50% de anticipo y saldo contra entrega (depósito o transferencia bancaria).",
  "• No incluye instalación ni transporte, salvo acuerdo previo con el asesor comercial.",
].join("\n")

const splitTerminos = (texto) =>
  String(texto || "")
    .split(/\r?\n/)
    .map((linea) => linea.trim())
    .filter(Boolean)

const PROCEDENCIAS = ["NACIONAL", "IMPORTADO"]
const MARCAS_SUGERIDAS = ["GENÉRICO", "ESTAB"]

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100

const formatMoneda = (n) =>
  `Bs. ${round2(n).toLocaleString("es-BO", { minimumFractionDigits: 2 })}`

const formatNumero = (n) =>
  round2(n).toLocaleString("es-BO", { minimumFractionDigits: 2 })

const toISODate = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate()
  ).padStart(2, "0")}`

const hoyISO = () => toISODate(new Date())

const formatFecha = (iso) => {
  if (!iso) return "—"
  const [y, m, d] = iso.split("-")
  return `${d}/${m}/${y}`
}

const nombreCategoria = (p) =>
  p.categoria_nombre ||
  CATEGORIES.find((c) => String(c.id) === String(p.categoria_id))?.nombre ||
  "General"

const normalizarTelefono = (raw) => {
  const t = String(raw || "").replace(/[^0-9]/g, "")
  if (!t) return ""
  if (t.startsWith("591")) return t
  if (t.startsWith("0")) return `591${t.slice(1)}`
  return `591${t}`
}

async function cargarLogo(url = LOGO_URL) {
  try {
    const res = await fetch(url)
    const blob = await res.blob()
    const dataUrl = await new Promise((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(reader.result)
      reader.onerror = () => reject(new Error("logo"))
      reader.readAsDataURL(blob)
    })
    const img = new Image()
    img.src = dataUrl
    await img.decode()
    const formato =
      (String(dataUrl).match(/^data:image\/(png|jpe?g|gif|bmp)/i)?.[1] || "png")
        .toUpperCase()
        .replace("JPG", "JPEG")
    return { dataUrl, w: img.naturalWidth, h: img.naturalHeight, formato }
  } catch {
    return null
  }
}

const generarCorrelativo = () => {
  const d = new Date()
  const fecha = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(
    d.getDate()
  ).padStart(2, "0")}`
  const serie = String(Math.floor(Math.random() * 9000) + 1000)
  return `EG-${fecha}-${serie}`
}

const detalleItem = (it) =>
  (it.descripcion || "").trim() || it.nombre

const descripcionInicial = (p) =>
  [p.nombre, ...(p.especificaciones || []).map((s) => `• ${s}`)].join("\n")

const fichaItem = (it) =>
  [it.marca ? `Marca: ${it.marca}` : "", it.procedencia ? `Proc: ${it.procedencia}` : ""]
    .filter(Boolean)
    .join(" · ")

function CotizadorPanel({ items: productosIniciales = [], onClose, modo = "interno" }) {
  const [cliente, setCliente] = useState("")
  const [nitCi, setNitCi] = useState("")
  const [atencion, setAtencion] = useState("")
  const [telefonoCliente, setTelefonoCliente] = useState("")
  const [telefonoError, setTelefonoError] = useState(false)
  const [correlativo] = useState(generarCorrelativo)
  const [exportando, setExportando] = useState(null)
  const [pdfMenuOpen, setPdfMenuOpen] = useState(false)
  const [terminosTexto, setTerminosTexto] = useState(TERMINOS_DEFAULT)
  const [terminosOpen, setTerminosOpen] = useState(false)
  const [terminosGuardando, setTerminosGuardando] = useState(false)
  const [terminosError, setTerminosError] = useState("")
  const telefonoRef = useRef(null)
  const esAdmin = isAdminRole(getStoredUser())

  useEffect(() => {
    let activo = true
    api
      .getConfiguracion()
      .then((data) => {
        if (!activo) return
        const terminos = data?.terminos_cotizacion
        if (typeof terminos === "string" && terminos.trim()) {
          setTerminosTexto(terminos)
        }
      })
      .catch(() => {})
    return () => {
      activo = false
    }
  }, [])

  const [items, setItems] = useState(() =>
    productosIniciales.map((p, idx) => ({
      key: idx,
      id: p.id,
      nombre: p.nombre,
      descripcion: descripcionInicial(p),
      categoria: nombreCategoria(p),
      especificaciones: [...(p.especificaciones || [])],
      cantidad: 1,
      unidad: p.unidad || "UNIDAD",
      marca: p.marca || "ESTAB",
      procedencia: p.procedencia || "NACIONAL",
      precioUnitario: round2(p.precio_referencial),
    }))
  )

  const total = useMemo(
    () =>
      round2(
        items.reduce((acc, it) => acc + it.cantidad * it.precioUnitario, 0)
      ),
    [items]
  )

  const totalLiteral = useMemo(() => numeroALetras(total), [total])
  const sonLiteral = `SON: ${totalLiteral}`

  const updateItem = (key, patch) =>
    setItems((prev) =>
      prev.map((it) => (it.key === key ? { ...it, ...patch } : it))
    )

  const removeItem = (key) =>
    setItems((prev) => prev.filter((it) => it.key !== key))

  async function guardarTerminos() {
    setTerminosGuardando(true)
    setTerminosError("")
    try {
      const data = await api.updateConfiguracion({
        terminos_cotizacion: terminosTexto,
      })
      if (typeof data?.terminos_cotizacion === "string") {
        setTerminosTexto(data.terminos_cotizacion)
      }
      setTerminosOpen(false)
    } catch (err) {
      setTerminosError(err?.message || "No se pudieron guardar los términos.")
    } finally {
      setTerminosGuardando(false)
    }
  }

  const inputClass =
    "w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-semibold text-navy outline-none transition focus:border-brand-green focus:bg-white focus:ring-2 focus:ring-brand-green/20"

  async function exportToPDF(modoPdf = "digital") {
    if (items.length === 0) return
    const impresion = modoPdf === "print"
    setPdfMenuOpen(false)
    setExportando(impresion ? "pdf-print" : "pdf-digital")
    try {
      const doc = new jsPDF({ unit: "pt", format: "a4" })
      const pageW = doc.internal.pageSize.getWidth()
      const pageH = doc.internal.pageSize.getHeight()
      const margin = impresion ? 42 : 40
      const contentW = pageW - margin * 2
      const topReservado = impresion ? 130 : 120
      const pieTop = impresion ? pageH - 85 : pageH - 56
      const limiteY = pieTop
      const negro = [0, 0, 0]
      const fechaEmision = formatFecha(hoyISO())
      const terminos = splitTerminos(terminosTexto)
      let y = 0

      doc.setTextColor(...negro)

      const asegurarEspacio = (espacio) => {
        if (y + espacio > limiteY) {
          doc.addPage()
          y = topReservado + 14
        }
      }

      const [logo, isotipo] = impresion
        ? [null, null]
        : await Promise.all([cargarLogo(), cargarLogo(LOGO_ISOTIPO_URL)])

      // ------------------------------------------------------------
      // ENCABEZADO / REFERENCIA
      // ------------------------------------------------------------
      if (impresion) {
        y = topReservado
        doc.setFont("helvetica", "bold")
        doc.setFontSize(12)
        doc.text(`REF.: ${REFERENCIA_COTIZACION}`, margin, y)
        y += 20
      } else {
        y = 126
        doc.setTextColor(26, 28, 56)
        doc.setFont("helvetica", "bold")
        doc.setFontSize(14)
        doc.text(`REF.: ${REFERENCIA_COTIZACION}`, pageW / 2, y, {
          align: "center",
        })
        doc.setDrawColor(59, 181, 74)
        doc.setLineWidth(2)
        doc.line(pageW / 2 - 170, y + 8, pageW / 2 + 170, y + 8)
        y += 28
      }

      const campos = [
        ["CLIENTE", cliente || "—"],
        ["NIT / CI", nitCi || "—"],
        ["ATENCIÓN A", atencion || "—"],
        ["FECHA", fechaEmision],
      ]

      if (impresion) {
        doc.setFontSize(9)
        campos.forEach(([label, valor], idx) => {
          const x = idx % 2 === 0 ? margin : margin + contentW / 2
          const cy = y + Math.floor(idx / 2) * 15
          doc.setFont("helvetica", "bold")
          doc.text(`${label}:`, x, cy)
          doc.setFont("helvetica", "normal")
          doc.text(
            doc.splitTextToSize(String(valor), contentW / 2 - 78),
            x + 74,
            cy
          )
        })
        y += 44
      } else {
        const altoCaja = 58
        doc.setFillColor(248, 250, 252)
        doc.setDrawColor(226, 232, 240)
        doc.setLineWidth(0.6)
        doc.roundedRect(margin, y - 12, contentW, altoCaja, 6, 6, "FD")
        doc.setFont("helvetica", "bold")
        doc.setFontSize(10)
        doc.setTextColor(26, 28, 56)
        doc.text("DATOS DEL CLIENTE", margin + 12, y + 2)
        doc.setFontSize(8.5)
        campos.forEach(([label, valor], idx) => {
          const x = idx % 2 === 0 ? margin + 12 : margin + contentW / 2
          const cy = y + 20 + Math.floor(idx / 2) * 18
          doc.setFont("helvetica", "bold")
          doc.setTextColor(71, 85, 105)
          doc.text(`${label}:`, x, cy)
          doc.setFont("helvetica", "normal")
          doc.setTextColor(26, 28, 56)
          doc.text(
            doc.splitTextToSize(String(valor), contentW / 2 - 88),
            x + 76,
            cy
          )
        })
        y += altoCaja + 8
      }

      // ------------------------------------------------------------
      // TABLA DE PRODUCTOS (6 COLUMNAS)
      // ------------------------------------------------------------
      autoTable(doc, {
        startY: y,
        margin: {
          left: margin,
          right: margin,
          top: topReservado,
          bottom: impresion ? 85 : 60,
        },
        head: [["ITEM", "DESCRIPCIÓN", "UNIDAD", "CANT.", "P.U.", "TOTAL"]],
        body: items.map((it, i) => [
          i + 1,
          detalleItem(it),
          it.unidad,
          it.cantidad,
          formatNumero(it.precioUnitario),
          formatNumero(it.cantidad * it.precioUnitario),
        ]),
        theme: "grid",
        showHead: "everyPage",
        headStyles: impresion
          ? {
              fillColor: [255, 255, 255],
              textColor: negro,
              lineColor: negro,
              lineWidth: 0.6,
              fontStyle: "bold",
              fontSize: 8,
              halign: "center",
              valign: "middle",
              cellPadding: 5,
            }
          : {
              fillColor: [26, 28, 56],
              textColor: [255, 255, 255],
              lineColor: [226, 232, 240],
              lineWidth: 0.6,
              fontStyle: "bold",
              fontSize: 8,
              halign: "center",
              valign: "middle",
              cellPadding: 5,
            },
        alternateRowStyles: impresion
          ? { fillColor: [255, 255, 255] }
          : { fillColor: [248, 250, 252] },
        styles: {
          font: "helvetica",
          fontSize: 8,
          cellPadding: 5,
          textColor: impresion ? negro : [51, 65, 85],
          lineColor: impresion ? negro : [226, 232, 240],
          lineWidth: impresion ? 0.5 : 0.6,
        },
        columnStyles: {
          0: { halign: "center", cellWidth: 28, valign: "middle" },
          1: { cellWidth: "auto", valign: "top" },
          2: { halign: "center", cellWidth: 54, valign: "middle" },
          3: { halign: "center", cellWidth: 36, valign: "middle" },
          4: { halign: "right", cellWidth: 60, valign: "middle" },
          5: {
            halign: "right",
            cellWidth: 68,
            valign: "middle",
            fontStyle: "bold",
          },
        },
      })

      y = doc.lastAutoTable.finalY + 18
      asegurarEspacio(60)

      // ------------------------------------------------------------
      // TOTAL GENERAL
      // ------------------------------------------------------------
      if (impresion) {
        doc.setDrawColor(...negro)
        doc.setLineWidth(0.8)
        doc.line(margin, y - 4, pageW - margin, y - 4)
        doc.setFont("helvetica", "bold")
        doc.setFontSize(11)
        doc.setTextColor(...negro)
        doc.text("TOTAL GENERAL", margin, y + 16)
        doc.setFontSize(13)
        doc.text(`Bs. ${formatNumero(total)}`, pageW - margin, y + 16, {
          align: "right",
        })
        y += 30
      } else {
        doc.setFillColor(59, 181, 74)
        doc.roundedRect(margin, y, contentW, 42, 6, 6, "F")
        doc.setTextColor(255, 255, 255)
        doc.setFont("helvetica", "bold")
        doc.setFontSize(11)
        doc.text("TOTAL GENERAL", margin + 14, y + 26)
        doc.setFontSize(15)
        doc.text(`Bs. ${formatNumero(total)}`, pageW - margin - 14, y + 27, {
          align: "right",
        })
        y += 58
      }

      // ------------------------------------------------------------
      // TOTAL EN LITERAL
      // ------------------------------------------------------------
      asegurarEspacio(36)
      doc.setFont("helvetica", "bold")
      doc.setFontSize(9.5)
      doc.setTextColor(impresion ? negro[0] : 26, impresion ? negro[1] : 28, impresion ? negro[2] : 56)
      const lineasLiteral = doc.splitTextToSize(sonLiteral, contentW)
      doc.text(lineasLiteral, margin, y + 12)
      y += lineasLiteral.length * 12 + 18

      // ------------------------------------------------------------
      // TÉRMINOS (EDITABLES DESDE ADMINISTRACIÓN)
      // ------------------------------------------------------------
      asegurarEspacio(40)
      doc.setDrawColor(...(impresion ? negro : [203, 213, 225]))
      doc.setLineWidth(0.6)
      doc.line(margin, y, pageW - margin, y)
      y += 16
      doc.setFont("helvetica", "bold")
      doc.setFontSize(9.5)
      doc.setTextColor(impresion ? negro[0] : 26, impresion ? negro[1] : 28, impresion ? negro[2] : 56)
      doc.text("TÉRMINOS DE LA COTIZACIÓN", margin, y)
      y += 14
      doc.setFont("helvetica", "normal")
      doc.setFontSize(8.5)
      doc.setTextColor(impresion ? negro[0] : 71, impresion ? negro[1] : 85, impresion ? negro[2] : 105)
      terminos.forEach((termino) => {
        const lineas = doc.splitTextToSize(termino, contentW)
        asegurarEspacio(lineas.length * 11 + 4)
        doc.text(lineas, margin, y)
        y += lineas.length * 11 + 4
      })

      // ------------------------------------------------------------
      // FIRMA Y SELLO
      // ------------------------------------------------------------
      asegurarEspacio(70)
      doc.setDrawColor(...(impresion ? negro : [26, 28, 56]))
      doc.setLineWidth(0.8)
      doc.line(margin, y + 18, margin + 220, y + 18)
      doc.setFont("helvetica", "bold")
      doc.setFontSize(9)
      doc.setTextColor(impresion ? negro[0] : 26, impresion ? negro[1] : 28, impresion ? negro[2] : 56)
      doc.text("Firma y sello del vendedor", margin, y + 32)
      doc.setFont("helvetica", "normal")
      doc.setTextColor(impresion ? negro[0] : 71, impresion ? negro[1] : 85, impresion ? negro[2] : 105)
      doc.text("Asesor Comercial Estab Group S.R.L.", margin, y + 44)
      doc.setFontSize(8.5)
      doc.text(`N° de Cotización: ${correlativo}`, pageW - margin, y + 32, {
        align: "right",
      })
      doc.text(`Fecha de emisión: ${fechaEmision}`, pageW - margin, y + 44, {
        align: "right",
      })

      // ------------------------------------------------------------
      // BANNER, PIE Y MARCA DE AGUA (SOLO MODO DIGITAL)
      // ------------------------------------------------------------
      if (!impresion) {
        const imagenMarca = isotipo || logo
        const paginas = doc.getNumberOfPages()
        for (let i = 1; i <= paginas; i++) {
          doc.setPage(i)

          const altoBanner = 104
          doc.setFillColor(26, 28, 56)
          doc.rect(0, 0, pageW, altoBanner, "F")

          if (logo) {
            const altoLogo = 60
            const anchoLogo = Math.min((altoLogo * logo.w) / logo.h, 200)
            doc.addImage(
              logo.dataUrl,
              logo.formato,
              margin,
              (altoBanner - altoLogo) / 2,
              anchoLogo,
              altoLogo
            )
          }

          const xDer = pageW - margin
          const anchoDerecha = 255
          let ly = 30
          doc.setTextColor(255, 255, 255)
          doc.setFont("helvetica", "bold")
          doc.setFontSize(15)
          doc.text(EMPRESA_NOMBRE, xDer, ly, { align: "right" })
          ly += 15
          doc.setFont("helvetica", "normal")
          doc.setFontSize(8.5)
          doc.setTextColor(226, 232, 240)
          doc.text(`NIT: ${EMPRESA_NIT}`, xDer, ly, { align: "right" })
          ly += 12
          doc
            .splitTextToSize(`Dirección: ${EMPRESA_DIRECCION}`, anchoDerecha)
            .forEach((linea) => {
              doc.text(linea, xDer, ly, { align: "right" })
              ly += 10
            })
          doc.setTextColor(234, 179, 8)
          doc.text(
            `Tel/WhatsApp: ${EMPRESA_TELEFONO}  ·  ${EMAIL_CONTACT}`,
            xDer,
            ly,
            { align: "right" }
          )

          doc.setFillColor(26, 28, 56)
          doc.rect(0, pieTop, pageW, 56, "F")
          doc.setTextColor(255, 255, 255)
          doc.setFont("helvetica", "bold")
          doc.setFontSize(8.5)
          doc.text(EMPRESA_NOMBRE, margin, pieTop + 20)
          doc.setFont("helvetica", "normal")
          doc.setTextColor(226, 232, 240)
          doc.setFontSize(7.5)
          doc.text(`NIT: ${EMPRESA_NIT}`, margin, pieTop + 32)
          doc.text(
            doc.splitTextToSize(EMPRESA_DIRECCION, 300),
            margin,
            pieTop + 42
          )
          doc.setFont("helvetica", "bold")
          doc.setTextColor(234, 179, 8)
          doc.text(`Tel/WhatsApp: ${EMPRESA_TELEFONO}`, pageW - margin, pieTop + 20, {
            align: "right",
          })
          doc.setFont("helvetica", "normal")
          doc.setTextColor(226, 232, 240)
          doc.text(`Email: ${EMAIL_CONTACT}`, pageW - margin, pieTop + 32, {
            align: "right",
          })

          if (imagenMarca) {
            const maxW = pageW * 0.62
            const maxH = pageH * 0.62
            let w = maxW
            let h = (maxW * imagenMarca.h) / imagenMarca.w
            if (h > maxH) {
              h = maxH
              w = (maxH * imagenMarca.w) / imagenMarca.h
            }
            doc.setGState(new doc.GState({ opacity: 0.09 }))
            doc.addImage(
              imagenMarca.dataUrl,
              imagenMarca.formato,
              (pageW - w) / 2,
              (pageH - h) / 2,
              w,
              h
            )
            doc.setGState(new doc.GState({ opacity: 1 }))
          }
        }
      }

      const sufijo = impresion ? "Impresion" : "Digital"
      doc.save(
        `Cotizacion_EstabGroup_${sufijo}_${hoyISO().replace(/-/g, "")}.pdf`
      )
    } finally {
      setExportando(null)
    }
  }

  function exportToExcel() {
    if (items.length === 0) return
    setExportando("excel")
    try {
      const BLACK = { rgb: "000000" }
      const WHITE = { rgb: "FFFFFF" }
      const terminos = splitTerminos(terminosTexto)
      const fechaEmision = formatFecha(hoyISO())

      const filas = [
        [EMPRESA_NOMBRE, "", "", "", "", ""],
        [`REF.: ${REFERENCIA_COTIZACION}`, "", "", "", "", ""],
        [
          `NIT: ${EMPRESA_NIT}   ·   ${EMPRESA_TELEFONO}   ·   ${EMAIL_CONTACT}`,
          "",
          "",
          "",
          "",
          "",
        ],
        [],
        ["CLIENTE:", cliente || "—", "", "", "FECHA:", fechaEmision],
        ["NIT / CI:", nitCi || "—", "", "", "N° COTIZACIÓN:", correlativo],
        ["ATENCIÓN A:", atencion || "—", "", "", "", ""],
        [],
        ["ITEM", "DESCRIPCIÓN", "UNIDAD", "CANT.", "P.U.", "TOTAL"],
        ...items.map((it, i) => [
          i + 1,
          detalleItem(it),
          it.unidad,
          it.cantidad,
          round2(it.precioUnitario),
          round2(it.cantidad * it.precioUnitario),
        ]),
        [],
        ["TOTAL GENERAL", "", "", "", "", round2(total)],
        ["SON:", totalLiteral, "", "", "", ""],
        [],
        ["TÉRMINOS DE LA COTIZACIÓN", "", "", "", "", ""],
        ...terminos.map((termino) => [termino, "", "", "", "", ""]),
        [],
        ["Firma y sello del vendedor", "", "", "", "", `N° ${correlativo}`],
      ]

      const ws = XLSX.utils.aoa_to_sheet(filas)

      const cell = (r, c) => ws[XLSX.utils.encode_cell({ r, c })]
      const styleCell = (r, c, s) => {
        const target = cell(r, c)
        if (target) target.s = s
      }
      const merge = (r, c1, c2) => {
        ws["!merges"] = [
          ...(ws["!merges"] || []),
          { s: { r, c: c1 }, e: { r, c: c2 } },
        ]
      }
      const bordeFino = {
        top: { style: "thin", color: BLACK },
        bottom: { style: "thin", color: BLACK },
        left: { style: "thin", color: BLACK },
        right: { style: "thin", color: BLACK },
      }

      // Encabezado institucional (sin color, solo texto negro)
      for (let r = 0; r <= 2; r++) {
        merge(r, 0, 5)
        for (let c = 0; c <= 5; c++) {
          styleCell(r, c, {
            font: {
              name: "Calibri",
              sz: r === 0 ? 16 : r === 1 ? 12 : 9,
              bold: r <= 1,
              color: BLACK,
            },
            fill: { patternType: "solid", fgColor: WHITE },
            alignment: {
              horizontal: r === 2 ? "left" : "center",
              vertical: "center",
            },
          })
        }
      }

      // Datos del cliente
      for (let r = 4; r <= 6; r++) {
        merge(r, 1, 3)
        for (let c = 0; c <= 5; c++) {
          styleCell(r, c, {
            font: { name: "Calibri", sz: 10, bold: c === 0 || c === 4, color: BLACK },
            fill: { patternType: "solid", fgColor: WHITE },
            alignment: { horizontal: "left", vertical: "center" },
          })
        }
      }

      const headerRow = 8
      const firstData = 9
      const lastData = firstData + items.length - 1
      const totalRow = lastData + 2
      const literalRow = totalRow + 1
      const termsTitleRow = literalRow + 2
      const termsStart = termsTitleRow + 1
      const firmaRow = termsStart + terminos.length + 1

      // Cabecera de la tabla: negrita, centrada, fondo blanco
      for (let c = 0; c <= 5; c++) {
        styleCell(headerRow, c, {
          font: { name: "Calibri", sz: 10, bold: true, color: BLACK },
          fill: { patternType: "solid", fgColor: WHITE },
          alignment: {
            horizontal: "center",
            vertical: "center",
            wrapText: true,
          },
          border: bordeFino,
        })
      }

      // Filas de productos
      for (let r = firstData; r <= lastData; r++) {
        for (let c = 0; c <= 5; c++) {
          const esMonto = c === 4 || c === 5
          styleCell(r, c, {
            font: {
              name: "Calibri",
              sz: 10,
              bold: esMonto,
              color: BLACK,
            },
            fill: { patternType: "solid", fgColor: WHITE },
            alignment: {
              horizontal: c === 1 ? "left" : esMonto ? "right" : "center",
              vertical: "center",
              wrapText: c === 1,
            },
            border: bordeFino,
          })
        }
        cell(r, 3).z = "0"
        cell(r, 4).z = "#,##0.00"
        cell(r, 5).z = "#,##0.00"
      }

      // Total general
      merge(totalRow, 0, 4)
      for (let c = 0; c <= 5; c++) {
        styleCell(totalRow, c, {
          font: { name: "Calibri", sz: 12, bold: true, color: BLACK },
          fill: { patternType: "solid", fgColor: WHITE },
          alignment: {
            horizontal: c === 5 ? "right" : "left",
            vertical: "center",
          },
          border: bordeFino,
        })
      }
      cell(totalRow, 5).z = "#,##0.00"

      // Total en literal
      merge(literalRow, 0, 5)
      for (let c = 0; c <= 5; c++) {
        styleCell(literalRow, c, {
          font: { name: "Calibri", sz: 10, bold: true, color: BLACK },
          fill: { patternType: "solid", fgColor: WHITE },
          alignment: { horizontal: "left", vertical: "center", wrapText: true },
        })
      }

      // Términos editables
      merge(termsTitleRow, 0, 5)
      for (let c = 0; c <= 5; c++) {
        styleCell(termsTitleRow, c, {
          font: { name: "Calibri", sz: 10, bold: true, color: BLACK },
          fill: { patternType: "solid", fgColor: WHITE },
          alignment: { horizontal: "left", vertical: "center" },
        })
      }
      for (let r = termsStart; r < termsStart + terminos.length; r++) {
        merge(r, 0, 5)
        for (let c = 0; c <= 5; c++) {
          styleCell(r, c, {
            font: { name: "Calibri", sz: 9, color: BLACK },
            fill: { patternType: "solid", fgColor: WHITE },
            alignment: { horizontal: "left", vertical: "top", wrapText: true },
          })
        }
      }

      // Firma
      merge(firmaRow, 0, 4)
      for (let c = 0; c <= 5; c++) {
        styleCell(firmaRow, c, {
          font: { name: "Calibri", sz: 9, bold: true, color: BLACK },
          fill: { patternType: "solid", fgColor: WHITE },
          alignment: { horizontal: c === 5 ? "right" : "left", vertical: "center" },
          border: { top: { style: "thin", color: BLACK } },
        })
      }

      ws["!cols"] = [
        { wch: 6 },
        { wch: 52 },
        { wch: 11 },
        { wch: 8 },
        { wch: 14 },
        { wch: 15 },
      ]
      ws["!rows"] = [
        { hpt: 26 },
        { hpt: 20 },
        { hpt: 14 },
        { hpt: 8 },
        { hpt: 18 },
        { hpt: 18 },
        { hpt: 18 },
        { hpt: 8 },
        { hpt: 26 },
        ...items.map((it) => ({
          hpt: Math.max(20, 14 + splitTerminos(detalleItem(it)).length * 12),
        })),
        { hpt: 8 },
        { hpt: 24 },
        { hpt: 30 },
        { hpt: 8 },
        { hpt: 20 },
        ...terminos.map((termino) => ({
          hpt: Math.max(16, Math.ceil(termino.length / 100) * 15 + 6),
        })),
        { hpt: 8 },
        { hpt: 24 },
      ]

      const wb = XLSX.utils.book_new()
      XLSX.utils.book_append_sheet(wb, ws, "Cotizacion")
      XLSX.writeFile(wb, `Cotizacion_EstabGroup_${hoyISO().replace(/-/g, "")}.xlsx`)
    } finally {
      setExportando(null)
    }
  }

  function enviarWhatsApp() {
    if (items.length === 0) return

    const esInterno = modo === "interno"

    if (esInterno) {
      const telefono = normalizarTelefono(telefonoCliente)
      if (!telefono) {
        setTelefonoError(true)
        telefonoRef.current?.focus()
        return
      }
      setTelefonoError(false)
    }

    const lineas = items
      .map((it, i) => {
        const detalle = `${i + 1}. *${it.nombre}* — ${it.cantidad} ${it.unidad} × Bs. ${formatNumero(
          it.precioUnitario
        )} = Bs. ${formatNumero(it.cantidad * it.precioUnitario)}`
        const ficha = fichaItem(it)
        return ficha ? `${detalle}\n   ${ficha}` : detalle
      })
      .join("\n")

    const resumen = [
      `Cliente: ${cliente || "—"}`,
      `NIT/CI: ${nitCi || "—"}`,
      `Teléfono: ${telefonoCliente || "—"}`,
    ].join("\n")

    const mensaje = esInterno
      ? [
          `*COTIZACIÓN ${EMPRESA_NOMBRE}*`,
          EMPRESA_DIRECCION,
          `Tel/WhatsApp Estab: ${EMPRESA_TELEFONO} | Email: ${EMAIL_CONTACT}`,
          "——————————",
          `Estimado/a ${atencion || cliente || "cliente"}, le compartimos la cotización solicitada:`,
          "",
          resumen,
          "",
          "*DETALLE DE LOS PRODUCTOS*",
          lineas,
          "",
          `*TOTAL GENERAL: Bs. ${formatNumero(total)}*`,
          sonLiteral,
          "",
          "Los precios incluyen líneas de equipamiento, mobiliario e insumos del catálogo de Estab Group. Para confirmar su pedido responda este mensaje o llámenos. ¡Gracias por confiar en nosotros!",
        ].join("\n")
      : [
          `*COTIZACIÓN ${EMPRESA_NOMBRE}*`,
          EMPRESA_DIRECCION,
          "——————————",
          "Hola Estab Group, deseo solicitar la siguiente cotización:",
          "",
          resumen,
          "",
          "*DETALLE DE LOS PRODUCTOS*",
          lineas,
          "",
          `*TOTAL ESTIMADO: Bs. ${formatNumero(total)}*`,
          sonLiteral,
          "",
          "Quedo atento a su propuesta y disponibilidad. ¡Gracias!",
        ].join("\n")

    const destino = esInterno
      ? normalizarTelefono(telefonoCliente)
      : WHATSAPP_NUMBER
    const url = `https://wa.me/${destino}?text=${encodeURIComponent(mensaje)}`
    window.open(url, "_blank", "noopener,noreferrer")
  }

  const deshabilitado = items.length === 0

  return (
    <motion.div
      className="fixed inset-0 z-[120] bg-[#0B0D1F]/70 backdrop-blur-sm"
      onClick={onClose}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
    >
      <motion.aside
        initial={{ x: "100%" }}
        animate={{ x: 0 }}
        exit={{ x: "100%" }}
        transition={{ type: "spring", stiffness: 300, damping: 32 }}
        className="absolute right-0 top-0 flex h-full w-full max-w-3xl flex-col bg-slate-50 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Cotizar"
      >
        <header className="shrink-0 bg-[#1A1C38]">
          <div className="flex items-center justify-between gap-4 px-6 py-5">
            <div className="flex items-center gap-3">
              <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-[#3BB54A] to-[#10B981] text-white shadow-lg shadow-emerald-500/30">
                <Calculator className="h-6 w-6" />
              </span>
              <div>
                <h2 className="text-lg font-extrabold tracking-wide text-white">
                  Cotizar
                </h2>
                <p className="text-xs text-white/60">
                  {EMPRESA_NOMBRE} · Propuesta comercial inmediata
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {esAdmin && (
                <button
                  onClick={() => {
                    setTerminosError("")
                    setTerminosOpen(true)
                  }}
                  aria-label="Editar términos de cotización"
                  title="Términos de Cotización"
                  className="flex cursor-pointer items-center gap-2 rounded-full bg-white/10 px-3 py-2 text-xs font-bold text-white transition hover:bg-[#EAB308] hover:text-[#1A1C38]"
                >
                  <Settings2 className="h-4 w-4" />
                  <span className="hidden sm:inline">Términos</span>
                </button>
              )}
              <button
                onClick={onClose}
                aria-label="Cerrar cotizador"
                className="cursor-pointer rounded-full bg-white/10 p-2 text-white transition hover:bg-red-500/80"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>
          <div className="h-1 w-full bg-gradient-to-r from-[#3BB54A] via-[#EAB308] to-[#06B6D4]" />
        </header>

        <div className="flex-1 space-y-5 overflow-y-auto p-6">
          <section className="rounded-2xl bg-white p-5 shadow-card ring-1 ring-navy/5">
            <h3 className="text-sm font-bold text-navy">Datos del Cliente</h3>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1 block text-xs font-semibold text-slate-500">
                  Nombre / Empresa
                </span>
                <input
                  value={cliente}
                  onChange={(e) => setCliente(e.target.value)}
                  placeholder="Ej: Clínica San Martín S.R.L."
                  className={inputClass}
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-xs font-semibold text-slate-500">
                  NIT / CI
                </span>
                <input
                  value={nitCi}
                  onChange={(e) => setNitCi(e.target.value)}
                  placeholder="Ej: 1029344025"
                  className={inputClass}
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-xs font-semibold text-slate-500">
                  Atención a
                </span>
                <input
                  value={atencion}
                  onChange={(e) => setAtencion(e.target.value)}
                  placeholder="Nombre de la persona de contacto"
                  className={inputClass}
                />
              </label>
              <div className="rounded-xl bg-slate-50 px-4 py-3 text-xs ring-1 ring-slate-200 sm:col-span-2">
                <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 text-slate-500">
                  <span>
                    <strong className="font-bold text-navy">Fecha de emisión:</strong>{" "}
                    {formatFecha(hoyISO())}
                  </span>
                  <span>
                    <strong className="font-bold text-navy">N° de Cotización:</strong>{" "}
                    {correlativo}
                  </span>
                </div>
              </div>
              <label className="block sm:col-span-2">
                <span className="mb-1 block text-xs font-semibold text-slate-500">
                  Teléfono / WhatsApp del Cliente *
                </span>
                <div className="relative">
                  <MessageCircle
                    className={`pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 ${
                      telefonoError ? "text-red-400" : "text-brand-green"
                    }`}
                  />
                  <input
                    ref={telefonoRef}
                    type="tel"
                    inputMode="numeric"
                    value={telefonoCliente}
                    onChange={(e) => {
                      setTelefonoCliente(e.target.value)
                      if (telefonoError) setTelefonoError(false)
                    }}
                    placeholder="Ej: 706 12345"
                    className={`${inputClass} pl-10 ${
                      telefonoError
                        ? "border-red-400 focus:border-red-400 focus:ring-red-400/20"
                        : ""
                    }`}
                  />
                </div>
                {telefonoError && (
                  <span className="mt-1.5 block text-xs font-semibold text-red-500">
                    Ingresa el teléfono/WhatsApp del cliente para enviar la cotización.
                  </span>
                )}
                <span className="mt-1 block text-[11px] text-slate-400">
                  El resumen se envía directo a este número. Se agrega el prefijo 591
                  automáticamente si no lo incluyes.
                </span>
              </label>
            </div>
          </section>

          <section className="overflow-hidden rounded-2xl bg-white shadow-card ring-1 ring-navy/5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-4">
              <h3 className="text-sm font-bold text-navy">
                Productos Seleccionados
              </h3>
              <span className="rounded-full bg-brand-green/10 px-3 py-1 text-xs font-bold text-brand-green-dark">
                {items.length} {items.length === 1 ? "ítem" : "ítems"}
              </span>
            </div>

            {items.length === 0 ? (
              <div className="flex flex-col items-center px-6 py-12 text-center">
                <Inbox className="mb-3 h-10 w-10 text-slate-300" />
                <p className="font-bold text-navy">Sin productos en la cotización</p>
                <p className="mt-1 text-sm text-slate-500">
                  Selecciona productos en el catálogo y vuelve a abrir Cotizar.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[1180px] text-left text-sm">
                  <thead className="bg-[#1A1C38] text-white">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Producto</th>
                      <th className="px-4 py-3 font-semibold">Categoría</th>
                      <th className="px-4 py-3 font-semibold">Cantidad</th>
                      <th className="px-4 py-3 font-semibold">Unidad</th>
                      <th className="px-4 py-3 font-semibold">Marca</th>
                      <th className="px-4 py-3 font-semibold">Procedencia</th>
                      <th className="px-4 py-3 font-semibold">Precio Unitario (Bs)</th>
                      <th className="px-4 py-3 text-right font-semibold">Subtotal</th>
                      <th className="px-4 py-3 text-center font-semibold">Acciones</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {items.map((it) => (
                      <tr key={it.key} className="transition-colors hover:bg-slate-50">
                        <td className="px-4 py-3">
                          <p className="font-semibold text-navy">{it.nombre}</p>
                        </td>
                        <td className="px-4 py-3">
                          <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600">
                            {it.categoria}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <input
                            type="number"
                            min="1"
                            step="1"
                            value={it.cantidad}
                            onChange={(e) =>
                              updateItem(it.key, {
                                cantidad: Math.max(1, Number(e.target.value) || 1),
                              })
                            }
                            className="w-20 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-center text-sm font-bold text-navy outline-none transition focus:border-brand-green focus:bg-white focus:ring-2 focus:ring-brand-green/20"
                            aria-label={`Cantidad de ${it.nombre}`}
                          />
                        </td>
                        <td className="px-4 py-3">
                          <select
                            value={it.unidad}
                            onChange={(e) => updateItem(it.key, { unidad: e.target.value })}
                            className="w-32 rounded-lg border border-slate-200 bg-slate-50 px-2 py-2 text-xs font-bold text-navy outline-none transition focus:border-brand-green focus:bg-white focus:ring-2 focus:ring-brand-green/20"
                            aria-label={`Unidad de ${it.nombre}`}
                          >
                            {it.unidad && !UNIDADES_SUGERIDAS.includes(it.unidad) && (
                              <option value={it.unidad}>{it.unidad}</option>
                            )}
                            {UNIDADES_SUGERIDAS.map((u) => (
                              <option key={u} value={u}>
                                {u}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-4 py-3">
                          <input
                            type="text"
                            list="cotizador-marcas"
                            maxLength={100}
                            value={it.marca}
                            onChange={(e) => updateItem(it.key, { marca: e.target.value })}
                            placeholder="Ej: GENÉRICO"
                            className="w-32 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-navy outline-none transition focus:border-brand-green focus:bg-white focus:ring-2 focus:ring-brand-green/20"
                            aria-label={`Marca de ${it.nombre}`}
                          />
                        </td>
                        <td className="px-4 py-3">
                          <select
                            value={
                              PROCEDENCIAS.includes(it.procedencia)
                                ? it.procedencia
                                : it.procedencia || ""
                            }
                            onChange={(e) => updateItem(it.key, { procedencia: e.target.value })}
                            className="w-32 rounded-lg border border-slate-200 bg-slate-50 px-2 py-2 text-xs font-semibold text-navy outline-none transition focus:border-brand-green focus:bg-white focus:ring-2 focus:ring-brand-green/20"
                            aria-label={`Procedencia de ${it.nombre}`}
                          >
                            {it.procedencia && !PROCEDENCIAS.includes(it.procedencia) && (
                              <option value={it.procedencia}>{it.procedencia}</option>
                            )}
                            {PROCEDENCIAS.map((proc) => (
                              <option key={proc} value={proc}>
                                {proc}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-4 py-3">
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={it.precioUnitario}
                            onChange={(e) =>
                              updateItem(it.key, {
                                precioUnitario: Math.max(
                                  0,
                                  Number(e.target.value) || 0
                                ),
                              })
                            }
                            className="w-28 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-right text-sm font-bold text-navy outline-none transition focus:border-brand-green focus:bg-white focus:ring-2 focus:ring-brand-green/20"
                            aria-label={`Precio unitario de ${it.nombre}`}
                          />
                        </td>
                        <td className="px-4 py-3 text-right font-extrabold text-brand-green-dark">
                          {formatMoneda(it.cantidad * it.precioUnitario)}
                        </td>
                        <td className="px-4 py-3 text-center">
                          <motion.button
                            whileTap={{ scale: 0.9 }}
                            onClick={() => removeItem(it.key)}
                            aria-label={`Eliminar ${it.nombre}`}
                            className="cursor-pointer rounded-lg bg-red-50 p-2 text-red-500 transition hover:bg-red-100"
                          >
                            <Trash2 className="h-4 w-4" />
                          </motion.button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <datalist id="cotizador-marcas">
                  {MARCAS_SUGERIDAS.map((m) => (
                    <option key={m} value={m} />
                  ))}
                </datalist>
              </div>
            )}

            <div className="border-t border-slate-100 px-5 py-3 text-right text-sm">
              <span className="text-slate-400">
                Ajusta cantidad, unidad, marca, procedencia y precios en tiempo real antes de exportar.
              </span>
            </div>
          </section>

          <section className="rounded-3xl bg-[#1A1C38] p-6 shadow-2xl ring-1 ring-[#EAB308]/40">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs font-extrabold uppercase tracking-[0.2em] text-[#EAB308]">
                Total General
              </p>
              <span className="rounded-full bg-white/10 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-white/70 ring-1 ring-white/15">
                {items.length} ítems
              </span>
            </div>
            <p className="mt-2 text-3xl font-extrabold text-[#3BB54A] sm:text-4xl">
              {formatMoneda(total)}
            </p>
            <div className="mt-4 border-t border-white/10 pt-4">
              <p className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-[#EAB308]">
                Total en Literal
              </p>
              <p className="mt-1.5 text-sm font-bold leading-relaxed text-[#EAB308] sm:text-base">
                {sonLiteral}
              </p>
            </div>
          </section>
        </div>

        <footer className="shrink-0 border-t border-slate-200 bg-white px-6 py-4">
          <div className="flex flex-col gap-3 sm:flex-row">
            <div className="relative flex-1">
              <motion.button
                whileTap={{ scale: deshabilitado || exportando ? 1 : 0.97 }}
                onClick={() => setPdfMenuOpen((v) => !v)}
                disabled={deshabilitado || !!exportando}
                className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-red-600 px-4 py-3 text-sm font-bold text-white shadow-lg shadow-red-600/25 transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {exportando?.startsWith("pdf") ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <FileText className="h-4 w-4" />
                )}
                {exportando?.startsWith("pdf")
                  ? "Generando PDF..."
                  : "Descargar PDF"}
              </motion.button>
              <AnimatePresence>
                {pdfMenuOpen && !deshabilitado && !exportando && (
                  <motion.div
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 8 }}
                    className="absolute bottom-full left-0 right-0 mb-2 overflow-hidden rounded-2xl bg-white p-1.5 shadow-2xl ring-1 ring-slate-200"
                  >
                    <button
                      onClick={() => exportToPDF("digital")}
                      className="flex w-full cursor-pointer items-start gap-3 rounded-xl px-3 py-2.5 text-left transition hover:bg-slate-100"
                    >
                      <FileText className="mt-0.5 h-4 w-4 shrink-0 text-[#1A1C38]" />
                      <span>
                        <span className="block text-xs font-bold text-navy">
                          PDF Digital
                        </span>
                        <span className="block text-[11px] text-slate-500">
                          Con logo, marca de agua y pie institucional.
                        </span>
                      </span>
                    </button>
                    <button
                      onClick={() => exportToPDF("print")}
                      className="flex w-full cursor-pointer items-start gap-3 rounded-xl px-3 py-2.5 text-left transition hover:bg-slate-100"
                    >
                      <FileText className="mt-0.5 h-4 w-4 shrink-0 text-slate-700" />
                      <span>
                        <span className="block text-xs font-bold text-navy">
                          PDF para Impresión
                        </span>
                        <span className="block text-[11px] text-slate-500">
                          Blanco y negro, sin banner ni marca de agua.
                        </span>
                      </span>
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
            <motion.button
              whileTap={{ scale: deshabilitado || exportando ? 1 : 0.97 }}
              onClick={exportToExcel}
              disabled={deshabilitado || !!exportando}
              className="flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-full bg-[#3BB54A] px-4 py-3 text-sm font-bold text-white shadow-lg shadow-brand-green/25 transition hover:bg-[#2e943c] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {exportando === "excel" ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <FileSpreadsheet className="h-4 w-4" />
              )}
              {exportando === "excel" ? "Generando Excel..." : "Exportar Excel"}
            </motion.button>
            <motion.button
              whileTap={{ scale: deshabilitado ? 1 : 0.97 }}
              onClick={enviarWhatsApp}
              disabled={deshabilitado}
              className="flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-full bg-[#25D366] px-4 py-3 text-sm font-bold text-white shadow-lg shadow-emerald-500/25 transition hover:bg-[#1ebe5a] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <MessageCircle className="h-4 w-4" />
              Enviar por WhatsApp
            </motion.button>
          </div>
          <p className="mt-3 flex items-center justify-center gap-1.5 text-center text-[11px] text-slate-400">
            <PackagePlus className="h-3.5 w-3.5" />
            {modo === "interno"
              ? "Cotización interna: el resumen se envía al WhatsApp del cliente registrado."
              : "Cotización pública: el resumen se envía directo a Estab Group."}
          </p>
        </footer>

        <AnimatePresence>
          {terminosOpen && (
            <motion.div
              className="fixed inset-0 z-[130] flex items-center justify-center bg-[#0B0D1F]/70 p-4 backdrop-blur-sm"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => !terminosGuardando && setTerminosOpen(false)}
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.95, y: 12 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: 12 }}
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-xl rounded-3xl bg-white p-6 shadow-2xl"
                role="dialog"
                aria-modal="true"
                aria-label="Términos de Cotización"
              >
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h3 className="text-base font-extrabold text-navy">
                      Términos de Cotización
                    </h3>
                    <p className="mt-1 text-xs text-slate-500">
                      Este texto se imprime en el PDF y el Excel de todas las
                      cotizaciones. Escribe un término por línea.
                    </p>
                  </div>
                  <button
                    onClick={() => !terminosGuardando && setTerminosOpen(false)}
                    aria-label="Cerrar términos"
                    className="cursor-pointer rounded-full bg-slate-100 p-2 text-slate-500 transition hover:bg-slate-200"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <textarea
                  value={terminosTexto}
                  onChange={(e) => setTerminosTexto(e.target.value)}
                  rows={9}
                  className="mt-4 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm leading-relaxed text-navy outline-none transition focus:border-brand-green focus:bg-white focus:ring-2 focus:ring-brand-green/20"
                  placeholder="• Escribe aquí los términos de la cotización..."
                />
                {terminosError && (
                  <p className="mt-2 text-xs font-semibold text-red-500">
                    {terminosError}
                  </p>
                )}
                <div className="mt-5 flex justify-end gap-2">
                  <button
                    onClick={() => setTerminosOpen(false)}
                    disabled={terminosGuardando}
                    className="cursor-pointer rounded-full bg-slate-100 px-4 py-2.5 text-sm font-bold text-slate-600 transition hover:bg-slate-200 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    Cancelar
                  </button>
                  <button
                    onClick={guardarTerminos}
                    disabled={terminosGuardando}
                    className="flex cursor-pointer items-center gap-2 rounded-full bg-[#3BB54A] px-5 py-2.5 text-sm font-bold text-white shadow-lg shadow-brand-green/25 transition hover:bg-[#2e943c] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {terminosGuardando ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Save className="h-4 w-4" />
                    )}
                    {terminosGuardando ? "Guardando..." : "Guardar"}
                  </button>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.aside>
    </motion.div>
  )
}

export default CotizadorPanel