"use client"

import { useEffect, useLayoutEffect, useState, type ReactNode } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import {
  ChevronDownIcon,
  HelpCircleIcon,
  ChartColumnIcon,
  ClipboardListIcon,
  CalendarDaysIcon,
  GaugeIcon,
  LayoutDashboardIcon,
  TargetIcon,
  TrendingUpIcon,
  UsersIcon,
  PanelLeftIcon,
  PlusIcon,
  StarIcon,
  ClockIcon,
  FilterIcon,
  ListIcon,
  HomeIcon,
  InboxIcon,
  SearchIcon,
  BookOpenIcon,
  Building2Icon,
  Trash2Icon,
  WorkflowIcon,
} from "lucide-react"
import { Atajos, BotonAtajos } from "@/components/atajos"
import { IconoExperimento } from "@/components/growth-iconos"
import { CampanaAvisos } from "@/components/campana-avisos"
import { PageHeader } from "@/components/page-header"
import { salir } from "@/server/actions"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { ROLE_LABEL, esEspacio, type Actor } from "@/lib/domain"
import { puedeVerMatriz } from "@/lib/objetivos"
import { cn } from "@/lib/utils"
import { CajonTarea, RestaurarScroll } from "@/components/cajon-tarea"

export type EspacioNav = { id: string; name: string }

