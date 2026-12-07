import React from "react"
import path from "node:path"
import { Document, Font, Page, StyleSheet, Text, View, renderToBuffer } from "@react-pdf/renderer"

const regular = path.join(process.cwd(), "src/lib/fonts/Poppins-Regular.ttf")
const semi = path.join(process.cwd(), "src/lib/fonts/Poppins-SemiBold.ttf")

Font.register({
  family: "Poppins",
  fonts: [
    { src: regular, fontWeight: 400, fontStyle: "normal" },
    { src: regular, fontWeight: 400, fontStyle: "italic" },
    { src: semi, fontWeight: 600, fontStyle: "normal" },
    { src: semi, fontWeight: 600, fontStyle: "italic" },
    { src: semi, fontWeight: 700, fontStyle: "normal" },
    { src: semi, fontWeight: 700, fontStyle: "italic" },
  ],
})

const texto = { fontFamily: "Poppins", fontStyle: "normal" as const }

const estilos = StyleSheet.create({
  pagina: { ...texto, fontWeight: 400, fontSize: 10, color: "#15122A", padding: 36, paddingBottom: 48 },
  marca: { ...texto, color: "#1658B0", fontSize: 12, fontWeight: 600 },
  h1: { ...texto, fontSize: 22, fontWeight: 600, marginTop: 8 },
  h2: { ...texto, fontSize: 14, fontWeight: 600, marginTop: 14, marginBottom: 6, color: "#222B7C" },
  muted: { ...texto, fontWeight: 400, color: "#3d4a63" },
  fila: { ...texto, fontWeight: 400, flexDirection: "row", justifyContent: "space-between", marginBottom: 4 },
  barra: { height: 6, backgroundColor: "#E7F0FB", borderRadius: 3, marginVertical: 3 },
  relleno: { height: 6, backgroundColor: "#1658B0", borderRadius: 3 },
  tarjeta: { ...texto, fontWeight: 400, borderWidth: 1, borderColor: "#E4E7EC", borderRadius: 6, padding: 8, marginBottom: 8 },
  pie: { ...texto, fontWeight: 400, position: "absolute", bottom: 20, left: 36, right: 36, fontSize: 8, color: "#98A2B3", flexDirection: "row", justifyContent: "space-between" },
})

export type InformePdf = {
  semana: string
  desde: string
  hasta: string
  cumplimiento: number
  formula: string
  aTiempo: number
  enRiesgo: number
  vencidos: number
  proyectos: {
    nombre: string
    area: string
    porcentaje: number
    estado: string
    horasEstimadas: number
    horasReales: number
    entregables: { nombre: string; porcentaje: number; estado: string; fecha: string }[]
    hechasSemana: string[]
    planeadas: string[]
    vencidas: string[]
    kpisVinculados: { nombre: string; medida: string }[]
  }[]
  kpis: { nombre: string; ambito: string; medida: string; estado: string }[]
}

