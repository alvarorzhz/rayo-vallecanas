import "server-only";
import { teamKey } from "@/lib/liga/league-plan";
import { fetchSheet } from "@/lib/liga/league-sync";
import { createClient } from "@/lib/supabase/server";
import { emptyApp, type DraftApp, type ReportDraft } from "@/lib/partidos/reports";

type DB = Awaited<ReturnType<typeof createClient>>;
export type LeagueDraft = { draft?: ReportDraft; ok?: string; error?: string };

const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e));

/**
 * Lo que dice la web de la liga del partido: quién jugó, goles con autor (si los apunta), encajados y tarjetas.
 * Lo usan «Rellenar con la liga» del acta completa y, desde 4.66.0, el acta express. No guarda nada.
 */
export async function fetchLeagueDraft(supabase: DB, matchId: string): Promise<LeagueDraft> {
  const [{ data: m }, { data: cfg }] = await Promise.all([
    supabase.from("matches").select("id, ext_id, is_home, goals_for, league_competition").eq("id", matchId).maybeSingle(),
    supabase.from("league_sync").select("competition").eq("id", 1).maybeSingle(),
  ]);
  const ext = typeof m?.ext_id === "string" && m.ext_id.startsWith("futormes:") ? m.ext_id.slice(9) : null;
  if (!m || !ext) return { error: "Este partido no viene de la liga" };
  // El partido puede ser de una competición anterior a la configurada ahora
  const competition = (m.league_competition as string | null) ?? cfg?.competition;
  if (!competition) return { error: "Primero configura la liga en Partidos → Liga" };
  try {
    const rows = await fetchSheet(competition, ext, m.is_home);
    if (!rows.length) return { error: "La liga todavía no ha publicado quién jugó este partido" };
    const { data: players } = await supabase.from("players").select("id, ext_id").in("ext_id", rows.map((r) => `futormes:${r.extId}`));
    const idOf = new Map((players ?? []).map((p) => [String(p.ext_id).slice(9), p.id as string]));
    // En un partido de otra competición la liga puede dar otro número al jugador: se le busca por el nombre
    if (rows.some((r) => !idOf.has(r.extId))) {
      const words = (n: string) => teamKey(n).split(" ").sort().join(" ");
      const { data: all } = await supabase.from("players").select("id, first_name, last_name");
      const byName = new Map((all ?? []).map((p) => [words(`${p.first_name} ${p.last_name}`), p.id as string]));
      for (const r of rows) {
        const id = !idOf.has(r.extId) && byName.get(words(r.name));
        if (id) idOf.set(r.extId, id);
      }
    }
    const apps: Record<string, DraftApp> = {};
    const goals: { scorer: string; assist: string }[] = [];
    const unknown: string[] = [];
    for (const r of rows) {
      const id = idOf.get(r.extId);
      if (!id) { unknown.push(r.name); continue; }
      apps[id] = { ...emptyApp(), goalkeeper: r.conceded != null, conceded: r.conceded ?? 0, yellows: r.yellows, red: r.red };
      for (let i = 0; i < r.goals; i++) goals.push({ scorer: id, assist: "" });
    }
    // Sin resultado todavía (acta express antes de que la liga lo publique) van todos los goles con autor que dé
    const total = m.goals_for ?? goals.length;
    while (goals.length < total) goals.push({ scorer: "", assist: "" });
    const withScorer = rows.reduce((n, r) => n + r.goals, 0);
    return {
      draft: { apps, goals: goals.slice(0, total) },
      ok: `Traídos ${Object.keys(apps).length} jugadores de la liga${withScorer ? `, ${withScorer} goles con autor` : " (la liga no apunta los goleadores de este partido)"}${unknown.length ? `. No están en la plantilla: ${unknown.join(", ")}` : ""}. Revisa y guarda.`,
    };
  } catch (e) {
    return { error: `No se pudo leer la web de la liga: ${errMsg(e)}` };
  }
}
