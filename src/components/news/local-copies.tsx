"use client";
import { useEffect } from "react";
import { asideKeyFor, draftKeyFor, parseCopy, type DraftCopy, type Snap } from "@/lib/noticias/news-draft";
import type { Article } from "@/lib/noticias/news";

/** Copias del editor de La Voz en este móvil (la lógica, en lib/noticias/news-draft.ts). */
export function readLocal(key: string): DraftCopy | null {
  try {
    return parseCopy(localStorage.getItem(key));
  } catch {
    return null;
  }
}
export function writeCopy(key: string, snap: Snap, at = Date.now()) {
  try { localStorage.setItem(key, JSON.stringify({ at, snap })); } catch {}
}
export function dropLocal(key: string) {
  try { localStorage.removeItem(key); } catch {}
}

/**
 * 5.23.0 · Qué borrador se está escribiendo en «Escribir» (/la-voz/nueva) una vez guardado en la app. Si el iPhone cierra
 * la app a medias, al volver se abre ese borrador en vez de una hoja en blanco. Se borra al salir del editor.
 */
const OPEN = "rv-voz-abierta";
const OPEN_FOR = 12 * 3_600_000;
export const setOpenDraft = (id: string | null) => {
  try { if (id) localStorage.setItem(OPEN, JSON.stringify({ id, at: Date.now() })); else localStorage.removeItem(OPEN); } catch {}
};
export function openDraft(): string | null {
  try {
    const v = JSON.parse(localStorage.getItem(OPEN) ?? "null");
    return v && /^[0-9a-f-]{36}$/i.test(v.id) && Date.now() - v.at < OPEN_FOR ? v.id : null;
  } catch {
    return null;
  }
}

type Saved = Pick<Article, "id" | "kind" | "title" | "body" | "player_id" | "updated_at" | "status">;

/** La pieza ya está guardada en el servidor: las copias del móvil que coinciden con ella sobran. */
export function forgetSavedCopies(a: Saved) {
  const nueva = draftKeyFor(null);
  for (const key of [nueva, asideKeyFor(nueva)]) {
    const fresh = readLocal(key);
    if (fresh && fresh.snap.kind === a.kind && fresh.snap.body.trim() === a.body.trim() && (fresh.snap.title.trim() === a.title || fresh.snap.playerId === a.player_id)) dropLocal(key);
  }
  // Las del borrador las mira el propio editor (puede haber preguntas sin mandar, que solo están en el móvil)
  if (a.status !== "published") return;
  const own = draftKeyFor(a.id);
  for (const key of [own, asideKeyFor(own)]) {
    const c = readLocal(key);
    if (c && c.at <= Date.parse(a.updated_at)) dropLocal(key);
  }
}

/** En la página de la pieza (al publicar se llega aquí): limpia las copias del editor que ya no hacen falta. */
export function ForgetLocalDraft({ a }: { a: Saved }) {
  useEffect(() => {
    if (a.status === "published" && openDraft() === a.id) setOpenDraft(null);
    forgetSavedCopies(a);
  }, [a]);
  return null;
}