export function DocumentoInforme({ datos }: { datos: InformePdf }) {
  return (
    <Document title={`Informe ${datos.semana}`} author="Planer CIFES">
      <Page size="A4" style={estilos.pagina}>
        <Text style={estilos.marca}>CIFES · Luvania</Text>
        <Text style={estilos.h1}>Informe semanal de cumplimiento</Text>
        <Text style={estilos.muted}>{datos.semana} · {datos.desde} a {datos.hasta}</Text>
        <Text style={estilos.h2}>Resumen</Text>
        <View style={estilos.tarjeta}>
          <Text>Cumplimiento general {datos.cumplimiento}%</Text>
          <View style={estilos.barra}><View style={[estilos.relleno, { width: `${Math.min(100, datos.cumplimiento)}%` }]} /></View>
          <Text style={estilos.muted}>{datos.formula}</Text>
          <Text style={estilos.muted}>{datos.aTiempo} a tiempo · {datos.enRiesgo} en riesgo · {datos.vencidos} vencidos</Text>
        </View>
        <Text style={estilos.pie} render={({ pageNumber, totalPages }) => `Planer · ${pageNumber} / ${totalPages}`} fixed />
      </Page>
      {datos.proyectos.map((proyecto) => (
        <Page key={proyecto.nombre} size="A4" style={estilos.pagina}>
          <Text style={estilos.marca}>CIFES · Luvania</Text>
          <Text style={estilos.h2}>{proyecto.nombre}</Text>
          <Text style={estilos.muted}>{proyecto.area} · {proyecto.estado}</Text>
          <Text>Avance {proyecto.porcentaje}%</Text>
          <View style={estilos.barra}><View style={[estilos.relleno, { width: `${Math.min(100, proyecto.porcentaje)}%` }]} /></View>
          <Text>Horas estimadas {proyecto.horasEstimadas} · registradas {proyecto.horasReales}</Text>
          <Text style={estilos.h2}>Entregables</Text>
          {proyecto.entregables.length === 0 ? <Text style={estilos.muted}>Sin entregables en este corte.</Text> : proyecto.entregables.map((item) => (
            <View key={item.nombre} style={estilos.fila}>
              <Text>{item.nombre} · {item.fecha || "sin fecha"} · {item.estado}</Text>
              <Text>{item.porcentaje}%</Text>
            </View>
          ))}
          <Text style={estilos.h2}>Esta semana</Text>
          <Text>Hechas: {proyecto.hechasSemana.join(", ") || "ninguna"}</Text>
          <Text>Planeadas: {proyecto.planeadas.join(", ") || "ninguna"}</Text>
          <Text>Vencidas: {proyecto.vencidas.join(", ") || "ninguna"}</Text>
          <Text style={estilos.h2}>KPIs vinculados</Text>
          {proyecto.kpisVinculados.length === 0 ? <Text style={estilos.muted}>Sin KPI vinculado a las actividades.</Text> : proyecto.kpisVinculados.map((kpi) => (
            <Text key={kpi.nombre}>{kpi.nombre}: {kpi.medida}</Text>
          ))}
          <Text style={estilos.pie} render={({ pageNumber, totalPages }) => `Planer · ${pageNumber} / ${totalPages}`} fixed />
        </Page>
      ))}
      <Page size="A4" style={estilos.pagina}>
        <Text style={estilos.marca}>CIFES · Luvania</Text>
        <Text style={estilos.h2}>KPIs por objetivo y área</Text>
        {datos.kpis.length === 0 ? <Text style={estilos.muted}>Sin KPIs en este corte.</Text> : datos.kpis.map((kpi) => (
          <Text key={`${kpi.ambito}-${kpi.nombre}`}>{kpi.ambito} · {kpi.nombre}: {kpi.medida} · {kpi.estado}</Text>
        ))}
        <Text style={estilos.pie} render={({ pageNumber, totalPages }) => `Planer · ${pageNumber} / ${totalPages}`} fixed />
      </Page>
    </Document>
  )
}

export function pdfInforme(datos: InformePdf) {
  return renderToBuffer(<DocumentoInforme datos={datos} />)
}

export type InformePersonaPdf = {
  nombre: string
  semana: string
  desde: string
  hasta: string
  termino: { titulo: string; proyecto: string; objetivo: string | null; entregable: string | null; kpi: string | null }[]
  curso: { titulo: string; proyecto: string }[]
  vencido: { titulo: string; proyecto: string; vence: string | null }[]
  proximo: { titulo: string; proyecto: string; vence: string | null }[]
  cumplimiento: { aTiempo: number; tarde: number; vencido: number }
  huecos: { sinKpi: number; sinFecha: number; sinUrgencia: number }
  objetivos: { titulo: string; hechas: number; total: number; kpis: { nombre: string; medida: string; avance: number }[] }[]
  piezas: { codigo: string; titulo: string; frente: string; tipo: string; fechaEntrega: string }[]
}