export function Marco({
  actor,
  espacios,
  unread,
  puedeAdmin,
  puedeRadicar,
  puedePlanner,
  puedeCola,
  puedeTablero,
  puedeBandeja,
  puedeGrowth,
  rendimiento,
  children,
}: {
  actor: Actor
  espacios: EspacioNav[]
  unread: number
  puedeAdmin: boolean
  puedeRadicar: boolean
  puedePlanner: boolean
  puedeCola: boolean
  puedeTablero: boolean
  puedeBandeja: boolean
  puedeGrowth: boolean
  rendimiento: "equipo" | "propio" | null
  children: React.ReactNode
}) {
  const path = usePathname()
  const inicio = actor.role === "SOLICITANTE" ? "/mis-solicitudes" : "/panel"
  const [abierta, setAbierta] = useState(true)
  const [enCalendario, setEnCalendario] = useState(false)
  const [recientes, setRecientes] = useState<EspacioNav[]>([])
  const [espaciosAbiertos, setEspaciosAbiertos] = useState(true)
  useEffect(() => {
    try {
      setRecientes(JSON.parse(localStorage.getItem("planer-recientes") || "[]"))
    } catch {
      setRecientes([])
    }
  }, [])
  useLayoutEffect(() => {
    function aplicar() {
      const calendario = document.body.dataset.calendario === "1"
      setEnCalendario(calendario)
      if (calendario) setAbierta(localStorage.getItem("contenidos-sidebar") === "abierta")
      else setAbierta(localStorage.getItem("planer-sidebar") !== "cerrada")
    }
    aplicar()
    const obs = new MutationObserver(aplicar)
    obs.observe(document.body, { attributes: true, attributeFilter: ["data-calendario"] })
    return () => obs.disconnect()
  }, [])
  function alternar() {
    setAbierta((valor) => {
      const siguiente = !valor
      const clave = document.body.dataset.calendario === "1" ? "contenidos-sidebar" : "planer-sidebar"
      localStorage.setItem(clave, siguiente ? "abierta" : "cerrada")
      return siguiente
    })
  }
  return (
    <CajonTarea actorId={actor.id} actorNombre={actor.name}>
    <div className="min-h-screen bg-background text-foreground lg:grid lg:h-screen lg:overflow-hidden" style={{ gridTemplateColumns: abierta ? "248px 1fr" : "64px 1fr" }}>
      <aside className={cn("hidden border-r border-sidebar-border bg-sidebar text-sidebar-foreground lg:flex lg:flex-col", abierta ? "px-3" : "px-2")}>
        <div className="flex items-center justify-between py-4">
          {abierta ? (
            <Link href={inicio} className="px-2">
              <p className="text-lg font-semibold leading-none text-[#1658B0]">Planer</p>
              <p className="mt-1 text-[11px] text-muted-foreground">CIFES · Luvania</p>
            </Link>
          ) : <span className="sr-only">Planer</span>}
          <button type="button" onClick={alternar} className="inline-flex size-8 items-center justify-center rounded-md hover:bg-sidebar-accent" aria-label={abierta ? "Contraer menú" : "Expandir menú"}>
            <PanelLeftIcon className="size-4" />
          </button>
        </div>
        <nav className="flex flex-1 flex-col gap-1 overflow-y-auto pb-6 text-sm" aria-label="Principal">
          {puedePlanner ? <Enlace href="/plan" activo={path.startsWith("/plan")} etiqueta="Plan de trabajo" icono={<ClipboardListIcon className="size-4" />} compacta={!abierta} /> : null}
          <Enlace href="/requerimientos" activo={path.startsWith("/requerimientos") && !path.endsWith("/nuevo")} etiqueta="Requerimientos" icono={<ListIcon className="size-4" />} compacta={!abierta} />
          <GrupoMenu id="seguimiento" titulo="Seguimiento" path={path} compacta={!abierta}>
            {actor.role === "SOLICITANTE" ? null : <Enlace href="/panel" activo={path === "/panel"} etiqueta="Para ti" icono={<HomeIcon className="size-4" />} compacta={!abierta} />}
            <Recientes items={recientes} compacta={!abierta} destino={inicio} />
            {actor.role === "SOLICITANTE" ? null : <Enlace href="/panel?tab=marcado" activo={false} etiqueta="Favoritos" icono={<StarIcon className="size-4" />} compacta={!abierta} />}
            {puedePlanner ? <Enlace href="/planner" activo={path.startsWith("/planner")} etiqueta="Planner" icono={<LayoutDashboardIcon className="size-4" />} compacta={!abierta} /> : null}
            {puedeTablero ? <Enlace href="/paneles" activo={path.startsWith("/paneles") || path.startsWith("/gerencia")} etiqueta="Paneles" icono={<LayoutDashboardIcon className="size-4" />} compacta={!abierta} /> : null}
            {puedeTablero ? <Enlace href="/tablero" activo={path.startsWith("/tablero")} etiqueta="Tablero" icono={<LayoutDashboardIcon className="size-4" />} compacta={!abierta} /> : null}
            {puedeBandeja ? <Enlace href="/bandeja" activo={path.startsWith("/bandeja")} etiqueta="Bandeja de respuesta" icono={<InboxIcon className="size-4" />} compacta={!abierta} /> : null}
            {puedeCola ? <Enlace href="/cola" activo={path.startsWith("/cola")} etiqueta="Cola de entrada" icono={<FilterIcon className="size-4" />} compacta={!abierta} /> : null}
            {rendimiento ? <Enlace href="/rendimiento" activo={path.startsWith("/rendimiento")} etiqueta={rendimiento === "propio" ? "Mi rendimiento" : "Rendimiento"} icono={<ChartColumnIcon className="size-4" />} compacta={!abierta} /> : null}
            {puedePlanner ? <Enlace href="/fechas" activo={path.startsWith("/fechas")} etiqueta="Fechas especiales" icono={<CalendarDaysIcon className="size-4" />} compacta={!abierta} /> : null}
            <Enlace href="/mis-solicitudes" activo={path.startsWith("/mis-solicitudes")} etiqueta="Mis solicitudes" icono={<ClockIcon className="size-4" />} compacta={!abierta} />
          </GrupoMenu>
          {puedePlanner || puedeVerMatriz(actor) ? (
            <GrupoMenu id="objetivos" titulo="Objetivos y KPIs" path={path} compacta={!abierta}>
              {puedePlanner ? <Enlace href="/objetivos" activo={path.startsWith("/objetivos")} etiqueta="Objetivos" icono={<TargetIcon className="size-4" />} compacta={!abierta} /> : null}
              {puedePlanner ? <Enlace href="/informes" activo={path.startsWith("/informes")} etiqueta="Informe semanal" icono={<ClipboardListIcon className="size-4" />} compacta={!abierta} /> : null}
              {puedePlanner ? <Enlace href="/kpis" activo={path === "/kpis"} etiqueta="KPIs" icono={<GaugeIcon className="size-4" />} compacta={!abierta} /> : null}
              {puedePlanner ? <Enlace href="/kpis/areas" activo={path.startsWith("/kpis/areas")} etiqueta="KPIs por área" icono={<GaugeIcon className="size-4" />} compacta={!abierta} /> : null}
              {puedeCola ? <Enlace href="/kpis/personas" activo={path.startsWith("/kpis/personas")} etiqueta="KPIs por persona" icono={<UsersIcon className="size-4" />} compacta={!abierta} /> : null}
              {puedeVerMatriz(actor) ? <Enlace href="/kpis/mios" activo={path.startsWith("/kpis/mios")} etiqueta="Mis KPIs" icono={<GaugeIcon className="size-4" />} compacta={!abierta} /> : null}
            </GrupoMenu>
          ) : null}
          {puedeGrowth ? <Enlace href="/growth" activo={path.startsWith("/growth")} etiqueta="Growth" icono={<TrendingUpIcon className="size-4" />} compacta={!abierta} /> : null}
          {actor.role !== "SOLICITANTE" ? (
            <GrupoMenu id="equipo" titulo="Equipo" path={path} compacta={!abierta}>
              <Enlace href="/personas" activo={path.startsWith("/personas")} etiqueta="Personas" icono={<UsersIcon className="size-4" />} compacta={!abierta} />
            </GrupoMenu>
          ) : null}
          <div className="mt-3">
            <button type="button" className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-[11px] font-semibold tracking-[0.08em] text-muted-foreground uppercase hover:bg-sidebar-accent" onClick={() => setEspaciosAbiertos((v) => !v)} aria-expanded={espaciosAbiertos}>
              <ChevronDownIcon className={cn("size-3", espaciosAbiertos ? "" : "-rotate-90")} />
              {abierta ? "Espacios" : <span className="sr-only">Espacios</span>}
            </button>
            {espaciosAbiertos && abierta ? (
              <div className="mt-1 grid gap-0.5">
                {espacios.filter((espacio) => esEspacio(espacio.name)).length === 0 ? <p className="px-2 text-xs text-muted-foreground">Todavía no hay espacios.</p> : espacios.filter((espacio) => esEspacio(espacio.name)).map((espacio) => (
                  <div key={espacio.id}>
                    <Link href={`/espacios/${espacio.id}`} className={cn("flex items-center gap-2 rounded-md px-2 py-1.5 hover:bg-sidebar-accent", path.startsWith(`/espacios/${espacio.id}`) && "bg-sidebar-accent font-medium text-[#1658B0]")}>
                      <span className="inline-flex size-5 items-center justify-center rounded text-[10px] font-semibold text-white" style={{ background: espacio.name.toLowerCase().includes("luvania") ? "#EE876B" : "#1658B0" }}>{espacio.name.slice(0, 1)}</span>
                      <span className="truncate">{espacio.name}</span>
                    </Link>
                    <Link href={`/espacios/${espacio.id}`} className="block px-9 py-0.5 text-xs text-muted-foreground hover:underline">Recientes</Link>
                  </div>
                ))}
              </div>
            ) : null}
          </div>
          {puedeAdmin ? (
            <GrupoMenu id="configuracion" titulo="Configuración" path={path} compacta={!abierta}>
              <Enlace href="/admin/usuarios" activo={path.startsWith("/admin/usuarios")} etiqueta="Usuarios" icono={<UsersIcon className="size-4" />} compacta={!abierta} />
              <Enlace href="/admin/areas" activo={path.startsWith("/admin/areas")} etiqueta="Áreas" icono={<WorkflowIcon className="size-4" />} compacta={!abierta} />
              <Enlace href="/admin/catalogos" activo={path.startsWith("/admin/catalogos")} etiqueta="Catálogos" icono={<BookOpenIcon className="size-4" />} compacta={!abierta} />
              <Enlace href="/admin/flujos" activo={path.startsWith("/admin/flujos")} etiqueta="Flujos y SLA" icono={<WorkflowIcon className="size-4" />} compacta={!abierta} />
              <Enlace href="/admin/papelera" activo={path.startsWith("/admin/papelera")} etiqueta="Papelera" icono={<Trash2Icon className="size-4" />} compacta={!abierta} />
              <Enlace href="/admin/ruteo" activo={path.startsWith("/admin/ruteo")} etiqueta="Ruteo" icono={<Building2Icon className="size-4" />} compacta={!abierta} />
            </GrupoMenu>
          ) : null}
        </nav>
      </aside>
      <div className="flex min-w-0 flex-col lg:h-screen">
        <header className="z-40 flex shrink-0 items-center gap-3 border-b border-border bg-white px-3 py-2">
          <Link href={inicio} className="text-sm font-semibold text-[#1658B0] lg:hidden">Planer</Link>
          <form action="/requerimientos" className="relative mx-auto w-full max-w-xl">
            <SearchIcon className="pointer-events-none absolute top-3 left-3 size-4 text-muted-foreground" />
            <input id="busqueda-global" name="q" aria-label="Buscar en Planer" placeholder="Buscar en Planer…" className="h-11 w-full rounded-[10px] border border-[#D9DEE7] bg-white pr-3 pl-9 text-sm" />
          </form>
          {puedeRadicar || puedePlanner || puedeGrowth ? (
            <DropdownMenu>
              <DropdownMenuTrigger className="inline-flex h-9 items-center gap-1 rounded-md bg-[#1658B0] px-3 text-sm font-medium text-white hover:bg-[#222B7C]">
                <PlusIcon className="size-4" /> Crear
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="min-w-56">
                {puedeRadicar ? <DropdownMenuItem asChild><Link href="/mis-solicitudes/radicar">Requerimiento</Link></DropdownMenuItem> : null}
                {puedePlanner ? <DropdownMenuItem asChild><Link href="/planner">Tarea en Planner</Link></DropdownMenuItem> : null}
                {puedeGrowth ? <DropdownMenuItem asChild><Link href="/growth/nuevo" className="flex items-center gap-2 whitespace-nowrap"><IconoExperimento />Experimento Growth</Link></DropdownMenuItem> : null}
              </DropdownMenuContent>
            </DropdownMenu>
          ) : null}
          <CampanaAvisos inicial={unread} />
          <BotonAtajos />
          <Link href="/ayuda" className="inline-flex size-9 items-center justify-center rounded-md hover:bg-muted" aria-label="Ayuda"><HelpCircleIcon className="size-4" /></Link>
          <Usuario actor={actor} />
        </header>
        <Atajos />
        <main className={cn("mx-auto min-h-0 w-full max-w-[1400px] flex-1 overflow-y-auto pt-1 pb-5", enCalendario ? "px-2" : "px-4 md:px-6")}>
          <RestaurarScroll />
          <PageHeader inicio={inicio} />
          {children}
        </main>
      </div>
    </div>
    </CajonTarea>
  )
}

