import { Link2Icon } from "lucide-react"
import { marcaEnlace } from "@/lib/contenidos"

const ESTILO: Record<string, string> = {
  drive: "bg-[#0F9D58] text-white",
  figma: "bg-[#A259FF] text-white",
  teams: "bg-[#5B5FC7] text-white",
  tiktok: "bg-[#15122A] text-white",
  instagram: "bg-[#E1306C] text-white",
  youtube: "bg-[#FF0000] text-white",
}

const LETRA: Record<string, string> = {
  drive: "D",
  figma: "F",
  teams: "M",
  tiktok: "T",
  instagram: "I",
  youtube: "Y",
}

export function IconoEnlace({ url }: { url: string }) {
  const marca = marcaEnlace(url)
  if (marca === "generico") return <Link2Icon className="size-3.5 text-[#1658B0]" aria-hidden />
  return <span className={`inline-flex size-4 items-center justify-center rounded text-[9px] font-semibold ${ESTILO[marca]}`} aria-hidden>{LETRA[marca]}</span>
}
