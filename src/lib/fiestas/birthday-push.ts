import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendPush } from "@/lib/push/push";
import { seasonOf } from "@/lib/finanzas/finance";
import { shirtName, type Player } from "@/lib/plantilla/squad";
import { birthdays } from "@/lib/plantilla/birthdays";
import { eveMessage } from "@/lib/fiestas/birthday-texts";

/** Cumpleaños de la plantilla de esta temporada (sin bajas): hoy y los próximos días. */
export async function squadBirthdays(today: string, days = 1) {
  const admin = createAdminClient();
  const season = seasonOf();
  const [{ data: priv }, { data: members }] = await Promise.all([
    admin.from("player_private").select("player_id, birth_date").not("birth_date", "is", null),
    admin.from("squad_members").select("player_id, status, player:players!inner(*)").eq("season", season).neq("status", "left")
      .returns<{ player_id: string; status: string; player: Player }[]>(),
  ]);
  const inSquad = new Map((members ?? []).map((m) => [m.player_id, m.player]));
  const rows = (priv ?? []).filter((p) => inSquad.has(p.player_id as string)).map((p) => {
    const d = String(p.birth_date);
    return { player_id: p.player_id as string, month: Number(d.slice(5, 7)), day: Number(d.slice(8, 10)) };
  });
  const b = birthdays(rows, today, days);
  return { today: b.today, upcoming: b.upcoming, player: (id: string) => inSquad.get(id)! };
}

/**
 * Avisos de cumpleaños (los lanza el cron de cada mañana): al equipo, para que le felicite,
 * y al propio jugador. 4.35.0 · Y la víspera, al resto del equipo («¿Quién lleva la tarta?»).
 * Cada aviso sale una sola vez al año (se mira el registro de avisos).
 */
export async function birthdayPushes(today: string) {
  const admin = createAdminClient();
  const year = today.slice(0, 4);
  const b = await squadBirthdays(today, 1);
  const tomorrow = b.upcoming.filter((r) => r.inDays === 1);
  if (!b.today.length && !tomorrow.length) return 0;
  const { data: people } = await admin.from("profiles").select("id").eq("active", true);
  const everyone = (people ?? []).map((p) => p.id as string);
  const sentAlready = async (tag: string) => {
    const { count } = await admin.from("push_log").select("id", { count: "exact", head: true }).eq("tag", tag);
    return !!count;
  };
  let sent = 0;
  for (const r of b.today) {
    const tag = `cumple-${r.player_id}-${year}`;
    if (await sentAlready(tag)) continue;
    const p = b.player(r.player_id);
    const name = shirtName(p);
    sent += await sendPush(everyone.filter((id) => id !== p.user_id), { title: `🎂 Hoy cumple ${name}`, body: "¡Felicítale desde Inicio! Un toque, una dedicatoria y le llega. ⚡", url: "/", tag });
    if (p.user_id) sent += await sendPush([p.user_id], { title: `🎂 ¡Feliz cumpleaños, ${name}!`, body: "Todo el Rayo te desea un gran día. Entra, que tienes una tarta que soplar. ⚡", url: "/", tag: `cumple-yo-${r.player_id}-${year}` });
  }
  if (tomorrow.length) {
    // ¿Hay partido el día del cumple?
    const { data: games } = await admin.from("matches").select("match_date").eq("status", "scheduled").in("match_date", [...new Set(tomorrow.map((r) => r.date))]);
    const playDays = new Set((games ?? []).map((g) => g.match_date as string));
    for (const r of tomorrow) {
      const tag = `cumple-vispera-${r.player_id}-${r.date.slice(0, 4)}`;
      if (await sentAlready(tag)) continue;
      const p = b.player(r.player_id);
      const msg = eveMessage(shirtName(p), playDays.has(r.date), `${r.player_id}-${r.date}`);
      sent += await sendPush(everyone.filter((id) => id !== p.user_id), { ...msg, url: "/", tag });
    }
  }
  return sent;
}