function Enlace({ href, etiqueta, icono, activo, compacta }: { href: string; etiqueta: string; icono: React.ReactNode; activo: boolean; compacta: boolean }) {
  return (
    <Link href={href} title={etiqueta} className={cn("flex items-center gap-2 rounded-lg px-2 py-2 text-[14px] hover:bg-[#F4F7FC]", activo && "bg-[#E7F0FB] font-medium text-[#1658B0]")}>
      {icono}
      {compacta ? <span className="sr-only">{etiqueta}</span> : <span className="truncate">{etiqueta}</span>}
    </Link>
  )
}

function Recientes({ items, compacta, destino }: { items: EspacioNav[]; compacta: boolean; destino: string }) {
  if (compacta) return <Enlace href={destino} activo={false} etiqueta="Recientes" icono={<ClockIcon className="size-4" />} compacta />
  return (
    <div>
      <p className="flex items-center gap-2 px-2 py-1.5 text-sm"><ClockIcon className="size-4" /> Recientes</p>
      {items.slice(0, 4).map((item) => (
        <Link key={item.id} href={`/espacios/${item.id}`} className="block truncate px-8 py-0.5 text-xs text-muted-foreground hover:underline">{item.name}</Link>
      ))}
    </div>
  )
}

function Usuario({ actor }: { actor: Actor }) {
  const letras = actor.name.split(" ").slice(0, 2).map((p) => p[0]).join("").toUpperCase()
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="inline-flex size-9 items-center justify-center rounded-full bg-[#1658B0] text-xs font-semibold text-white" aria-label={`Cuenta de ${actor.name}`}>
        {letras || "P"}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuLabel className="font-normal">
          <span className="block text-sm">{actor.name}</span>
          <span className="block text-xs text-muted-foreground">{actor.email}</span>
          <span className="block text-xs text-muted-foreground">{ROLE_LABEL[actor.role]}</span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href="/perfil">Mi perfil</Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <form action={salir} className="w-full">
            <button type="submit" className="w-full text-left">Cerrar sesión</button>
          </form>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

const RUTAS_GRUPO: Record<string, string[]> = {
  seguimiento: ["/panel", "/planner", "/paneles", "/gerencia", "/tablero", "/bandeja", "/cola", "/rendimiento", "/fechas", "/mis-solicitudes"],
  objetivos: ["/objetivos", "/informes", "/kpis"],
  equipo: ["/personas"],
  configuracion: ["/admin"],
}

function GrupoMenu({ id, titulo, path, compacta, children }: { id: string; titulo: string; path: string; compacta: boolean; children: ReactNode }) {
  const coincide = (RUTAS_GRUPO[id] || []).some((ruta) => path === ruta || path.startsWith(`${ruta}/`) || path.startsWith(`${ruta}?`))
  const [abierto, setAbierto] = useState(false)
  useEffect(() => {
    const guardado = localStorage.getItem(`planer-grupo-${id}`)
    setAbierto(guardado === "1" || coincide || (guardado === null && coincide))
  }, [id, coincide])
  function alternar() {
    setAbierto((valor) => {
      localStorage.setItem(`planer-grupo-${id}`, valor ? "0" : "1")
      return !valor
    })
  }
  return (
    <div className="mt-2">
      <button type="button" className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-[11px] font-semibold tracking-[0.08em] text-muted-foreground uppercase hover:bg-sidebar-accent" aria-expanded={abierto} onClick={alternar}>
        <ChevronDownIcon className={cn("size-3", abierto ? "" : "-rotate-90")} />
        {compacta ? <span className="sr-only">{titulo}</span> : titulo}
      </button>
      {abierto ? <div className="mt-1 grid gap-0.5">{children}</div> : null}
    </div>
  )
}