function listaTareas(titulo: string, filas: { titulo: string; detalle: string }[]) {
  return (
    <View>
      <Text style={estilos.h2}>{titulo}</Text>
      {filas.length === 0 ? <Text style={estilos.muted}>Nada en este grupo.</Text> : filas.map((fila, indice) => (
        <Text key={`${titulo}-${indice}`}>{fila.titulo}{fila.detalle ? ` · ${fila.detalle}` : ""}</Text>
      ))}
    </View>
  )
}

export function DocumentoInformePersona({ datos }: { datos: InformePersonaPdf }) {
  return (
    <Document title={`Informe de ${datos.nombre}`} author="Planer CIFES">
      <Page size="A4" style={estilos.pagina}>
        <Text style={estilos.marca}>CIFES · Luvania</Text>
        <Text style={estilos.h1}>{datos.nombre}</Text>
        <Text style={estilos.muted}>{datos.semana} · {datos.desde} a {datos.hasta}</Text>
        <Text style={estilos.h2}>Resumen</Text>
        <View style={estilos.tarjeta}>
          <Text>{datos.termino.length} terminadas · {datos.curso.length} en curso · {datos.vencido.length} vencidas · {datos.proximo.length} próximas</Text>
          <Text style={estilos.muted}>{datos.cumplimiento.aTiempo} a tiempo · {datos.cumplimiento.tarde} tarde · {datos.cumplimiento.vencido} vencido</Text>
          <Text style={estilos.muted}>Sin KPI {datos.huecos.sinKpi} · sin fecha {datos.huecos.sinFecha} · sin urgencia {datos.huecos.sinUrgencia}</Text>
        </View>
        <Text style={estilos.h2}>Objetivos</Text>
        {datos.objetivos.length === 0 ? <Text style={estilos.muted}>Ninguna actividad de esta persona apunta a un objetivo.</Text> : datos.objetivos.map((objetivo) => (
          <View key={objetivo.titulo} style={estilos.tarjeta}>
            <Text>{objetivo.titulo}</Text>
            <Text style={estilos.muted}>{objetivo.hechas} de {objetivo.total} actividades hechas</Text>
            {objetivo.kpis.length === 0 ? <Text style={estilos.muted}>Sin KPI en el objetivo.</Text> : objetivo.kpis.map((kpi) => (
              <View key={kpi.nombre}>
                <Text>{kpi.nombre}: {kpi.medida}</Text>
                <View style={estilos.barra}><View style={[estilos.relleno, { width: `${kpi.avance}%` }]} /></View>
              </View>
            ))}
          </View>
        ))}
        {listaTareas("Terminó", datos.termino.map((item) => ({ titulo: item.titulo, detalle: [item.proyecto, item.objetivo, item.entregable, item.kpi].filter(Boolean).join(" · ") })))}
        {listaTareas("En curso", datos.curso.map((item) => ({ titulo: item.titulo, detalle: item.proyecto })))}
        {listaTareas("Vencido", datos.vencido.map((item) => ({ titulo: item.titulo, detalle: [item.proyecto, item.vence].filter(Boolean).join(" · ") })))}
        {listaTareas("Próximo a vencer", datos.proximo.map((item) => ({ titulo: item.titulo, detalle: [item.proyecto, item.vence].filter(Boolean).join(" · ") })))}
        <Text style={estilos.h2}>Contenido</Text>
        {datos.piezas.length === 0 ? <Text style={estilos.muted}>Sin piezas en esta semana.</Text> : datos.piezas.map((pieza) => (
          <Text key={pieza.codigo}>{pieza.codigo} · {pieza.titulo} · {pieza.frente} · {pieza.tipo} · {pieza.fechaEntrega}</Text>
        ))}
        <Text style={estilos.pie} render={({ pageNumber, totalPages }) => `Planer · ${pageNumber} / ${totalPages}`} fixed />
      </Page>
    </Document>
  )
}

export function pdfInformePersona(datos: InformePersonaPdf) {
  return renderToBuffer(<DocumentoInformePersona datos={datos} />)
}
