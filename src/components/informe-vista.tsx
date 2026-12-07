import type { ReactNode } from "react"
import Link from "next/link"
import { AlertTriangleIcon, CalendarClockIcon, CheckIcon, ClapperboardIcon, Clock3Icon, TargetIcon } from "lucide-react"
import type { InformePdf } from "@/lib/informe-pdf"
import type { InformePersonaVista, TareaInforme } from "@/lib/informe-persona"
import { CLASE_URGENCIA, etiquetaUrgencia, esUrgencia } from "@/lib/urgencia"
import { FRENTE_LABEL, type FrenteContenido } from "@/lib/contenidos"
import { TEAMS, TEAM_LABEL } from "@/lib/domain"

type Opcion = { id: string; nombre: string }
type Resumen = Opcion & { termino: number; curso: number; vencido: number; proximo: number }
type ProyectoOpcion = { id: string; name: string }

function fechaCorta(iso: string | null) {
  if (!iso) return ""
  const [anio, mes, dia] = iso.split("-")
  return `${dia}/${mes}/${anio}`
}

function frente(valor: string) {
  return valor in FRENTE_LABEL ? FRENTE_LABEL[valor as FrenteContenido] : valor
}

function consultaDe(base: Record<string, string>) {
  const params = new URLSearchParams()
  for (const [clave, valor] of Object.entries(base)) {
    if (valor) params.set(clave, valor)
  }
  return params.toString()
}

