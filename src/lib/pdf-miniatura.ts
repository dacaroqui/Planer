import { execFile } from "node:child_process"
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"
import { promisify } from "node:util"

const ejecutar = promisify(execFile)

export async function miniaturaPdf(bytes: Buffer) {
  const directorio = await mkdtemp(path.join(tmpdir(), "pdf-vista-"))
  const entrada = path.join(directorio, "pieza.pdf")
  const salida = path.join(directorio, "pieza")
  try {
    await writeFile(entrada, bytes)
    await ejecutar("pdftoppm", ["-png", "-f", "1", "-l", "1", "-r", "72", "-singlefile", entrada, salida])
    return await readFile(`${salida}.png`)
  } catch {
    return null
  } finally {
    await rm(directorio, { recursive: true, force: true })
  }
}
