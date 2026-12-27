import { Suspense } from "react";
import { cookies } from "next/headers";
import { carnavalDe, repartirDisfraces } from "@/lib/fiestas/carnaval";
import { disfrazDe, type Disfraz } from "@/components/squad/disfraces";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Camera, ClipboardList, Cross, FolderLock, Mail, Pencil, Phone, Plane, ShieldAlert, Shirt, Unlink, UserCheck, Wallet } from "lucide-react";
import { requirePerm } from "@/lib/sistema/session";
import { createClient } from "@/lib/supabase/server";
import { seasonOf } from "@/lib/comun/season";
import { euros, fecha, PAYMENT_METHOD_LABEL } from "@/lib/comun/format";
import { fetchFees, fetchHonours, fetchRayoNegro } from "@/lib/plantilla/squad-queries";
import {
  ARMBAND_LABEL, FEE_STATUS_LABEL, FEE_STATUS_TONE, FOOT_LABEL, LINE_LABEL, STATUS_LABEL, STATUS_TONE,
  ageOf, feeOf, feeStatus, fullName, lineOf, ratio, seasonFromSlug, seasonSlug, shirtName, sumStats,
  type Membership, type Player, type PlayerDocument, type PlayerPrivate,
} from "@/lib/plantilla/squad";
import { OutcomeDot } from "@/components/matches/match-bits";
import { shortDay, type MatchRow } from "@/lib/partidos/matches";
import type { Appearance } from "@/lib/partidos/reports";
import { REPLY_LABEL, REPLY_TONE, callupRecord, type Callup } from "@/lib/convocatorias/callups";
import { Avatar } from "@/components/avatar";
import { AvatarUpload } from "@/components/avatar-upload";
import { Jersey } from "@/components/squad/jersey";
import { Armband, BootMedal, FutCard, PositionChip, RibbonMedal } from "@/components/squad/player-card";
import { ribbonText } from "@/lib/plantilla/ribbons";
import { bootText } from "@/lib/plantilla/golden-boot";
import { FounderBadge } from "@/components/founder-badge";
import { CreateAccessForm, DeletePlayerForm, LinkUserForm, MyContactForm, RetireForm } from "@/components/squad/squad-forms";
import { PlayerDocs } from "@/components/squad/player-docs";
import { FeeBar } from "@/components/squad/fee-bar";
import { FeeOverrideForm, FeePaymentForm } from "@/components/squad/fee-forms";
import { CountUp } from "@/components/squad/count-up";
import { ShareImageButton } from "@/components/matches/share-image";
import { SigningReplay } from "@/components/squad/signing-reveal";
import { Achievements } from "@/components/squad/achievements";
import { achievements } from "@/lib/plantilla/achievements";
import { streaks } from "@/lib/plantilla/streaks";
import { SecretCard } from "@/components/squad/secret-card";
import { Streaks } from "@/components/squad/streaks";
import { fetchDiscipline } from "@/lib/partidos/discipline-queries";
import { CardCycle } from "@/components/squad/card-cycle";
import { OpenFoldsWhenWide } from "@/components/wide";
import { PlayerVoiceBox } from "@/components/news/voice-box";
import { FoldCard } from "@/components/squad/fold-card";
import { fetchSuspensions } from "@/lib/partidos/suspension-queries";
import { partidos } from "@/lib/partidos/suspensions";
import { RemoveSuspensionForm, SuspensionForm } from "@/components/squad/suspension-forms";
import { CategoryIcon, KitShirt } from "@/components/material/icons";
import { CONDITION_LABEL, CONDITION_TONE, type MaterialCategory, type MaterialLot } from "@/lib/material/material";
import { addSuspension, createAccess, deletePlayer, deletePlayerDoc, linkUser, rejoinPlayer, removePlayerPhoto, removeSuspension, retirePlayer, savePlayerDoc, unlinkUser, updateMyContact, uploadPlayerPhoto } from "../actions";
import { registerFeePayment, saveFeeOverride } from "../cuotas/actions";
import { madridDay } from "@/lib/comun/dates";
import { logDbError } from "@/lib/comun/db-result";
import { BoardMessage } from "@/components/board-message";

export const metadata = { title: "Ficha del jugador" };

type Own = { birth_date: string | null; phone: string | null; email: string | null; emergency_name: string | null; emergency_phone: string | null };

