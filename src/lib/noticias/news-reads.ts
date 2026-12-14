/**
 * 4.68.0 · Quién ha leído cada artículo de La Voz (solo superadministrador).
 * Una lectura = una persona que lo ha abierto en la app, la abra las veces que la abra.
 */

export type NewsRead = { user_id: string; first_read_at: string };
export type Member = { id: string; full_name: string; active: boolean };

export type ReadersSummary = {
  /** Lectores con acceso a la app ahora mismo */
  read: { id: string; name: string; at: string }[];
  /** Con acceso y sin leerlo */
  unread: { id: string; name: string }[];
  /** Con acceso a la app (el «de Y») */
  total: number;
  /** Lo leyeron pero ya no tienen acceso (dados de baja o deshabilitados) */
  former: number;
};

/** Reparte el equipo en «lo ha leído» (el primero arriba) y «aún no». */
export function readersSummary(reads: NewsRead[], members: Member[]): ReadersSummary {
  const active = members.filter((m) => m.active);
  const byId = new Map(active.map((m) => [m.id, m]));
  const seen = new Map<string, string>();
  for (const r of reads) {
    const prev = seen.get(r.user_id);
    if (!prev || r.first_read_at < prev) seen.set(r.user_id, r.first_read_at);
  }
  const read = [...seen].filter(([id]) => byId.has(id))
    .map(([id, at]) => ({ id, name: byId.get(id)!.full_name, at }))
    .sort((a, b) => a.at.localeCompare(b.at) || a.name.localeCompare(b.name, "es"));
  const unread = active.filter((m) => !seen.has(m.id))
    .map((m) => ({ id: m.id, name: m.full_name }))
    .sort((a, b) => a.name.localeCompare(b.name, "es"));
  return { read, unread, total: active.length, former: [...seen.keys()].filter((id) => !byId.has(id)).length };
}

/** Lectores por artículo: { idArtículo: personas distintas }. */
export function readsByArticle(rows: { article_id: string; user_id: string }[], activeIds?: Set<string>): Map<string, number> {
  const sets = new Map<string, Set<string>>();
  for (const r of rows) {
    if (activeIds && !activeIds.has(r.user_id)) continue;
    let s = sets.get(r.article_id);
    if (!s) sets.set(r.article_id, (s = new Set()));
    s.add(r.user_id);
  }
  return new Map([...sets].map(([k, s]) => [k, s.size]));
}

/** «Leído por 14 de 18», «Nadie lo ha leído aún», «Lo ha leído todo el equipo». */
export function readersLabel(n: number, total: number): string {
  if (n <= 0) return "Nadie lo ha leído aún";
  if (total > 0 && n >= total) return `Lo ha leído todo el equipo (${n})`;
  return `Leído por ${n} de ${total}`;
}
