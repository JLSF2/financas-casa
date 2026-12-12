"use client";
/** Atualiza a lista de categorias guardada no celular (usada pela tela Lançar offline). */
export function cacheCategories(categories: string[]) {
  try {
    const key = "casa-financas:config";
    const cur = JSON.parse(localStorage.getItem(key) ?? "null");
    if (!cur || !Array.isArray(cur.people)) return; // só atualiza um cache completo
    localStorage.setItem(key, JSON.stringify({ ...cur, categories }));
  } catch {}
}