export default async function PlayerPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ temporada?: string; ok?: string; acceso?: string }> }) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const supabase = await createClient();
  // La ficha y su historial se piden a la vez que se comprueban los permisos (la base de datos también los comprueba)
  const [s, { data: player }, { data: history }] = await Promise.all([
    requirePerm("squad", "read"),
    supabase.from("players").select("*").eq("id", id).maybeSingle<Player>(),
    supabase.from("squad_members_full").select("*").eq("player_id", id).order("season", { ascending: false }).returns<Membership[]>(),
  ]);
  const isManager = s.can("squad", "update");
  const canPrivate = s.can("squad_private", "read");
  const canFees = s.can("finances", "read");
  if (!player) notFound();
  const isMe = player.user_id === s.user.id;
  const showDocs = canPrivate || isMe;

  const wanted = seasonFromSlug(sp.temporada) ?? seasonOf();
  const seasons = history ?? [];
  const member = seasons.find((m) => m.season === wanted) ?? seasons[0] ?? null;
  const season = member?.season ?? wanted;
  const line = member ? lineOf(member.position) : null;
  const back = `/plantilla?temporada=${seasonSlug(season)}`;
  const total = sumStats(seasons);
  const today = madridDay();
  // Usuario vinculado y usuarios libres para vincular (solo gestores con acceso a Usuarios)
  const canUsers = s.can("users", "read") && isManager;

  const showMaterial = s.can("material") || isMe;
  type HeldItem = { name: string; category: MaterialCategory };
  type HeldLot = Pick<MaterialLot, "id" | "item_id" | "qty" | "condition" | "size" | "number" | "lent_on"> & { item: HeldItem | HeldItem[] | null };
  // 4.21.1 · Todo lo demás se pide a la vez (antes iba de una en una: ~9 viajes seguidos a la base de datos)
  type GoalRow = { match_id: string; scorer_id: string | null; assist_id: string | null };
  const [{ data: priv }, docsRes, ownRes, fees, appsRes, goalsRes, callupRes, careerRes, disc, usersRes, materialRes, suspMap, founderRes, honours, black] = await Promise.all([
    canPrivate ? supabase.from("player_private").select("*").eq("player_id", id).maybeSingle<PlayerPrivate>() : Promise.resolve({ data: null }),
    showDocs
      ? supabase.from("player_documents").select("*").eq("player_id", id).order("created_at", { ascending: false }).returns<PlayerDocument[]>()
      : Promise.resolve({ data: [] as PlayerDocument[] }),
    isMe ? supabase.rpc("squad_my_private") : Promise.resolve({ data: null }),
    canFees && member ? fetchFees(supabase, season, id) : Promise.resolve(null),
    // Partidos de la temporada según las actas
    supabase.from("match_appearances").select("*, match:matches!inner(*, rival:rivals!inner(*))")
      .eq("player_id", id).eq("match.season", season).eq("match.status", "played").returns<(Appearance & { match: MatchRow })[]>(),
    // Sus goles y asistencias de la temporada (abajo se quedan solo los de partidos en los que jugó)
    supabase.from("match_goals").select("match_id, scorer_id, assist_id, match:matches!inner(season, status)")
      .eq("match.season", season).eq("match.status", "played").or(`scorer_id.eq.${id},assist_id.eq.${id}`).returns<GoalRow[]>(),
    // Historial de convocatorias de la temporada (partidos ya jugados o suspendidos)
    supabase.from("match_callups").select("id, match_id, reply, reply_note, match:matches!inner(*, rival:rivals!inner(*))")
      .eq("player_id", id).eq("match.season", season).in("match.status", ["played", "cancelled"]).not("match.callup_published_at", "is", null)
      .returns<(Pick<Callup, "id" | "match_id" | "reply" | "reply_note"> & { match: MatchRow })[]>(),
    // Logros: goles por partido en toda su trayectoria (para el doblete y el hat-trick)
    supabase.from("match_goals").select("match_id, match:matches!inner(competition)").eq("scorer_id", id).neq("match.competition", "friendly").limit(2000),
    // Ciclo de amarillas de la liga actual (solo en la temporada en curso)
    member && season === seasonOf() && s.can("matches") ? fetchDiscipline(supabase, [id]) : Promise.resolve(null),
    canUsers
      ? Promise.all([
          player.user_id ? supabase.from("profiles").select("id, full_name, email, avatar_url, active").eq("id", player.user_id).maybeSingle() : Promise.resolve({ data: null }),
          supabase.from("profiles").select("id, full_name, email").eq("active", true).order("full_name"),
          supabase.from("players").select("user_id").not("user_id", "is", null),
        ])
      : Promise.resolve(null),
    // 4.29.0 · El material del club que tiene (lo ven los gestores con permiso de Material y el propio jugador)
    showMaterial
      ? supabase.from("material_lots").select("id, item_id, qty, condition, size, number, lent_on, item:material_items(name, category)")
        .eq("holder_player_id", id).returns<HeldLot[]>()
      : Promise.resolve({ data: [] as HeldLot[] }),
    // 4.38.1 · Sanciones del comité apuntadas a mano
    fetchSuspensions(supabase, [id]),
    // 4.61.0 · ¿Es el impulsor del club? (su insignia, debajo del nombre)
    player.user_id ? supabase.rpc("club_founder") : Promise.resolve({ data: null }),
    // 5.3.0 · Cinta de los 10, 50 y 100 partidos (hasta que otros tres compañeros llegan después) y 5.13.0 · Bota de oro
    fetchHonours(supabase, seasonOf()),
    // 5.14.0 · Quién tiene el Rayo Negro, con su nombre para el recuadro
    fetchRayoNegro(supabase).then(async (set) => {
      if (!set.size) return { mine: false, owners: [] as string[] };
      const res = await supabase.from("players").select("*").in("id", [...set]).returns<Player[]>();
      logDbError(res, "nombres del Rayo Negro");
      return { mine: set.has(id), owners: (res.data ?? []).map(shirtName) };
    }),
  ]);
  const ribbon = honours.ribbons.get(id) ?? null;
  // La Bota de oro es de la temporada en curso: no sale al mirar una temporada pasada
  const boot = season === seasonOf() && honours.boot?.holders.includes(id) ? honours.boot : null;
  // 5.44.0 · Carnaval: el mismo disfraz que lleva en Plantilla (el reparto mira a todos los de la temporada)
  const carnaval = member && season === seasonOf() ? carnavalDe(new Date(), (await cookies()).get("rv-fiesta")?.value) : null;
  let disfraz: Disfraz | undefined;
  if (carnaval) {
    const res = await supabase.from("squad_members").select("player_id, position, status").eq("season", season).returns<Pick<Membership, "player_id" | "position" | "status">[]>();
    logDbError(res, "disfraces de Carnaval");
    disfraz = disfrazDe(repartirDisfraces(res.data ?? [], carnaval).get(id));
  }
  const isFounder = !!player.user_id && founderRes.data === player.user_id;
  const held = (materialRes.data ?? []).map((l) => ({ ...l, item: Array.isArray(l.item) ? l.item[0] ?? null : l.item }))
    .sort((a, b) => (a.item?.name ?? "").localeCompare(b.item?.name ?? "", "es"));

  const docs = docsRes.data;
  const deletable = (docs ?? []).filter((d) => s.can("squad_private", "delete") || (isMe && d.uploaded_by === s.user.id)).map((d) => d.id);
  const own = isMe ? (ownRes.data as Own | null) : null;
  const contact: Own | null = priv ?? own;
  const age = ageOf(contact?.birth_date);

  const log = (appsRes.data ?? []).sort((a, b) => b.match.match_date.localeCompare(a.match.match_date));
  const officialPJ = log.filter((a) => a.match.competition !== "friendly").length;
  const friendlyPJ = log.length - officialPJ;
  const playedIds = new Set(log.map((a) => a.match_id));
  const myGoals = (goalsRes.data ?? []).filter((g) => playedIds.has(g.match_id));
  const gOf = (mid: string) => myGoals.filter((g) => g.match_id === mid && g.scorer_id === id).length;
  const aOf = (mid: string) => myGoals.filter((g) => g.match_id === mid && g.assist_id === id).length;
  const callupLog = (callupRes.data ?? []).sort((a, b) => b.match.match_date.localeCompare(a.match.match_date))
    .map((c) => ({ ...c, played: c.match.status === "played" && c.match.report_saved_at ? playedIds.has(c.match_id) : null }));
  // 4.59.4 · Los amistosos se ven en las listas, pero no cuentan en el balance, las rachas ni los logros
  const cRec = callupRecord(callupLog.filter((c) => c.match.status === "played" && c.match.competition !== "friendly"));
  const perMatch = new Map<string, number>();
  for (const g of careerRes.data ?? []) perMatch.set(g.match_id, (perMatch.get(g.match_id) ?? 0) + 1);
  const ach = achievements({ seasons, goalsPerMatch: [...perMatch.values()], line });
  // 4.20.0 · Rachas de la temporada (partidos y convocatorias, del más reciente al más antiguo)
  const streakList = streaks(
    log.filter((a) => a.match.competition !== "friendly").map((a) => ({ goals: gOf(a.match_id), yellows: a.yellows, red: a.red, goalkeeper: a.goalkeeper, conceded: a.conceded ?? 0, gf: a.match.goals_for, ga: a.match.goals_against })),
    callupLog.filter((c) => c.match.status === "played" && c.match.competition !== "friendly").map((c) => c.reply),
    line === "GK",
  );
  const cycle = disc?.byPlayer.get(id) ?? null;
  // 4.38.1 · Sanciones: las ven todos; solo gestores y superadmin las apuntan
  const susp = suspMap.get(id) ?? { active: null, all: [] };
  const hasNotes = !!(canPrivate && priv && (priv.sport_notes || priv.internal_notes));
  const canSuspend = s.profile.role === "admin" || s.profile.role === "superadmin";
  const feeDue = fees ? feeOf(fees.plan, fees.overrides.get(id)) : null;
  const feePaid = fees?.paid.get(id) ?? 0;

  let linked: { id: string; full_name: string; email: string | null; avatar_url: string | null; active: boolean } | null = null;
  let free: { id: string; full_name: string; email: string | null }[] = [];
  if (usersRes) {
    const [{ data: lk }, { data: all }, { data: taken }] = usersRes;
    linked = lk;
    const used = new Set((taken ?? []).map((t) => t.user_id));
    free = (all ?? []).filter((u) => !used.has(u.id));
  }

  return (
    <>
      <Link href={back} className="mb-3 inline-flex items-center gap-1 text-sm font-semibold text-negro/65 hover:text-rojo">← Plantilla</Link>
      {sp.ok && (
        <BoardMessage className="mb-4">{sp.ok === "1" ? "¡Jugador fichado!" : "Cambios guardados."}</BoardMessage>
      )}

      <OpenFoldsWhenWide />
      <div className="ancho:grid ancho:grid-cols-[19rem_minmax(0,1fr)] ancho:items-start ancho:gap-6 xl:grid-cols-[21rem_minmax(0,1fr)]">
      {/* Cabecera de la ficha. 5.38.0 · Con dos columnas se queda a la izquierda, a la vista, y lo demás va a la derecha */}
      <section className="relative mb-6 overflow-hidden rounded-3xl bg-negro text-white shadow-2xl ancho:sticky ancho:top-[calc(var(--arriba)+1.5rem)] ancho:mb-0">
        <div aria-hidden className={`absolute inset-0 ${line === "GK" ? "bg-[linear-gradient(150deg,#3a2f0b_0%,#080808_60%)]" : "bg-[linear-gradient(150deg,#3b0609_0%,#080808_60%)]"}`} />
        <div aria-hidden className="anim-sweep absolute inset-0 bg-[linear-gradient(115deg,transparent_0_60%,var(--color-rojo)_60%_73%,var(--color-dorado)_73%_75%,transparent_75%)] opacity-80 max-sm:[mask-image:linear-gradient(to_bottom,black_17rem,rgb(0_0_0/0.2)_21rem)] ancho:[mask-image:linear-gradient(to_bottom,black_14rem,rgb(0_0_0/0.2)_18rem)]" />
        {member?.number != null && (
          <span aria-hidden className="anim-number-in sport pointer-events-none absolute -bottom-10 right-2 select-none text-[13rem] font-black leading-none text-white/[0.07] sm:right-8 sm:text-[17rem]">
            {member.number}
          </span>
        )}
        <div className="relative flex flex-col items-center gap-6 p-6 sm:flex-row sm:items-center sm:p-8 ancho:flex-col ancho:gap-3 ancho:p-4">
          <div className={`anim-deal group w-52 shrink-0 drop-shadow-[0_18px_24px_rgba(0,0,0,0.6)] sm:w-60 ancho:w-52 ${disfraz ? "mt-5" : ""}`} style={{ animationDelay: "120ms" }}>
            {member ? (
              <FutCard entry={{ ...member, player }} size="lg" suspended={susp.active?.left} ribbon={ribbon?.step} boot={!!boot} black={black.mine} disfraz={disfraz} />
            ) : player.photo_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={player.photo_url} alt="" className="aspect-square w-full rounded-3xl object-cover ring-4 ring-dorado" />
            ) : (
              <div className="flex aspect-square w-full items-center justify-center rounded-3xl bg-white/5 ring-4 ring-dorado/60"><Jersey number={null} size={120} /></div>
            )}
          </div>
          <div className="min-w-0 flex-1 text-center sm:text-left ancho:w-full ancho:text-center">
            <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start ancho:justify-center">
              {member && <PositionChip code={member.position} long />}
              {member && (
                <span className={`badge ${STATUS_TONE[member.status]}`}>
                  {member.status === "injured" && <Cross size={11} className="mr-1" strokeWidth={3} />}
                  {member.status === "away" && <Plane size={11} className="mr-1" />}
                  {STATUS_LABEL[member.status]}
                </span>
              )}
              {member?.armband && <span className="badge bg-rojo text-white">{ARMBAND_LABEL[member.armband]}</span>}
            </div>
            <h1 className="anim-rise sport mt-2 text-5xl leading-[0.85] font-black sm:text-6xl ancho:text-4xl">
              {member?.number != null && <span className="mr-2 text-dorado">{member.number}</span>}
              {shirtName(player)}
            </h1>
            <p className="mt-2 text-white/70">{fullName(player)}</p>
            {isFounder && <FounderBadge full className="mt-3" />}
            {boot && (
              <div className="anim-rise mx-auto mt-3 flex max-w-md items-center gap-3 rounded-2xl bg-white/10 px-3 py-2 text-left ring-1 ring-dorado sm:max-ancho:mx-0">
                <BootMedal lg />
                <div className="min-w-0">
                  <p className="sport text-lg font-black leading-tight text-dorado">Bota de oro</p>
                  <p className="text-xs text-white/75">{bootText(boot)}</p>
                </div>
              </div>
            )}
            {ribbon && (
              <div className="anim-rise mx-auto mt-3 flex max-w-md items-center gap-3 rounded-2xl bg-white/10 px-3 py-2 text-left ring-1 ring-dorado/50 sm:max-ancho:mx-0">
                <RibbonMedal step={ribbon.step} lg />
                <div className="min-w-0">
                  <p className="sport text-lg font-black leading-tight text-dorado">{ribbonText(ribbon).title}</p>
                  <p className="text-xs text-white/75">{ribbonText(ribbon).detail}</p>
                </div>
              </div>
            )}
            {/* Perfil del jugador */}
            <dl className="mt-5 grid max-w-xl grid-cols-2 gap-x-4 gap-y-3 text-left sm:grid-cols-3 ancho:mt-3 ancho:grid-cols-2 ancho:gap-y-2">
              {[
                ["Línea", line ? LINE_LABEL[line] : "–"],
                ["Pierna", player.foot ? FOOT_LABEL[player.foot] : "–"],
                ["Altura", player.height_cm ? `${(player.height_cm / 100).toFixed(2).replace(".", ",")} m` : "–"],
                ["Edad", age != null ? `${age} años` : "–"],
                ["En el club", player.joined_club_on ? `desde ${player.joined_club_on.slice(0, 4)}` : "–"],
                ["Temporadas", seasons.length || "–"],
              ].map(([k, v], i) => (
                <div key={k} className="anim-rise border-l-2 border-dorado/70 pl-2" style={{ animationDelay: `${250 + i * 60}ms` }}>
                  <dt className="text-[11px] font-bold uppercase tracking-wider text-white/50">{k}</dt>
                  <dd className="sport truncate text-lg font-black leading-tight">{v}</dd>
                </div>
              ))}
            </dl>
          </div>
          {(isManager || (member && member.status !== "left")) && (
            <div className="flex flex-wrap justify-center gap-2 sm:flex-col sm:self-start ancho:flex-row ancho:self-center">
              {isManager && <Link href={`/plantilla/${id}/editar?temporada=${seasonSlug(season)}`} className="btn-primary"><Pencil size={16} /> Editar</Link>}
              {/* 5.19.0 · Cada uno descarga el suyo: su foto la publica él, no los demás */}
              {isMe && member && member.status !== "left" && season === seasonOf() && (
                <ShareImageButton url="/api/cromo" name={`cromo-${shirtName(player).toLowerCase().replace(/\s+/g, "-")}`} title="Tu cromo" label="Descargar mi cromo" className="btn-ghost bg-white" />
              )}
              {/* Presentación del fichaje, para volver a verla o enseñarla */}
              {member && member.status !== "left" && <SigningReplay entry={{ ...member, player }} me={s.user.id} />}
            </div>
          )}
        </div>
      </section>

      <div className="min-w-0">
      {susp.active && (
        <div role="note" className="mb-6 flex items-start gap-3 rounded-2xl rojo-fijo bg-rojo p-4 text-white shadow-lg">
          <span aria-hidden className="text-2xl leading-none">⛔</span>
          <div className="min-w-0">
            <p className="sport text-xl font-black leading-tight">
              {isMe ? "Estás sancionado" : "Sancionado"} · {susp.active.left === 1 ? "le queda 1 partido" : `le quedan ${susp.active.left} partidos`}
            </p>
            <p className="mt-0.5 text-sm text-white/85">
              {partidos(susp.active.matches)} del comité{susp.active.reason ? `: ${susp.active.reason}` : ""} · apuntada el {fecha(susp.active.created_at.slice(0, 10))}.
              {" "}Se descuenta sola con cada partido de liga o copa que se juegue.
            </p>
          </div>
        </div>
      )}

      {/* Estadísticas de la temporada */}
      {member && (
        <section className="mb-6">
          <h2 className="sport mb-3 text-2xl font-black">Temporada {member.season}</h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
            {(line === "GK"
              ? [["Partidos", member.apps, null], ["Porterías a cero", member.clean_sheets, null], ["Encajados", member.conceded, `${ratio(member.conceded, member.apps)} por partido`], ["MVP", member.mvps, "mejor del partido"]]
              : [["Partidos", member.apps, null], ["Goles", member.goals, `${ratio(member.goals, member.apps)} por partido`], ["Asistencias", member.assists, null], ["MVP", member.mvps, "mejor del partido"]]
            ).map(([k, v, hint], i) => (
              <div key={String(k)} style={{ animationDelay: `${i * 90}ms` }} className={`anim-score relative col-span-1 overflow-hidden rounded-2xl p-4 shadow-sm sm:col-span-1 lg:col-span-2 ${i === 1 ? "bg-gradient-to-br from-rojo to-rojo-oscuro text-white" : i === 0 ? "bg-gradient-to-br from-negro-2 to-negro text-white" : "bg-white ring-1 ring-black/5"}`}>
                <span aria-hidden className={`absolute -right-3 top-0 h-full w-6 -skew-x-[20deg] ${i === 1 ? "bg-white/25" : i === 0 ? "bg-rojo" : "bg-dorado"}`} />
                <div className={`relative text-[11px] font-bold uppercase tracking-wider ${i < 2 ? "text-white/70" : "text-negro/65"}`}>{k}</div>
                <div className="sport relative mt-1 text-4xl leading-none font-black sm:text-5xl"><CountUp value={Number(v)} /></div>
                {hint && <div className={`relative mt-1 text-xs ${i < 2 ? "text-white/70" : "text-negro/65"}`}>{hint}</div>}
              </div>
            ))}
          </div>
          <div className="mt-3 flex flex-wrap gap-2 text-sm">
            <span className="flex items-center gap-1.5 rounded-full bg-white px-3 py-1 font-semibold ring-1 ring-black/5"><span className="anim-card-show inline-block h-3.5 w-2.5 rounded-sm bg-amber-400" /> {member.yellows} {member.yellows === 1 ? "amarilla" : "amarillas"}</span>
            <span className="flex items-center gap-1.5 rounded-full bg-white px-3 py-1 font-semibold ring-1 ring-black/5"><span className="anim-card-show inline-block h-3.5 w-2.5 rounded-sm rojo-fijo bg-rojo" style={{ animationDelay: "150ms" }} /> {member.reds} {member.reds === 1 ? "roja" : "rojas"}</span>
            {line !== "GK" && member.apps > 0 && <span className="rounded-full bg-white px-3 py-1 font-semibold ring-1 ring-black/5">{member.goals + member.assists} entre goles y asistencias</span>}
          </div>
          {cycle && <CardCycle d={cycle} isMe={isMe} />}
        </section>
      )}

      <Achievements badges={ach.badges} next={ach.next} isMe={isMe} />
      <SecretCard mine={black.mine} isMe={isMe} owners={black.owners} />
      <Streaks items={streakList} season={season} playerId={id} />

      <div className="grid gap-6 lg:max-ancho:grid-cols-[minmax(0,1fr)_22rem] min-[96rem]:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="space-y-6">
          {(log.length > 0 || callupLog.length > 0) && (
            <FoldCard openWide title={<><ClipboardList size={18} className="shrink-0 text-rojo" /> Partidos y convocatorias {season}</>}
              meta={<span className="text-xs font-bold uppercase tracking-wider text-negro/60">{officialPJ} PJ{friendlyPJ > 0 && ` + ${friendlyPJ} amist.`}</span>}>
              <div className="space-y-5">
              {log.length > 0 && (
              <div>
              <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-negro/65">Sus partidos · {log.length}</h3>
              <ol className="space-y-1.5">
                {log.map((a) => {
                  const g = gOf(a.match_id), as = aOf(a.match_id), m = a.match;
                  return (
                    <li key={a.id}>
                      <Link href={`/partidos/${m.id}`} prefetch={false} className="flex items-center gap-2 rounded-xl bg-gris px-2 py-1.5 text-sm transition hover:ring-1 hover:ring-rojo/40">
                        <OutcomeDot m={m} size="sm" />
                        <span className="w-20 shrink-0 text-xs text-negro/65">{shortDay(m.match_date)}</span>
                        <span className="min-w-0 flex-1 truncate font-semibold">{m.is_home ? "vs" : "en"} {m.rival.name}{m.competition === "friendly" && <span className="font-normal text-negro/65"> · amistoso</span>}</span>
                        <span className="flex shrink-0 items-center gap-1 text-xs font-bold">
                          {g > 0 && <span title={`${g} goles`}>⚽{g > 1 ? `×${g}` : ""}</span>}
                          {as > 0 && <span title={`${as} asistencias`} className="rounded bg-sky-100 px-1 text-sky-800">A{as > 1 ? `×${as}` : ""}</span>}
                          {a.goalkeeper && <span title="Goles encajados">🧤{a.conceded}</span>}
                          {a.yellows > 0 && <span>{"🟨".repeat(a.yellows)}</span>}
                          {a.red && <span>🟥</span>}
                          {m.mvp_player_id === id && <span className="rounded bg-dorado px-1 text-negro">MVP</span>}
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ol>
              </div>
              )}
              {callupLog.length > 0 && (
              <div className={log.length > 0 ? "halfway pt-5" : ""}>
              <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-negro/65">Sus convocatorias · {callupLog.length}</h3>
              <p className="mb-3 text-sm text-negro/65">
                Convocado <b className="text-negro">{callupLog.length} {callupLog.length === 1 ? "vez" : "veces"}</b>
                {cRec.called > 0 && <> · dijo «Voy» en <b className="text-negro">{cRec.yes}</b> de {cRec.called} partidos oficiales jugados</>}
                {cRec.withReport > 0 && <> · jugó <b className="text-negro">{cRec.played}</b> de {cRec.withReport} con acta</>}
                {cRec.pending > 0 && <> · sin contestar {cRec.pending}</>}
              </p>
              <ol className="space-y-1.5">
                {callupLog.map((c) => {
                  const m = c.match;
                  return (
                    <li key={c.id}>
                      <Link href={`/partidos/${m.id}#convocatoria`} prefetch={false} className="flex items-center gap-2 rounded-xl bg-gris px-2 py-1.5 text-sm transition hover:ring-1 hover:ring-rojo/40">
                        <OutcomeDot m={m} size="sm" />
                        <span className="w-20 shrink-0 text-xs text-negro/65">{shortDay(m.match_date)}</span>
                        <span className="min-w-0 flex-1 truncate font-semibold">{m.is_home ? "vs" : "en"} {m.rival.name}{m.competition === "friendly" && <span className="font-normal text-negro/65"> · amistoso</span>}{m.status === "cancelled" && <span className="font-normal text-negro/65"> · suspendido</span>}</span>
                        <span className="flex shrink-0 items-center gap-1">
                          <span className={`badge ${REPLY_TONE[c.reply]}`}>{REPLY_LABEL[c.reply]}</span>
                          {c.played !== null && <span className={`badge ${c.played ? "bg-green-100 text-green-800" : "bg-black/10 text-negro/70"}`}>{c.played ? "Jugó" : "No jugó"}</span>}
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ol>
              </div>
              )}
              </div>
            </FoldCard>
          )}

          {/* 5.45.0 · Sus frases y sus entrevistas en La Voz */}
          {s.can("news") && !s.off("news") && <Suspense fallback={null}><PlayerVoiceBox player={player} numbers={seasons.map((x) => x.number)} /></Suspense>}

          {/* Trayectoria y estadísticas por temporada */}
          <FoldCard openWide title="Trayectoria en el Rayo" meta={seasons.length > 0 && <span className="text-xs font-bold uppercase tracking-wider text-negro/60">{seasons.length} {seasons.length === 1 ? "temporada" : "temporadas"}</span>}>
            {player.joined_club_on && <p className="mb-3 text-sm text-negro/60">En el club desde el <b>{fecha(player.joined_club_on)}</b>.</p>}
            {seasons.length ? (
              <div className="-mx-4 overflow-x-auto sm:-mx-5">
                <table className="table min-w-[34rem]">
                  <thead>
                    <tr>
                      <th className="pl-4 sm:pl-5">Temporada</th><th className="text-center">#</th><th>Pos.</th>
                      {(line === "GK" ? ["PJ", "P0", "GC", "MVP", "TA", "TR"] : ["PJ", "GOL", "ASI", "MVP", "TA", "TR"]).map((h) => <th key={h} className="text-center">{h}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {seasons.map((m) => (
                      <tr key={m.id} className={m.season === season ? "bg-gris" : ""}>
                        <td className="pl-4 sm:pl-5">
                          <Link href={`/plantilla/${id}?temporada=${seasonSlug(m.season)}`} className="sport text-base font-black hover:text-rojo">{m.season}</Link>
                          {m.status !== "active" && <span className={`badge ml-2 ${STATUS_TONE[m.status]}`}>{STATUS_LABEL[m.status]}</span>}
                          {m.armband && <Armband kind={m.armband} className="ml-1 h-5 min-w-5 text-[11px]" />}
                          {m.status === "left" && m.left_on && <span className="block text-xs text-negro/65">Baja el {fecha(m.left_on)}</span>}
                        </td>
                        <td className="text-center"><span className="sport font-black">{m.number ?? "–"}</span></td>
                        <td><PositionChip code={m.position} /></td>
                        {(line === "GK" ? [m.apps, m.clean_sheets, m.conceded, m.mvps, m.yellows, m.reds] : [m.apps, m.goals, m.assists, m.mvps, m.yellows, m.reds]).map((v, i) => (
                          <td key={i} className="text-center font-semibold tabular-nums">{v}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                  {seasons.length > 1 && (
                    <tfoot>
                      <tr className="bg-negro text-white">
                        <td className="sport rounded-bl-xl py-2 pl-4 font-black sm:pl-5" colSpan={3}>Total en el club</td>
                        {(line === "GK" ? [total.apps, total.clean_sheets, total.conceded, total.mvps, total.yellows, total.reds] : [total.apps, total.goals, total.assists, total.mvps, total.yellows, total.reds]).map((v, i) => (
                          <td key={i} className="sport py-2 text-center text-base font-black tabular-nums">{v}</td>
                        ))}
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
            ) : (
              <p className="text-sm text-negro/65">Aún no está en ninguna plantilla.</p>
            )}
            <p className="mt-3 text-xs text-negro/65">PJ partidos · {line === "GK" ? "P0 porterías a cero · GC goles encajados" : "GOL goles · ASI asistencias"} · MVP mejor del partido · TA/TR tarjetas. Con los partidos (fase 4) se calcularán solas.</p>
            {isManager && !seasons.some((m) => m.season === seasonOf()) && (
              <Link href={`/plantilla/${id}/editar?temporada=${seasonSlug(seasonOf())}`} className="btn-ghost mt-4">Añadir a la temporada {seasonOf()}</Link>
            )}
          </FoldCard>

          {/* Datos personales, juntos (4.38.1): contacto, documentos y observaciones. Gestores con permiso y el propio jugador */}
          {((contact && (canPrivate || isMe)) || showDocs || hasNotes) && (
            <FoldCard openWide title={<><FolderLock size={20} className="shrink-0 text-rojo" /> {isMe && !canPrivate ? "Mis datos" : "Datos personales"}</>}
              meta={(docs?.length ?? 0) > 0 && <span className="text-xs font-bold uppercase tracking-wider text-negro/60">{docs!.length} {docs!.length === 1 ? "doc." : "docs."}</span>}>
              <p className="mb-4 text-xs text-negro/65">Privados: solo los ven los gestores con permiso de datos personales{isMe ? " y tú" : " y el propio jugador"}.</p>
              <div className="space-y-5">
              {contact && (canPrivate || isMe) && (
                <div>
                  <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-negro/65">Contacto</h3>
                  {isMe && !canPrivate ? (
                    <MyContactForm action={updateMyContact} data={contact} />
                  ) : (
                    <div className="grid gap-3 text-sm sm:grid-cols-2">
                      <Field label="Teléfono" value={contact.phone} actions={contact.phone && <PhoneLinks phone={contact.phone} />} />
                      <Field label="Email" value={contact.email} actions={contact.email && <a href={`mailto:${contact.email}`} className="btn-ghost px-2.5 py-1.5" aria-label="Enviar email"><Mail size={15} /></a>} />
                      <Field label="Fecha de nacimiento" value={contact.birth_date ? `${fecha(contact.birth_date)}${age != null ? ` (${age} años)` : ""}` : null} />
                      <Field label="Emergencia" icon={<ShieldAlert size={14} className="text-rojo" />}
                        value={contact.emergency_name || contact.emergency_phone ? [contact.emergency_name, contact.emergency_phone].filter(Boolean).join(" · ") : null}
                        actions={contact.emergency_phone && <a href={`tel:${contact.emergency_phone}`} className="btn-ghost px-2.5 py-1.5" aria-label="Llamar"><Phone size={15} /></a>} />
                    </div>
                  )}
                </div>
              )}
              {showDocs && (
                <div className="halfway pt-5">
                  <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-negro/65">{isMe && !canPrivate ? "Mis documentos" : "Documentos"}</h3>
                  <PlayerDocs playerId={id} docs={docs ?? []} canUpload={s.can("squad_private", "create") || isMe} deletable={deletable}
                    save={savePlayerDoc.bind(null, id)} remove={deletePlayerDoc} />
                </div>
              )}
              {hasNotes && (
                <div className="halfway pt-5">
                  <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-negro/65">Observaciones · solo gestores</h3>
                  {priv!.sport_notes && <><h4 className="text-[11px] font-bold uppercase tracking-wide text-negro/60">Deportivas</h4><p className="mb-3 whitespace-pre-line text-sm">{priv!.sport_notes}</p></>}
                  {priv!.internal_notes && <><h4 className="text-[11px] font-bold uppercase tracking-wide text-negro/60">Internas</h4><p className="whitespace-pre-line text-sm">{priv!.internal_notes}</p></>}
                </div>
              )}
              </div>
            </FoldCard>
          )}
        </div>

        <div className="space-y-6">
          {showMaterial && (held.length > 0 || s.can("material")) && (
            <FoldCard openWide title={<><Shirt size={20} className="shrink-0 text-rojo" /> {isMe ? "Mi material" : "Su material"}</>}
              meta={<span className="text-xs font-bold uppercase tracking-wider text-negro/60">{held.reduce((n, l) => n + l.qty, 0)}</span>}>
              {held.length ? (
                <ul className="space-y-1.5">
                  {held.map((l) => {
                    const row = (
                      <>
                        {l.number !== null ? (
                          <KitShirt number={l.number} size={l.size} condition={l.condition} className="h-10 w-10 shrink-0" />
                        ) : (
                          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white ring-1 ring-black/5">
                            {l.item ? <CategoryIcon category={l.item.category} size={20} /> : null}
                          </span>
                        )}
                        <span className="min-w-0 flex-1">
                          <b className="block truncate">{l.qty > 1 ? `${l.qty} × ` : ""}{l.item?.name ?? "Material"}</b>
                          <span className="text-xs text-negro/65">
                            {[l.number !== null ? `Dorsal ${l.number}` : null, l.size ? `Talla ${l.size}` : null, l.lent_on ? `desde el ${fecha(l.lent_on)}` : null].filter(Boolean).join(" · ")}
                          </span>
                        </span>
                        {l.condition !== "new" && <span className={`badge ${CONDITION_TONE[l.condition]}`}>{CONDITION_LABEL[l.condition]}</span>}
                      </>
                    );
                    return (
                      <li key={l.id}>
                        {s.can("material")
                          ? <Link href={`/admin/material/${l.item_id}?pieza=${l.id}#pieza`} className="flex items-center gap-3 rounded-xl bg-gris px-2.5 py-1.5 text-sm hover:ring-1 hover:ring-rojo">{row}</Link>
                          : <div className="flex items-center gap-3 rounded-xl bg-gris px-2.5 py-1.5 text-sm">{row}</div>}
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="text-sm text-negro/65">No tiene nada del club ahora mismo.</p>
              )}
              <p className="mt-3 text-xs text-negro/65">
                {isMe ? "Es material del club: cuídalo y devuélvelo cuando te lo pidan. Si algo se rompe, díselo a un gestor." : "Se apunta en Gestión → Material."}
              </p>
            </FoldCard>
          )}
          {fees && (
            <FoldCard openWide title={<><Wallet size={20} className="shrink-0 text-rojo" /> Cuota {season}</>} meta={<span className={`badge ${FEE_STATUS_TONE[feeStatus(feeDue, feePaid)]}`}>{FEE_STATUS_LABEL[feeStatus(feeDue, feePaid)]}</span>}>
              <FeeBar due={feeDue} paid={feePaid} stampId={`fee:${season}:${id}`} />
              {fees.overrides.get(id) && <p className="mt-2 text-xs text-negro/60">Cuota especial{fees.overrides.get(id)!.reason ? `: ${fees.overrides.get(id)!.reason}` : ""}.</p>}
              {!fees.plan && !fees.overrides.get(id) && <p className="mt-2 text-xs text-negro/60">Aún no hay cuota para {season}. <Link href={`/plantilla/cuotas?temporada=${seasonSlug(season)}`} className="font-semibold text-rojo">Ponerla</Link></p>}
              {fees.payments.length > 0 && (
                <ul className="mt-3 space-y-1 text-sm">
                  {fees.payments.map((p) => (
                    <li key={p.id}>
                      <Link href={`/finanzas/${p.id}`} className="flex justify-between gap-2 rounded-lg bg-gris px-2.5 py-1.5 hover:ring-1 hover:ring-rojo">
                        <span>{fecha(p.op_date)} · {PAYMENT_METHOD_LABEL[p.method] ?? p.method}</span>
                        <b className="tabular-nums text-green-700">+{euros(p.amount_cents)}</b>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
              {s.can("finances", "create") && feeStatus(feeDue, feePaid) !== "paid" && feeStatus(feeDue, feePaid) !== "exempt" && (
                <details className="mt-3">
                  <summary className="cursor-pointer text-sm font-bold text-rojo">Apuntar pago</summary>
                  <div className="mt-2"><FeePaymentForm action={registerFeePayment.bind(null, season, id)} suggested={feeDue != null ? Math.max(0, feeDue - feePaid) : null} today={today} /></div>
                </details>
              )}
              {s.can("finances", "update") && (
                <details className="mt-3">
                  <summary className="cursor-pointer text-sm font-bold text-negro/60">Cuota especial</summary>
                  <div className="mt-2"><FeeOverrideForm action={saveFeeOverride.bind(null, season, id)} current={fees.overrides.get(id) ?? null} general={fees.plan?.amount_cents ?? null} /></div>
                </details>
              )}
              <p className="mt-3 text-xs text-negro/65">Los pagos se apuntan como ingresos en Finanzas. El jugador no ve esta información.</p>
            </FoldCard>
          )}

          {/* Situación (4.38.1): sanciones, baja y eliminar ficha en un solo apartado */}
          {((isManager && member) || canSuspend || susp.all.length > 0 || s.can("squad", "delete")) && (
            <FoldCard title={<>Situación{member ? ` en ${member.season}` : ""}</>}
              meta={susp.active && <span className="badge rojo-fijo bg-rojo text-white">⛔ Sancionado</span>}>
              <div className="space-y-5">
                {(canSuspend || susp.all.length > 0) && (
                  <div>
                    <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-negro/65">Sanciones del comité</h3>
                    {susp.all.length > 0 ? (
                      <ul className="mb-3 space-y-1.5">
                        {susp.all.map((x) => (
                          <li key={x.id} className={`flex items-center gap-2 rounded-xl px-2.5 py-1.5 text-sm ${x.left > 0 ? "bg-rojo/5 ring-1 ring-rojo/30" : "bg-gris"}`}>
                            <span className="min-w-0 flex-1">
                              <b>{partidos(x.matches)}</b>{x.reason ? ` · ${x.reason}` : ""}
                              <span className="block text-xs text-negro/65">
                                Apuntada el {fecha(x.created_at.slice(0, 10))} · {x.left > 0 ? `le ${x.left === 1 ? "queda" : "quedan"} ${partidos(x.left)}` : "cumplida"}
                              </span>
                            </span>
                            {canSuspend && <RemoveSuspensionForm action={removeSuspension.bind(null, x.id, id)} />}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="mb-3 text-sm text-negro/60">Sin sanciones. La web de la liga no las publica: cuando salga una del comité, apúntala aquí.</p>
                    )}
                    {canSuspend && (
                      <details open={susp.all.length === 0 || undefined}>
                        <summary className="cursor-pointer text-sm font-bold text-rojo">Apuntar sanción</summary>
                        <div className="mt-2"><SuspensionForm action={addSuspension.bind(null, id)} /></div>
                        <p className="mt-2 text-xs text-negro/65">Se descuenta sola con cada partido de liga o copa jugado después de apuntarla. Sale en la convocatoria y no entra solo en «Todos los disponibles».</p>
                      </details>
                    )}
                  </div>
                )}
                {isManager && member && (
                  <div className={canSuspend || susp.all.length > 0 ? "halfway pt-5" : ""}>
                    <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-negro/65">Baja del equipo</h3>
                    <p className="mb-3 text-sm text-negro/60">
                      {member.status === "left"
                        ? <>Se fue del equipo{member.left_on ? <> el <b>{fecha(member.left_on)}</b></> : ""}. Sus estadísticas y su historia se conservan.</>
                        : "Si deja el equipo, dale de baja: deja libre su dorsal y su historia se conserva."}
                    </p>
                    <RetireForm retire={retirePlayer.bind(null, id, member.season)} rejoin={rejoinPlayer.bind(null, id, member.season)}
                      left={member.status === "left"} today={today} />
                  </div>
                )}
                {s.can("squad", "delete") && (
                  <div className="halfway pt-5">
                    <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-negro/65">Eliminar ficha</h3>
                    <p className="mb-3 text-sm text-negro/60">Solo para fichas creadas por error. Si se va del equipo, márcalo como <b>baja definitiva</b> y se conserva su historia.</p>
                    <DeletePlayerForm action={deletePlayer.bind(null, id)} />
                  </div>
                )}
              </div>
            </FoldCard>
          )}

          {/* Foto y acceso, juntos: la foto de la ficha (gestores o el propio jugador) y su usuario */}
          {(isMe || isManager || canUsers) && (
            <FoldCard id="acceso" open={canUsers && sp.acceso === "1"} title={canUsers ? "Foto y acceso" : isMe && !isManager ? "Tu foto" : "Foto de la ficha"}>
              <div className="space-y-5">
              {(isMe || isManager) && (
                <div>
                  {canUsers && <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-negro/65">Foto de la ficha</h3>}
                  {isManager ? (
                    <AvatarUpload name={fullName(player)} url={player.photo_url} upload={uploadPlayerPhoto.bind(null, id)} remove={removePlayerPhoto.bind(null, id)} />
                  ) : (
                    <>
                      <p className="mb-3 text-sm text-negro/60">La foto de tu ficha es la de tu perfil.</p>
                      <Link href="/perfil" className="btn-ghost"><Camera size={16} /> Cambiar mi foto</Link>
                    </>
                  )}
                </div>
              )}
              {canUsers && (
              <div className={`space-y-4 ${isMe || isManager ? "halfway pt-5" : ""}`}>
              <h3 className="text-xs font-bold uppercase tracking-wide text-negro/65">Acceso a la app</h3>
              {linked ? (
                <>
                  <Link href={`/admin/usuarios/${linked.id}`} className="flex items-center gap-3 rounded-xl bg-gris p-3 hover:ring-1 hover:ring-rojo">
                    <Avatar name={linked.full_name} url={linked.avatar_url} size={40} />
                    <span className="min-w-0">
                      <span className="flex items-center gap-1.5 font-semibold"><UserCheck size={15} className="text-green-700" /> {linked.full_name}</span>
                      <span className="block truncate text-xs text-negro/65">{linked.email}{linked.active ? "" : " · acceso deshabilitado"}</span>
                    </span>
                  </Link>
                  <form action={unlinkUser.bind(null, id)}>
                    <button className="flex items-center gap-1.5 text-xs font-semibold text-negro/65 hover:text-rojo"><Unlink size={13} /> Desvincular (no borra el usuario)</button>
                  </form>
                </>
              ) : (
                <>
                  <p className="text-sm text-negro/60">Esta ficha no tiene usuario. Con usuario, el jugador ve la plantilla y corrige sus propios datos.</p>
                  <LinkUserForm action={linkUser.bind(null, id)} users={free} />
                  {s.can("users", "create") && (
                    <div className="halfway pt-4"><CreateAccessForm action={createAccess.bind(null, id)} email={priv?.email ?? null} /></div>
                  )}
                </>
              )}
              </div>
              )}
              </div>
            </FoldCard>
          )}

        </div>
      </div>
      </div>
      </div>
    </>
  );
}

function Field({ label, value, icon, actions }: { label: string; value: string | null; icon?: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl bg-gris p-3">
      <div className="min-w-0">
        <div className="flex items-center gap-1 text-[11px] font-bold uppercase tracking-wide text-negro/65">{icon}{label}</div>
        <div className="mt-0.5 font-semibold">{value || <span className="font-normal text-negro/60">Sin indicar</span>}</div>
      </div>
      {actions && <div className="flex shrink-0 gap-1">{actions}</div>}
    </div>
  );
}

function PhoneLinks({ phone }: { phone: string }) {
  return <a href={`tel:${phone}`} className="btn-ghost px-2.5 py-1.5" aria-label="Llamar"><Phone size={15} /></a>;
}
