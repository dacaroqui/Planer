export function esAdministrador(actor: { active: boolean; isAdmin: boolean }) {
  return actor.active && actor.isAdmin
}

export function ocultarBorrados<T extends { deletedAt?: Date | string | null }>(items: T[]) {
  return items.filter((item) => !item.deletedAt)
}

export function tareaVisible(tarea: { proyectoBorrado?: boolean; entregableBorrado?: boolean }) {
  return !tarea.proyectoBorrado && !tarea.entregableBorrado
}

export const dondeTareaVisible = {
  AND: [
    { OR: [{ projectId: null }, { project: { deletedAt: null } }] },
    { OR: [{ entregableId: null }, { entregable: { deletedAt: null } }] },
  ],
}
