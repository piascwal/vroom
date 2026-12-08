/** Élément du document par son id, typé ; une absence est une erreur de balisage, pas un cas à gérer. */
export function byId<T extends HTMLElement = HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`#${id} absent de la page`);
  return el as T;
}
