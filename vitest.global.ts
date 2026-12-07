import { execSync } from "node:child_process"

const prueba = "postgresql://requerimientos:requerimientos@127.0.0.1:5432/requerimientos_test"

export default function preparar() {
  execSync("npx prisma migrate deploy", {
    stdio: "inherit",
    env: { ...process.env, DATABASE_URL: prueba, DIRECT_URL: prueba },
  })
}
