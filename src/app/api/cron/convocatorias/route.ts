import { NextResponse } from "next/server";
import { cronDenied } from "@/lib/sistema/cron";
import { cronRoute } from "@/lib/sistema/cron-log";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendPush } from "@/lib/push/push";
import { replyButtons, usersOfPlayers } from "@/lib/convocatorias/callup-push";
import { CLUB_NAME, hhmm, todayMadrid, type MatchRow } from "@/lib/partidos/matches";
import { sponsorReminders } from "@/lib/finanzas/sponsor-alerts";
import { birthdayPushes } from "@/lib/fiestas/birthday-push";
import { navidadPush } from "@/lib/fiestas/navidad-push";
import { logDbError } from "@/lib/comun/db-result";
import { callupReminderKind, reminderDays, weekdayOf } from "@/lib/convocatorias/callup-remind";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

/**
 * Recordatorio diario de las convocatorias (lo lanza Vercel Cron cada mañana).
 * · 4.67.0 · Dos días antes: a los convocados que no han contestado (si la convocatoria lleva publicada 12 h o más).
 * · Víspera: a los convocados que no han contestado.
 * · Día del partido: a los que van o dudan, con la hora de quedada; a los que no han contestado, lo mismo preguntando si van.
 * Cada partido recibe como mucho un recordatorio al día, así que repetir la llamada no molesta a nadie.
 * De paso, avisa a los gestores de los plazos de patrocinio sin cobrar y de los acuerdos que vencen,
 * y al equipo de los cumpleaños del día. 5.10.1 · El 24 de diciembre, la felicitación de Navidad.
 */
async function run(req: Request) {
  const denied = cronDenied(req);
  if (denied) return denied;
  const admin = createAdminClient();
  const today = todayMadrid();
  const { data: matches } = await admin.from("matches").select("*, rival:rivals!inner(*)")
    .not("callup_published_at", "is", null).eq("status", "scheduled").in("match_date", reminderDays(today)).returns<MatchRow[]>();

  let sent = 0;
  for (const m of matches ?? []) {
    const kind = callupReminderKind(m, today);
    if (!kind) continue;
    if (m.callup_reminded_at && todayMadrid(new Date(m.callup_reminded_at)) === today) continue;
    logDbError(await admin.from("matches").update({ callup_reminded_at: new Date().toISOString() }).eq("id", m.id), "recordatorio de convocatoria (marca)");

    const isToday = kind === "today";
    const { data: rows } = await admin.from("match_callups").select("player_id, reply").eq("match_id", m.id)
      .in("reply", isToday ? ["yes", "maybe", "pending"] : ["pending"]);
    const vs = m.is_home ? `${CLUB_NAME} vs ${m.rival.name}` : `${m.rival.name} vs ${CLUB_NAME}`;
    const at = `${m.kickoff ? ` a las ${hhmm(m.kickoff)}` : ""}`;
    const meet = m.meet_time || m.meet_place ? ` Quedamos${m.meet_time ? ` a las ${hhmm(m.meet_time)}` : ""}${m.meet_place ? ` en ${m.meet_place}` : ""}.` : "";
    const base = { url: `/partidos/${m.id}`, tag: `convocatoria-${m.id}` };
    const pending = await usersOfPlayers((rows ?? []).filter((r) => r.reply === "pending").map((r) => r.player_id as string));
    if (isToday) {
      // Los que van o dudan: hora y quedada. Los que no han contestado: lo mismo, pero preguntando y con los botones.
      const going = await usersOfPlayers((rows ?? []).filter((r) => r.reply !== "pending").map((r) => r.player_id as string));
      sent += await sendPush(going, { ...base, title: "⚽ ¡Hoy jugamos!", body: `${vs}${at}${m.venue ? ` · ${m.venue}` : ""}.${meet}` });
      sent += await sendPush(pending, { ...base, title: "⚽ Hoy jugamos: ¿vas?", body: `${vs}${at}${m.venue ? ` · ${m.venue}` : ""}.${meet} Aún no has contestado a la convocatoria.` },
        await replyButtons(m.id, m.match_date));
    } else if (kind === "two_days") {
      const day = weekdayOf(m.match_date);
      sent += await sendPush(pending, { ...base, title: `📋 El ${day} hay partido: ¿vas?`, body: `${vs}${at}. Aún no has contestado a la convocatoria.` },
        await replyButtons(m.id, m.match_date));
    } else {
      sent += await sendPush(pending, { ...base, title: "⏰ Mañana hay partido: ¿vas?", body: `${vs}${at}. Aún no has contestado a la convocatoria.` },
        await replyButtons(m.id, m.match_date));
    }
  }
  sent += await navidadPush();
  // 5.40.0 · Los mensajes de la web se borran a los 3 meses
  logDbError(await admin.rpc("purge_web_messages"), "mensajes de la web (borrar los de hace 3 meses)");
  const sponsors = await sponsorReminders(today);
  const birthdays = await birthdayPushes(today);
  return NextResponse.json({ ok: true, matches: matches?.length ?? 0, sent, sponsors, birthdays });
}

/** 4.39.0 · Cada vez que corre queda apuntada en el panel de salud. */
export const GET = cronRoute("convocatorias", run);