export function InformeVista({
  semana,
  semanas,
  area,
  proyecto,
  persona,
  proyectos,
  opciones,
  general,
  personas,
  detalle,
  denegado,
}: {
  semana: string
  semanas: { valor: string; rotulo: string }[]
  area: string
  proyecto: string
  persona: string
  proyectos: ProyectoOpcion[]
  opciones: Opcion[]
  general: InformePdf
  personas: Resumen[]
  detalle: InformePersonaVista | null
  denegado: boolean
}) {
  const filtros = { semana, area, proyecto }
  const pdf = `/api/informes?${consultaDe({ ...filtros, ...(detalle ? { persona: detalle.id } : {}) })}`
  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-heading text-3xl text-[#15122A] sm:text-4xl">{detalle ? detalle.nombre : "Informe semanal"}</h1>
          <p className="mt-1 text-sm text-[#667085]" data-testid="rotulo-semana">
            {detalle ? detalle.rotulo : general.rotulo}
            {detalle ? " · lo que hizo, a qué objetivo aporta y cómo va ese objetivo." : " · cumplimiento de proyectos, entregables, actividades y KPIs."}
          </p>
        </div>
        <a href={pdf} className="inline-flex h-10 items-center rounded-lg bg-[#1658B0] px-3 text-sm font-medium text-white">Descargar PDF</a>
      </div>
      <form className="grid gap-3 rounded-xl border border-[#E4E7EC] bg-white p-4 sm:grid-cols-2 lg:grid-cols-4" action="/informes">
        <label className="grid gap-1 text-xs text-[#667085]">Semana
          <select name="semana" defaultValue={semana} aria-label="Semana" className="h-10 rounded-lg border border-[#E4E7EC] px-2 text-sm text-[#15122A]">
            {semanas.map((item) => <option key={item.valor} value={item.valor}>{item.rotulo}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-xs text-[#667085]">Área
          <select name="area" defaultValue={area} aria-label="Área del informe" className="h-10 rounded-lg border border-[#E4E7EC] px-2 text-sm text-[#15122A]"><option value="">Todas</option>{TEAMS.map((team) => <option key={team} value={team}>{TEAM_LABEL[team]}</option>)}</select>
        </label>
        <label className="grid gap-1 text-xs text-[#667085]">Proyecto
          <select name="proyecto" defaultValue={proyecto} aria-label="Proyecto del informe" className="h-10 rounded-lg border border-[#E4E7EC] px-2 text-sm text-[#15122A]"><option value="">Todos</option>{proyectos.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select>
        </label>
        <label className="grid gap-1 text-xs text-[#667085]">Persona
          <select name="persona" defaultValue={persona} aria-label="Persona del informe" className="h-10 rounded-lg border border-[#E4E7EC] px-2 text-sm text-[#15122A]"><option value="">Informe general</option>{opciones.map((item) => <option key={item.id} value={item.id}>{item.nombre}</option>)}</select>
        </label>
        <div className="flex items-center gap-3 sm:col-span-2 lg:col-span-4">
          <button className="h-10 rounded-lg border border-[#E4E7EC] px-3 text-sm text-[#15122A]" type="submit">Ver informe</button>
          {detalle ? <Link href={`/informes?${consultaDe(filtros)}`} className="text-sm text-[#1658B0]">Volver al informe general</Link> : null}
        </div>
      </form>
      {denegado ? <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800" role="alert">No puede ver el informe de esa persona. El general sigue disponible.</p> : null}
      {detalle ? <DetalleInforme detalle={detalle} /> : <GeneralInforme general={general} personas={personas} filtros={filtros} />}
    </div>
  )
}

function Tarjeta({ etiqueta, valor, detalle, tono }: { etiqueta: string; valor: number | string; detalle?: string; tono: string }) {
  return (
    <article className="rounded-xl border border-[#E4E7EC] bg-white p-3">
      <p className="text-xs text-[#667085]">{etiqueta}</p>
      <p className={`mt-1 font-heading text-3xl ${tono}`}>{valor}</p>
      {detalle ? <p className="mt-1 text-xs text-[#98A2B3]">{detalle}</p> : null}
    </article>
  )
}

function Barra({ valor, tono = "bg-[#1658B0]" }: { valor: number; tono?: string }) {
  return (
    <span className="mt-2 block h-2 overflow-hidden rounded-full bg-[#E7F0FB]">
      <span className={`block h-2 rounded-full ${tono}`} style={{ width: `${Math.max(0, Math.min(100, valor))}%` }} />
    </span>
  )
}

function Grafico({ partes }: { partes: { etiqueta: string; valor: number; color: string }[] }) {
  const total = partes.reduce((suma, parte) => suma + parte.valor, 0)
  return (
    <section className="rounded-xl border border-[#E4E7EC] bg-white p-4" data-testid="grafico-cumplimiento">
      <h2 className="text-sm font-semibold text-[#15122A]">Cumplimiento</h2>
      <div className="mt-3 flex h-3 overflow-hidden rounded-full bg-[#F3F4F6]" role="img" aria-label={partes.map((parte) => `${parte.valor} ${parte.etiqueta}`).join(", ") || "Sin actividades en el corte"}>
        {total === 0 ? null : partes.map((parte) => (
          <span key={parte.etiqueta} className={parte.color} style={{ width: `${(parte.valor / total) * 100}%` }} />
        ))}
      </div>
      <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-[#3d4a63]">
        {partes.map((parte) => (
          <li key={parte.etiqueta} className="inline-flex items-center gap-1.5">
            <span className={`size-2 rounded-full ${parte.color}`} />
            {parte.valor} {parte.etiqueta}
          </li>
        ))}
      </ul>
    </section>
  )
}

function GeneralInforme({ general, personas, filtros }: { general: InformePdf; personas: Resumen[]; filtros: { semana: string; area: string; proyecto: string } }) {
  return (
    <div className="space-y-4" data-testid="informe-general">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Tarjeta etiqueta="Cumplimiento" valor={`${general.cumplimiento}%`} detalle="Actividades hechas sobre el total" tono="text-[#1658B0]" />
        <Tarjeta etiqueta="A tiempo" valor={general.aTiempo} tono="text-emerald-600" />
        <Tarjeta etiqueta="En riesgo" valor={general.enRiesgo} tono="text-amber-700" />
        <Tarjeta etiqueta="Vencidos" valor={general.vencidos} tono="text-red-700" />
      </div>
      <Grafico partes={[
        { etiqueta: "a tiempo", valor: general.aTiempo, color: "bg-emerald-500" },
        { etiqueta: "en riesgo", valor: general.enRiesgo, color: "bg-amber-400" },
        { etiqueta: "vencidos", valor: general.vencidos, color: "bg-red-500" },
      ]} />
      <section className="rounded-xl border border-[#E4E7EC] bg-white p-4">
        <h2 className="text-sm font-semibold text-[#15122A]">Por persona</h2>
        {personas.length === 0 ? <p className="mt-2 text-sm text-[#98A2B3]">Nadie tiene actividades en este corte.</p> : (
          <ul className="mt-3 grid gap-2 sm:grid-cols-2">
            {personas.map((item) => (
              <li key={item.id}>
                <Link href={`/informes?${consultaDe({ ...filtros, persona: item.id })}`} className="flex items-center justify-between gap-3 rounded-lg border border-[#E4E7EC] px-3 py-2 hover:border-[#1658B0]">
                  <span className="truncate text-sm font-medium text-[#15122A]">{item.nombre}</span>
                  <span className="shrink-0 text-[11px] text-[#667085]">{item.termino} hechas · {item.vencido} vencidas</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-[#15122A]">Proyectos</h2>
        {general.proyectos.length === 0 ? <p className="text-sm text-[#98A2B3]">Ningún proyecto en este corte.</p> : general.proyectos.map((item) => (
          <article key={item.nombre} className="rounded-xl border border-[#E4E7EC] bg-white p-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="font-medium text-[#15122A]">{item.nombre}</h3>
              <span className="text-xs text-[#667085]">{item.area} · {item.estado}</span>
            </div>
            <p className="mt-2 text-sm text-[#1658B0]">{item.porcentaje}%</p>
            <Barra valor={item.porcentaje} />
            <p className="mt-2 text-xs text-[#667085]">{item.hechasSemana.length} hechas esta semana · {item.planeadas.length} planeadas · {item.vencidas.length} vencidas · {item.horasReales} h registradas</p>
          </article>
        ))}
      </section>
      <section className="rounded-xl border border-[#E4E7EC] bg-white p-4">
        <h2 className="text-sm font-semibold text-[#15122A]">KPIs del corte</h2>
        {general.kpis.length === 0 ? <p className="mt-2 text-sm text-[#98A2B3]">Sin KPIs en este corte.</p> : (
          <ul className="mt-3 grid gap-2">
            {general.kpis.map((kpi) => (
              <li key={`${kpi.ambito}-${kpi.nombre}`} className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
                <span className="text-[#15122A]">{kpi.nombre}</span>
                <span className="text-xs text-[#667085]">{kpi.ambito} · {kpi.medida} · {kpi.estado}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}

function Pildora({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <span className={`inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[11px] ${className}`}>{children}</span>
}

function FilaTarea({ tarea }: { tarea: TareaInforme }) {
  const aporta = [tarea.proyecto, tarea.objetivo, tarea.entregable].filter(Boolean).join(" · ")
  return (
    <li className="rounded-lg border border-[#F0F2F5] px-3 py-2">
      <Link href={`/plan/tarea/${tarea.id}`} className="text-sm font-medium text-[#15122A] hover:text-[#1658B0]">{tarea.titulo}</Link>
      <p className="mt-0.5 text-xs text-[#667085]">{aporta}</p>
      <p className="mt-1.5 flex flex-wrap gap-1">
        {tarea.kpi ? <Pildora className="bg-[#E7F0FB] text-[#1658B0]"><TargetIcon className="size-3" aria-hidden />{tarea.kpi}</Pildora> : <Pildora className="bg-[#F3F4F6] text-[#667085]"><TargetIcon className="size-3" aria-hidden />Sin KPI</Pildora>}
        {tarea.sinFecha ? <Pildora className="bg-[#F3F4F6] text-[#667085]"><CalendarClockIcon className="size-3" aria-hidden />Sin fecha</Pildora> : <Pildora className="bg-[#F3F4F6] text-[#3d4a63]">{fechaCorta(tarea.vence)}</Pildora>}
        {esUrgencia(tarea.urgencia) ? <Pildora className={CLASE_URGENCIA[tarea.urgencia]}>{etiquetaUrgencia(tarea.urgencia)}</Pildora> : <Pildora className="bg-[#F3F4F6] text-[#667085]">Sin urgencia</Pildora>}
      </p>
    </li>
  )
}

function Grupo({ titulo, icono, tareas, vacio }: { titulo: string; icono: ReactNode; tareas: TareaInforme[]; vacio: string }) {
  return (
    <section className="rounded-xl border border-[#E4E7EC] bg-white p-4">
      <h2 className="flex items-center gap-2 text-sm font-semibold text-[#15122A]">{icono}{titulo}</h2>
      {tareas.length === 0 ? <p className="mt-2 text-sm text-[#98A2B3]">{vacio}</p> : <ul className="mt-3 grid gap-2">{tareas.map((tarea) => <FilaTarea key={tarea.id} tarea={tarea} />)}</ul>}
    </section>
  )
}

function DetalleInforme({ detalle }: { detalle: InformePersonaVista }) {
  return (
    <div className="space-y-4" data-testid="informe-persona">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Tarjeta etiqueta="Terminó" valor={detalle.termino.length} tono="text-emerald-600" />
        <Tarjeta etiqueta="En curso" valor={detalle.curso.length} tono="text-[#1658B0]" />
        <Tarjeta etiqueta="Vencido" valor={detalle.vencido.length} tono="text-red-700" />
        <Tarjeta etiqueta="Próximo a vencer" valor={detalle.proximo.length} detalle="Vence en la semana y aún está a tiempo" tono="text-amber-700" />
      </div>
      <Grafico partes={[
        { etiqueta: "a tiempo", valor: detalle.cumplimiento.aTiempo, color: "bg-emerald-500" },
        { etiqueta: "tarde", valor: detalle.cumplimiento.tarde, color: "bg-amber-400" },
        { etiqueta: "vencido", valor: detalle.cumplimiento.vencido, color: "bg-red-500" },
      ]} />
      <ul className="flex flex-wrap gap-2 text-xs">
        <li className="rounded-full bg-[#F3F4F6] px-2 py-1 text-[#667085]">{detalle.huecos.sinKpi} sin KPI</li>
        <li className="rounded-full bg-[#F3F4F6] px-2 py-1 text-[#667085]">{detalle.huecos.sinFecha} sin fecha</li>
        <li className="rounded-full bg-[#F3F4F6] px-2 py-1 text-[#667085]">{detalle.huecos.sinUrgencia} sin urgencia</li>
        {detalle.pendientesDespues > 0 ? <li className="rounded-full bg-[#F3F4F6] px-2 py-1 text-[#667085]">{detalle.pendientesDespues} pendientes para después</li> : null}
      </ul>
      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-[#15122A]">Cómo va cada objetivo</h2>
        {detalle.objetivos.length === 0 ? <p className="text-sm text-[#98A2B3]">Ninguna de sus actividades apunta a un objetivo.</p> : detalle.objetivos.map((objetivo) => (
          <article key={objetivo.id} className="rounded-xl border border-[#E4E7EC] bg-white p-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="font-medium text-[#15122A]">{objetivo.titulo}</h3>
              <span className="text-xs text-[#667085]">{objetivo.hechas} de {objetivo.total} actividades hechas</span>
            </div>
            {objetivo.kpis.length === 0 ? <p className="mt-2 text-xs text-[#98A2B3]">Este objetivo no tiene KPI.</p> : objetivo.kpis.map((kpi) => (
              <div key={kpi.nombre} className="mt-3">
                <p className="flex items-center justify-between gap-2 text-sm text-[#15122A]"><span className="inline-flex items-center gap-1"><TargetIcon className="size-3.5 text-[#1658B0]" aria-hidden />{kpi.nombre}</span><span className="text-xs text-[#667085]">{kpi.medida}</span></p>
                <Barra valor={kpi.avance} />
              </div>
            ))}
          </article>
        ))}
      </section>
      <Grupo titulo="Terminó" icono={<CheckIcon className="size-4 text-emerald-600" aria-hidden />} tareas={detalle.termino} vacio="No cerró actividades en esta semana." />
      <Grupo titulo="En curso" icono={<Clock3Icon className="size-4 text-[#1658B0]" aria-hidden />} tareas={detalle.curso} vacio="No tiene actividades en curso fuera de lo vencido o de esta semana." />
      <Grupo titulo="Vencido" icono={<AlertTriangleIcon className="size-4 text-red-700" aria-hidden />} tareas={detalle.vencido} vacio="Nada vencido en este corte." />
      <Grupo titulo="Próximo a vencer" icono={<CalendarClockIcon className="size-4 text-amber-700" aria-hidden />} tareas={detalle.proximo} vacio="Nada por vencer dentro de la semana." />
      <section className="rounded-xl border border-[#E4E7EC] bg-white p-4">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-[#15122A]"><ClapperboardIcon className="size-4 text-[#1658B0]" aria-hidden />Contenido</h2>
        {detalle.piezas.length === 0 ? <p className="mt-2 text-sm text-[#98A2B3]">Sin piezas de contenido en esta semana.</p> : (
          <ul className="mt-3 grid gap-2">
            {detalle.piezas.map((pieza) => (
              <li key={pieza.codigo} className="text-sm text-[#15122A]">
                <span className="font-medium">{pieza.codigo}</span>
                <span className="text-[#3d4a63]"> · {pieza.titulo}</span>
                <span className="block text-xs text-[#667085]">{frente(pieza.frente)} · {pieza.tipo}{pieza.canal ? ` · ${pieza.canal}` : ""} · entrega {fechaCorta(pieza.fechaEntrega)}{pieza.fechaPublicacion ? ` · publica ${fechaCorta(pieza.fechaPublicacion)}` : ""}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
