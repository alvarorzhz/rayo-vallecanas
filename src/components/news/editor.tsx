"use client";
import { useActionState, useEffect, useMemo, useRef, useState, useSyncExternalStore, useTransition } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { Bold, ChevronLeft, ChevronRight, Eye, Heading2, ImagePlus, MessageCircleQuestion, MessageSquareText, Pencil, Quote, Sparkles, Trash2, Undo2, Zap } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { shrinkImage } from "@/lib/comun/shrink-image";
import { FormMessage } from "@/components/form-message";
import { ArticleBody } from "@/components/news/article-body";
import { AiSheet, PublishSheet, SetupSheet, Sheet, type AiJob } from "@/components/news/editor-sheets";
import { InterviewBox } from "@/components/news/editor-interview";
import { Folio, PaperField, type FolioApi } from "@/components/news/folio";
import { dropLocal, forgetSavedCopies, openDraft, readLocal, setOpenDraft, writeCopy } from "@/components/news/local-copies";
import { leadSize } from "@/lib/noticias/news-front";
import { DEFAULT_BYLINE, KINDS, interviewToBody, parseAiReply, plainText, readingMinutes, type Article, type NewsKind } from "@/lib/noticias/news";
import { fromBlocks, publishChecks, toBlocks, type EditorBlock } from "@/lib/noticias/news-blocks";
import type { AssistInput, AssistResult } from "@/lib/noticias/news-assist";
import type { Interview, MatchOption, PlayerOption, SponsorCard } from "@/lib/noticias/news-queries";
import type { AiDraft, NewsState, SavedDraft } from "@/app/(app)/la-voz/actions";
import { UNTITLED, asideKeyFor, copyDate, copyToOffer, describeCopy, draftKeyFor, hasContent, hasUnsentQuestions, sameSnap, type Snap } from "@/lib/noticias/news-draft";
import { askConfirm } from "@/components/confirm-dialog";
import { madridFormat } from "@/lib/comun/dates";

/**
 * 5.23.0 · El editor de La Voz, a pantalla completa y sobre el papel: se escribe donde se va a leer (folio.tsx), los
 * botones van pegados al teclado y el tipo de pieza, la IA y publicar salen en hojas (editor-sheets.tsx).
 *
 * Dónde está lo escrito en cada momento:
 *  · En el móvil, siempre, medio segundo después de escribir (lib/noticias/news-draft.ts).
 *  · En la app, si es un borrador: a los pocos segundos la primera vez, luego una vez por minuto como mucho (cada
 *    guardado deja un apunte en la auditoría) y siempre al salir o al cambiar de aplicación.
 *  · Una pieza ya publicada no se toca hasta «Guardar cambios».
 */
const AUTOSAVE_FIRST = 4_000;
const AUTOSAVE_EVERY = 60_000;
const RETRY = 30_000;
/** Al salir se espera a guardar como mucho esto; si no llega, queda en el móvil. */
const LEAVE_WAIT = 6_000;

/**
 * Lo más que se espera a la IA desde el móvil. El servidor se rinde a los 50 s y contesta con el motivo; esto es solo
 * por si el móvil se duerme o pierde la conexión y la respuesta no llega nunca (los botones se quedaban apagados).
 */
const AI_WAIT_MS = 70_000;
const AI_LOST = "La IA no ha contestado a tiempo (o el móvil ha perdido la conexión). Vuelve a probar o escribe tú el texto.";
const AI_BROKEN = "No se ha podido hablar con la app: puede que se haya cortado la conexión o que haya una versión nueva. Recarga la página y vuelve a probar (lo escrito no se pierde).";
/** Espera a la IA con tope de tiempo y sin reventar la página si se cae la conexión. */
async function waitAi<T extends { error?: string }>(call: () => Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([call(), new Promise<T>((ok) => { timer = setTimeout(() => ok({ error: AI_LOST } as T), AI_WAIT_MS); })]);
  } catch (e) {
    // Antes salía «no ha contestado a tiempo» también aquí, al instante, y despistaba: no era culpa de la IA
    console.error("[la-voz] IA", e);
    return { error: AI_BROKEN } as T;
  } finally {
    clearTimeout(timer);
  }
}

type AiInput = { kind: string; matchId?: string | null; playerId?: string | null; sponsorId?: string | null; notes?: string | null; articleId?: string | null };
type Msg = { error?: string; ok?: string } | undefined;

type Props = {
  action: (s: NewsState, f: FormData) => Promise<NewsState>;
  autosave: (i: { id: string | null; base: string | null; snap: Snap; featured: boolean; done?: boolean; force?: boolean; fresh?: string; tried?: { title: string; body: string } | null }) => Promise<SavedDraft>;
  assist: (i: AssistInput) => Promise<AssistResult>;
  promptFor: (i: AiInput) => Promise<{ prompt?: string; error?: string }>;
  /** «Redactar borrador» con la IA gratuita (solo si hay clave de Gemini en Vercel). */
  draftWithAi: (i: AiInput) => Promise<AiDraft>;
  suggestQuestions: (i: { playerId?: string | null; notes?: string | null }) => Promise<{ questions?: string[]; error?: string }>;
  aiReady: boolean;
  interview?: Interview | null;
  /** Aviso tras mandar la entrevista (o por qué no se pudo). */
  interviewFlash?: { error?: string; ok?: string };
  flash?: string;
  unpublish?: () => Promise<NewsState>;
  remove?: () => Promise<NewsState>;
  article: Article | null;
  init?: { kind?: NewsKind | null; matchId?: string | null; playerId?: string | null };
  matches: MatchOption[];
  players: PlayerOption[];
  sponsors: SponsorCard[];
};

async function upload(file: File): Promise<string> {
  const f = await shrinkImage(file);
  if (!["image/jpeg", "image/png", "image/webp"].includes(f.type)) throw new Error("La foto tiene que ser JPG, PNG o WebP");
  if (f.size > 3 * 1024 * 1024) throw new Error("La foto pesa más de 3 MB");
  const ext = f.type === "image/png" ? "png" : f.type === "image/webp" ? "webp" : "jpg";
  const path = `${new Date().toISOString().slice(0, 7)}/${crypto.randomUUID()}.${ext}`;
  const sb = await createClient();
  const { error } = await sb.storage.from("news-photos").upload(path, f, { contentType: f.type });
  if (error) throw new Error("No se pudo subir la foto");
  return sb.storage.from("news-photos").getPublicUrl(path).data.publicUrl;
}

const NOTES_HINT: Record<NewsKind, string> = {
  cronica: "Ej.: Llovía muchísimo. Empezamos perdiendo y Chino lo remontó con dos golazos. Gran partido de Gato bajo palos…",
  previa: "Ej.: Partido grande, nos jugamos el tercer puesto. Vuelve Gato a la portería…",
  entrevista: "Preguntas que quieres hacerle o sus respuestas, si ya las tienes…",
  comunicado: "Qué quiere comunicar el club…",
  promocion: "Ej.: 2x1 en cañas los domingos después del partido presentando el carné del club…",
};
const NO_COVER: Record<NewsKind, string> = {
  cronica: "Sin foto de portada: saldrá el marcador con los escudos",
  previa: "Sin foto de portada: saldrán los escudos de los dos equipos",
  entrevista: "Sin foto de portada: saldrá la del jugador o el escudo",
  comunicado: "",
  promocion: "Sin foto de portada: saldrá el logo o el escudo",
};
const SUBJECT = { match: "el partido", player: "al jugador", sponsor: "el patrocinador" } as const;
const clock = madridFormat({ hour: "2-digit", minute: "2-digit" });
const noop = () => () => {};

/** El hueco de la pantalla lo ocupa el editor, que va aparte (en <body>) para tapar cabecera y barra. */
export function NewsEditor(props: Props) {
  const ready = useSyncExternalStore(noop, () => true, () => false);
  return ready ? createPortal(<Desk {...props} />, document.body) : <p className="text-sm text-negro/60">Abriendo el editor…</p>;
}

function Desk({ action, autosave, assist, promptFor, draftWithAi, suggestQuestions, aiReady, interview, interviewFlash, flash, unpublish, remove, article: a, init, matches, players, sponsors }: Props) {
  const router = useRouter();
  const [state, formAction, sending] = useActionState(action, undefined);
  const [kind, setKind] = useState<NewsKind>(a?.kind ?? init?.kind ?? "cronica");
  const [matchId, setMatchId] = useState(a?.match_id ?? init?.matchId ?? "");
  const [playerId, setPlayerId] = useState(a?.player_id ?? init?.playerId ?? "");
  const [sponsorId, setSponsorId] = useState(a?.sponsor_id ?? "");
  const [kicker, setKicker] = useState(a?.kicker ?? "");
  const [title, setTitle] = useState(a && a.title !== UNTITLED ? a.title : "");
  const [summary, setSummary] = useState(a?.summary ?? "");
  const [blocks, setBlocks] = useState<EditorBlock[]>(() => toBlocks(a?.body ?? ""));
  const [byline, setByline] = useState(a?.byline ?? DEFAULT_BYLINE[a?.kind ?? init?.kind ?? "cronica"]);
  const [notes, setNotes] = useState(a?.ai_notes ?? "");
  const [cover, setCover] = useState(a?.cover_url ?? "");
  const [caption, setCaption] = useState(a?.cover_caption ?? "");
  const [featured, setFeatured] = useState(a?.featured ?? false);
  const [notify, setNotify] = useState(true);
  const [questions, setQuestions] = useState<string[]>(interview?.questions.map((x) => x.q) ?? []);
  const body = useMemo(() => fromBlocks(blocks), [blocks]);
  const setBody = (text: string) => setBlocks(toBlocks(text));

  const [view, setView] = useState<"write" | "preview">("write");
  const [sheet, setSheet] = useState<"setup" | "ai" | "publish" | "interview" | null>(interviewFlash ? "interview" : null);
  const [msg, setMsg] = useState<Msg>(flash ? { ok: flash } : undefined);
  const [uploading, setUploading] = useState<"cover" | "body" | null>(null);
  const [aiBusy, setAiBusy] = useState<string | null>(null);
  const [aiMsg, setAiMsg] = useState<Msg>();
  const [titles, setTitles] = useState<string[] | null>(null);
  const [undo, setUndo] = useState<{ label: string; before: Patch; after: Patch } | null>(null);
  const [undoBar, setUndoBar] = useState(false);
  const [prompt, setPrompt] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [ivMsg, setIvMsg] = useState<Msg>(interviewFlash);
  const [preparing, setPreparing] = useState(false);
  const [pending, start] = useTransition();
  const frame = useRef<HTMLDivElement>(null);
  const folio = useRef<FolioApi>(null);
  const coverInput = useRef<HTMLInputElement>(null);
  const bodyInput = useRef<HTMLInputElement>(null);
  useKeyboardFrame(frame);

  const published = a?.status === "published";
  const meta = KINDS.find((k) => k.key === kind)!;
  // Con preguntas ya mandadas, la pieza se queda como entrevista de ese jugador: si no, sus respuestas se quedarían colgadas
  const locked = !!interview && a?.kind === "entrevista";
  const player = players.find((p) => p.id === playerId) ?? null;

  // ---------------------------------------------------------------- Guardar: en el móvil y en la app
  const snap: Snap = { kind, matchId, playerId, sponsorId, kicker, title, summary, body, byline, notes, cover, caption, questions };
  const live = { snap, featured };
  const now = useRef(live);
  /** Lo último que se sabe que está en la app (o cómo estaba al abrir). */
  const saved = useRef(live);
  const id = useRef<string | null>(a?.id ?? null);
  const base = useRef<string | null>(a?.updated_at ?? null);
  const fresh = useRef<string | null>(null);
  const tried = useRef<{ title: string; body: string } | null>(null);
  const flying = useRef<Promise<void> | null>(null);
  const lastSave = useRef(0);
  const autosaved = useRef(false);
  /** Se está publicando, borrando o saliendo: ya no se guarda nada más por su cuenta. */
  const closed = useRef(false);
  const [save, setSave] = useState<{ s: "idle" | "saving" | "saved" | "failed"; at?: number; why?: string }>({ s: "idle" });
  const [conflict, setConflict] = useState<SavedDraft["conflict"] | null>(null);
  const stuck = useRef(false);
  const [recover, setRecover] = useState<{ snap: Snap; at: number; undo?: boolean } | null>(null);
  const [synced, setSynced] = useState(live);
  const dirty = !sameWork(live, synced);

  useEffect(() => { now.current = { snap, featured }; });

  const keyNow = () => draftKeyFor(id.current);
  /** Deja en el móvil lo que haya en pantalla, si aún no está en la app. */
  const flush = () => {
    if (closed.current) return;
    const s = now.current.snap;
    if (sameSnap(s, saved.current.snap)) dropLocal(keyNow());
    else writeCopy(keyNow(), s);
  };

  const push = async (opts: { done?: boolean; force?: boolean } = {}): Promise<void> => {
    if (published) return;
    while (flying.current) await flying.current;
    if (stuck.current && !opts.force) return;
    const sent = now.current;
    const same = sameWork(sent, saved.current);
    if (same && !opts.force && !(opts.done && autosaved.current)) return;
    // Una hoja en blanco no crea un borrador; las preguntas se quedan en el móvil hasta que se mandan
    if (!id.current && !hasContent({ ...sent.snap, questions: [] })) return;
    const job = (async () => {
      setSave((x) => ({ ...x, s: "saving" }));
      lastSave.current = Date.now();
      try {
        if (!id.current) fresh.current ??= crypto.randomUUID();
        const r = await autosave({ id: id.current, base: base.current, snap: { ...sent.snap, questions: [] }, featured: sent.featured, done: opts.done, force: opts.force, fresh: fresh.current ?? undefined, tried: tried.current });
        if (r.conflict) {
          stuck.current = true;
          setConflict(r.conflict);
          setSave({ s: "failed", why: "Sin guardar en la app" });
          return;
        }
        if (r.error || !r.id || !r.updatedAt) { setSave({ s: "failed", why: r.error }); return; }
        const first = !id.current;
        if (first) { dropLocal(draftKeyFor(null)); if (!closed.current) setOpenDraft(r.id); }
        id.current = r.id;
        base.current = r.updatedAt;
        tried.current = null;
        autosaved.current = true;
        stuck.current = false;
        saved.current = { ...sent, snap: { ...sent.snap, questions: saved.current.snap.questions } };
        setSynced(saved.current);
        setConflict(null);
        setSave({ s: "saved", at: Date.now() });
        // Ya está en la app: la copia del móvil sobra, salvo que se haya seguido escribiendo o haya preguntas sin mandar
        if (sameSnap(now.current.snap, saved.current.snap)) dropLocal(keyNow());
        else flush();
      } catch (e) {
        // Sin cobertura o respuesta perdida: puede que sí se guardara, y el siguiente intento tiene que reconocerlo
        console.error("[la-voz] guardar", e);
        tried.current = { title: sent.snap.title, body: sent.snap.body };
        setSave({ s: "failed" });
      }
    })();
    flying.current = job;
    await job;
    flying.current = null;
  };
  const pushRef = useRef(push);
  const flushRef = useRef(flush);
  useEffect(() => { pushRef.current = push; flushRef.current = flush; });

  const work = JSON.stringify(live);
  useEffect(() => {
    if (closed.current) return;
    const t = setTimeout(() => flushRef.current(), 600);
    if (published || sameWork(now.current, saved.current)) return () => clearTimeout(t);
    const wait = Math.max(AUTOSAVE_FIRST, lastSave.current + AUTOSAVE_EVERY - Date.now());
    const u = setTimeout(() => { if (!closed.current) void pushRef.current(); }, wait);
    return () => { clearTimeout(t); clearTimeout(u); };
  }, [work, published]);
  useEffect(() => {
    if (save.s !== "failed" || conflict) return;
    const again = () => { if (!closed.current) void pushRef.current(); };
    const t = setTimeout(again, RETRY);
    window.addEventListener("online", again);
    return () => { clearTimeout(t); window.removeEventListener("online", again); };
  }, [save, conflict]);
  useEffect(() => {
    // Al cambiar de aplicación o cerrar, se guarda ya en los dos sitios (sin esperar)
    const hide = () => { flushRef.current(); if (!closed.current) void pushRef.current(); };
    const onVisible = () => { if (document.visibilityState === "hidden") hide(); };
    window.addEventListener("pagehide", hide);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.removeEventListener("pagehide", hide);
      document.removeEventListener("visibilitychange", onVisible);
      // Se ha salido con el gesto de volver: como con la flecha
      if (closed.current) return;
      flushRef.current();
      setOpenDraft(null);
      void pushRef.current({ done: true });
    };
  }, []);

  // ---------------------------------------------------------------- Al abrir: copias que se quedaron en el móvil
  const opened = useRef(false);
  useEffect(() => {
    if (opened.current) return;
    opened.current = true;
    const left = !a && !init?.kind ? openDraft() : null;
    if (left) {
      // El iPhone cerró la app a medias: se sigue con ese borrador en vez de con una hoja en blanco
      setOpenDraft(null);
      closed.current = true;
      router.replace(`/la-voz/${left}/editar`);
      return;
    }
    const savedAt = a ? Date.parse(a.updated_at) : null;
    if (a) forgetSavedCopies(a);
    const key = draftKeyFor(a?.id);
    const aside = asideKeyFor(key);
    const mine = saved.current.snap;
    // Lo que se dejó escrito la vez anterior pasa a ser la copia que se ofrece (así no lo pisa lo que se escriba ahora)
    const own = readLocal(key);
    const offer = own && copyToOffer(own, mine, savedAt);
    dropLocal(key);
    if (own && offer) {
      if (!mine.questions.length && sameSnap({ ...offer, questions: [] }, { ...mine, questions: [] })) {
        // Solo faltan las preguntas sin mandar, que nunca salieron del móvil: vuelven solas
         
        setQuestions(offer.questions);
        writeCopy(key, offer);
        return;
      }
      writeCopy(aside, offer, own.at);
    }
    const kept = readLocal(aside);
    const keep = kept && copyToOffer(kept, mine, savedAt);
    if (kept && keep) setRecover({ snap: keep, at: kept.at });
    else {
      dropLocal(aside);
      if (!a && !init?.kind) setSheet("setup");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const showSnap = (r: Snap) => {
    setKind(r.kind); setMatchId(r.matchId); setPlayerId(r.playerId); setSponsorId(r.sponsorId); setKicker(r.kicker); setTitle(r.title);
    setSummary(r.summary); setBody(r.body); setByline(r.byline); setNotes(r.notes); setCover(r.cover); setCaption(r.caption); setQuestions(r.questions);
  };
  const restore = () => {
    if (!recover) return;
    const aside = asideKeyFor(keyNow());
    // Lo que hay ahora en pantalla no se pierde: pasa a ser la copia aparte y se puede volver a ello
    const mine = snap;
    showSnap(recover.snap);
    writeCopy(keyNow(), recover.snap);
    dropLocal(asideKeyFor(draftKeyFor(a?.id)));
    if (hasContent(mine)) {
      writeCopy(aside, mine);
      setRecover({ snap: mine, at: Date.now(), undo: true });
    } else {
      dropLocal(aside);
      setRecover(null);
    }
  };
  const discard = async () => {
    if (!recover) return;
    if (!recover.undo && !(await askConfirm(`Se va a borrar del móvil la copia de ${describeCopy(recover.snap, players.find((p) => p.id === recover.snap.playerId)?.name)}. ¿Seguimos?`))) return;
    dropLocal(asideKeyFor(keyNow()));
    // La hoja nueva ya puede ser un borrador con su propio hueco: el aviso venía del de «nueva»
    if (!a) dropLocal(asideKeyFor(draftKeyFor(null)));
    setRecover(null);
  };

  const keepMine = () => { void push({ force: true }); };
  const loadOther = () => {
    // Lo de esta pantalla queda en el móvil y se ofrece al volver a abrir
    writeCopy(keyNow(), snap);
    closed.current = true;
    location.assign(id.current ? `/la-voz/${id.current}${conflict === "published" ? "" : "/editar"}` : "/la-voz");
  };

  // ---------------------------------------------------------------- Salir, publicar, retirar y eliminar
  const leave = async () => {
    if (preparing || sending) return;
    if (published && dirty && !(await askConfirm("Has cambiado cosas y no las has guardado en la noticia. Se quedan en este móvil por si quieres seguir luego. ¿Salimos?", { ok: "Salir", danger: false }))) return;
    if (conflict && !(await askConfirm("Lo que has escrito no está guardado en la app: se queda solo en este móvil. ¿Salimos?", { ok: "Salir", danger: false }))) return;
    setPreparing(true);
    flush();
    await Promise.race([push({ done: true }), new Promise((ok) => setTimeout(ok, LEAVE_WAIT))]);
    flush();
    closed.current = true;
    setOpenDraft(null);
    router.push(published ? `/la-voz/${a!.id}` : "/la-voz");
  };

  const submit = async (intent: "publish" | "interview") => {
    if (preparing || sending) return;
    setPreparing(true);
    flush();
    // Si se estaba guardando, se espera: así no se crea dos veces ni se cruza con lo que se publica
    while (flying.current) await flying.current;
    const s = now.current.snap;
    const f = new FormData();
    const put = (k: string, v: string | null) => { if (v) f.set(k, v); };
    f.set("intent", intent);
    if (id.current) f.set("id", id.current);
    if (base.current && !published) f.set("base", base.current);
    put("kind", s.kind); put("match_id", s.matchId); put("player_id", s.playerId); put("sponsor_id", s.sponsorId); put("kicker", s.kicker); put("title", s.title);
    put("summary", s.summary); put("body", s.body); put("byline", s.byline); put("ai_notes", s.notes); put("cover_url", s.cover); put("cover_caption", s.caption);
    if (now.current.featured) f.set("featured", "on");
    if (intent === "publish" && notify && !a?.notified_at) f.set("notify", "on");
    if (intent === "interview") {
      f.set("questions", JSON.stringify(s.questions.map((q) => q.trim()).filter((q) => q.length >= 3)));
      f.set("fallback_title", `Entrevista a ${player?.name ?? "un jugador"}`);
    }
    closed.current = true;
    setOpenDraft(null);
    start(() => { formAction(f); });
    setPreparing(false);
  };
  // Si no se ha podido publicar, se sigue escribiendo (y guardando) como antes
  useEffect(() => {
    if (!state?.error) return;
    closed.current = false;
    flushRef.current();
    if (/desde otro sitio/.test(state.error)) {
      stuck.current = true;
       
      setConflict("changed");
      setSheet(null);
    }
  }, [state]);

  const runOther = async (fn: (() => Promise<NewsState>) | undefined, question: string, lose: boolean) => {
    if (!fn || !(await askConfirm(question))) return;
    while (flying.current) await flying.current;
    closed.current = true;
    start(async () => {
      const r = await fn();
      if (r?.error) { closed.current = false; setSheet(null); setMsg(r); }
      else if (lose) dropLocal(keyNow());
    });
  };

  // ---------------------------------------------------------------- Piezas de la noticia
  const pickKind = (k: NewsKind) => {
    if (locked && k !== "entrevista") return;
    if (byline === DEFAULT_BYLINE[kind]) setByline(DEFAULT_BYLINE[k]);
    // Un partido jugado no vale para una previa (ni al revés)
    const m = matches.find((x) => x.id === matchId);
    if (m && ((k === "previa" && m.played) || (k === "cronica" && !m.played))) setMatchId("");
    setKind(k);
    setPrompt(null);
  };

  const pickPhoto = async (e: React.ChangeEvent<HTMLInputElement>, where: "cover" | "body") => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploading(where);
    setMsg(undefined);
    try {
      const url = await upload(file);
      if (where === "cover") setCover(url);
      else folio.current?.insertPhoto(url);
    } catch (err) {
      setMsg({ error: err instanceof Error ? err.message : "No se pudo subir la foto" });
    } finally {
      setUploading(null);
    }
  };

  // ---------------------------------------------------------------- La IA
  const jobNo = useRef(0);
  const show = (p: Patch) => {
    if (p.kicker !== undefined) setKicker(p.kicker);
    if (p.title !== undefined) setTitle(p.title);
    if (p.summary !== undefined) setSummary(p.summary);
    if (p.body !== undefined) setBody(p.body);
  };
  /** Pone lo de la IA y guarda lo que había, para «Deshacer». */
  const patch = (label: string, p: Patch) => {
    const mine = now.current.snap;
    const before: Patch = {};
    const after: Patch = {};
    for (const k of ["kicker", "title", "summary", "body"] as const) {
      if (p[k] === undefined) continue;
      before[k] = mine[k];
      after[k] = k === "body" ? fromBlocks(toBlocks(p[k]!)) : p[k];
    }
    show(after);
    setUndo({ label, before, after });
    setUndoBar(true);
    setAiMsg(undefined);
    setTitles(null);
    setSheet(null);
    setView("write");
    // Lo cambiado se repasa desde arriba
    frame.current?.querySelector("[data-folio]")?.scrollTo({ top: 0 });
  };
  const undoAi = async () => {
    if (!undo) return;
    const mine = now.current.snap;
    const touched = (Object.keys(undo.after) as (keyof Patch)[]).some((k) => mine[k] !== undo.after[k]);
    if (touched && !(await askConfirm("Has cambiado cosas después de la IA. Si lo deshaces, vuelve el texto de antes y esos cambios se pierden. ¿Seguimos?"))) return;
    show(undo.before);
    setUndo(null);
    setUndoBar(false);
    setSheet(null);
  };
  const aiRun = async <T extends { error?: string }>(label: string, call: () => Promise<T>, done: (r: T) => void) => {
    const no = ++jobNo.current;
    setAiBusy(label);
    setAiMsg(undefined);
    const r = await waitAi(call);
    if (no !== jobNo.current) return; // se ha dejado a medias
    setAiBusy(null);
    if (r.error) setAiMsg({ error: r.error });
    else done(r);
  };
  const aiInput = (): AiInput => ({ kind, matchId: matchId || null, playerId: playerId || null, sponsorId: sponsorId || null, notes, articleId: a?.id ?? null });

  const onJob = async (job: AiJob) => {
    if (job === "borrador") {
      if ((title.trim() || body.trim()) && !(await askConfirm("La IA va a sustituir el antetítulo, el titular, la entradilla y el texto que hay ahora. Después podrás deshacerlo. ¿Seguimos?"))) return;
      return aiRun("Redactando el borrador…", () => draftWithAi(aiInput()), (r: AiDraft) => patch("el borrador de la IA", { kicker: r.kicker, title: r.title, summary: r.summary, body: r.body }));
    }
    const label = { corregir: "Corrigiendo las faltas…", titulares: "Pensando titulares…", entradilla: "Escribiendo la entradilla…", acortar: "Acortando el texto…", claves: "Sacando las tres claves…" }[job];
    return aiRun(label, () => assist({ task: job, kind, kicker, title, summary, body }), (r: AssistResult) => {
      if (r.titles) return setTitles(r.titles);
      if (job === "corregir" && (r.kicker ?? "") === kicker && (r.title ?? "") === title && (r.summary ?? "") === summary && fromBlocks(toBlocks(r.body ?? "")) === body) return setAiMsg({ ok: "Repasado: no he visto ninguna falta." });
      patch({ corregir: "las correcciones", titulares: "", entradilla: "la entradilla nueva", acortar: "el recorte", claves: "las tres claves" }[job], { kicker: r.kicker, title: r.title, summary: r.summary, body: r.body });
    });
  };

  const makePrompt = () =>
    start(async () => {
      setAiMsg(undefined);
      const r = await waitAi(() => promptFor(aiInput()));
      if (r.error || !r.prompt) return setAiMsg({ error: r.error ?? "No se pudo preparar" });
      setPrompt(r.prompt);
      try {
        await navigator.clipboard.writeText(r.prompt);
        setCopied(true);
        setTimeout(() => setCopied(false), 2500);
      } catch {
        setCopied(false);
      }
    });
  const applyReply = (text: string) => {
    const r = parseAiReply(text);
    if (!r) return setAiMsg({ error: "Pega primero lo que te ha devuelto la IA" });
    patch("lo pegado de la IA", { kicker: r.kicker?.slice(0, 60), title: r.title?.slice(0, 140), summary: r.summary?.slice(0, 500), body: r.body?.slice(0, 30000) });
  };

  const proposeQuestions = async () => {
    if (questions.some((q) => q.trim()) && !(await askConfirm("La IA va a sustituir las preguntas que hay ahora. ¿Seguimos?"))) return;
    setAiBusy("questions");
    setIvMsg(undefined);
    const r = await waitAi(() => suggestQuestions({ playerId: playerId || null, notes }));
    setAiBusy(null);
    if (r.error || !r.questions) return setIvMsg({ error: r.error ?? "La IA no ha propuesto preguntas" });
    setQuestions(r.questions);
    setIvMsg({ ok: "Preguntas propuestas. Quita, cambia o añade las que quieras antes de mandarlas." });
  };
  const answersToBody = async () => {
    if (!interview) return;
    if (body.trim() && !(await askConfirm("Se va a sustituir el texto por las preguntas y respuestas del jugador. Después podrás deshacerlo. ¿Seguimos?"))) return;
    patch("las respuestas del jugador", { body: interviewToBody(interview.questions) });
  };

  // ---------------------------------------------------------------- Pantalla
  const match = matches.find((m) => m.id === matchId);
  const subject = meta.needs === "match" ? match?.label.split(" · ")[1] ?? (matchId ? "partido de esta pieza" : "elige el partido")
    : meta.needs === "player" ? player?.name ?? (playerId ? "jugador de esta pieza" : "elige al jugador")
    : meta.needs === "sponsor" ? sponsors.find((s) => s.id === sponsorId)?.name ?? (sponsorId ? "patrocinador de esta pieza" : "elige el patrocinador") : null;
  const hasSubject = !meta.needs || !!(meta.needs === "match" ? matchId : meta.needs === "player" ? playerId : sponsorId);
  const words = plainText(body).split(/\s+/).filter(Boolean).length;
  const minutes = readingMinutes(summary, plainText(body));
  const unsent = hasUnsentQuestions(snap, saved.current.snap);  
  const interviewLine = !interview ? (questions.some((q) => q.trim()) ? "Preguntas sin mandar" : "Mándale las preguntas a su móvil")
    : interview.status === "answered" ? `Ha contestado ${interview.questions.filter((x) => x.a?.trim()).length} de ${interview.questions.length}` : unsent ? "Preguntas cambiadas, sin mandar" : "Esperando sus respuestas";

  const status = published
    ? dirty ? { dot: "bg-amber-400", text: "Cambios sin guardar en la noticia" } : { dot: "bg-green-400", text: "Publicada" }
    : save.s === "saving" ? { dot: "bg-white/60", text: "Guardando…" }
    : save.s === "failed" ? { dot: "bg-amber-400", text: save.why ?? "Sin conexión: guardado en este móvil" }
    : dirty ? { dot: "bg-white/60", text: "Guardado en este móvil" }
    : a || save.s === "saved" ? { dot: "bg-green-400", text: save.at ? `Guardado en la app a las ${clock.format(save.at)}` : "Guardado en la app" }
    : { dot: "bg-white/30", text: "Hoja en blanco" };

  const tools: { label: string; icon: React.ReactNode; run: () => void }[] = [
    ...(kind === "entrevista" ? [
      { label: "Pregunta", icon: <MessageCircleQuestion size={20} />, run: () => folio.current?.toggle("q") },
      { label: "Respuesta", icon: <MessageSquareText size={20} />, run: () => folio.current?.toggle("a") },
    ] : [{ label: "Ladillo", icon: <Heading2 size={20} />, run: () => folio.current?.toggle("h") }]),
    ...(kind === "cronica" || kind === "previa" ? [{ label: "Clave", icon: <Zap size={20} />, run: () => folio.current?.toggle("key") }] : []),
    { label: "Cita", icon: <Quote size={20} />, run: () => folio.current?.toggle("quote") },
    { label: "Negrita", icon: <Bold size={20} />, run: () => folio.current?.bold() },
    { label: uploading === "body" ? "Subiendo" : "Foto", icon: <ImagePlus size={20} />, run: () => { if (!uploading) bodyInput.current?.click(); } },
  ];

  return (
    <div ref={frame} role="region" aria-label="Editor de La Voz" className="fixed inset-0 z-40 flex flex-col bg-negro">
      <div className="flex shrink-0 items-center gap-2 bg-negro px-3 pb-2.5 pt-[calc(var(--arriba)+0.6rem)] text-white">
        <div className="mx-auto flex w-full max-w-3xl items-center gap-2">
          <button type="button" onClick={leave} aria-label="Salir del editor" className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-white/10 hover:bg-white/20"><ChevronLeft size={24} /></button>
          <p role="status" className="flex min-w-0 flex-1 items-center gap-2 text-[13px] leading-tight text-white/80"><span aria-hidden className={`h-2 w-2 shrink-0 rounded-full ${status.dot}`} />{preparing ? "Un momento…" : status.text}</p>
          <button type="button" onClick={() => { setView(view === "write" ? "preview" : "write"); frame.current?.querySelector("[data-folio]")?.scrollTo({ top: 0 }); }} aria-pressed={view === "preview"} className="btn min-h-11 shrink-0 bg-white/10 !px-3 text-white hover:bg-white/20">
            {view === "write" ? <><Eye size={18} /> Ver</> : <><Pencil size={17} /> Seguir</>}
          </button>
          <button type="button" onClick={() => { setMsg(undefined); setSheet("publish"); }} disabled={!!uploading || preparing || sending} className="btn min-h-11 shrink-0 bg-rojo !px-3.5 text-white hover:bg-rojo-oscuro">{published ? "Guardar" : "Publicar"}</button>
        </div>
      </div>

      <div className="paper min-h-0 flex-1 overflow-y-auto overscroll-contain" data-folio>
        <div className="mx-auto max-w-3xl px-5 pb-16 pt-4 sm:px-8">
          {conflict && (
            <div role="alert" className="mb-4 rounded-2xl bg-amber-50 p-3 text-sm text-amber-950 ring-1 ring-amber-600/25">
              <p><b>{conflict === "published" ? "Este borrador ya se ha publicado desde otro sitio." : conflict === "gone" ? "Este borrador ya no existe: lo han eliminado." : "Este borrador se ha cambiado desde otro sitio."}</b> Lo que tienes aquí no se ha perdido: sigue en este móvil.</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {conflict === "changed" && <button type="button" onClick={keepMine} className="btn-primary">Quedarme con lo de aquí</button>}
                {conflict !== "gone" && <button type="button" onClick={loadOther} className="btn-ghost">Ver lo del otro sitio</button>}
              </div>
            </div>
          )}
          {recover && (
            <div role="status" className="mb-4 rounded-2xl bg-amber-50 p-3 text-sm text-amber-950 ring-1 ring-amber-600/25">
              {recover.undo
                ? <p><b>Hecho, ya tienes la copia recuperada.</b> Lo que tenías antes en pantalla sigue guardado por si te has equivocado: {describeCopy(recover.snap, players.find((p) => p.id === recover.snap.playerId)?.name)}.</p>
                : <p><b>Tienes una copia sin guardar</b> de {describeCopy(recover.snap, players.find((p) => p.id === recover.snap.playerId)?.name)}, del {copyDate(recover.at)}. ¿La recuperamos? Lo que escribas ahora se guarda igualmente y, si la recuperas, podrás volver a ello.</p>}
              <div className="mt-2 flex flex-wrap gap-2">
                <button type="button" onClick={restore} className="btn-primary"><Undo2 size={16} /> {recover.undo ? "Volver a lo que tenía" : "Recuperarla"}</button>
                <button type="button" onClick={discard} className="btn-ghost">{recover.undo ? "Está bien así" : "Descartarla"}</button>
              </div>
            </div>
          )}
          {msg && <div className="mb-4"><FormMessage state={msg} /></div>}

          {view === "preview" ? (
            <Preview kindLabel={meta.label} kicker={kicker} title={title} summary={summary} byline={byline} minutes={minutes} cover={cover} caption={caption} body={body} kind={kind} drop={kind !== "comunicado"} noCover={NO_COVER[kind]} />
          ) : (
            <>
              <button type="button" onClick={() => setSheet("setup")} className="flex min-h-11 w-full items-center gap-2 rounded-xl bg-white px-3.5 py-2 text-left text-sm font-semibold ring-1 ring-black/10">
                <span className="min-w-0 flex-1 truncate">{meta.label}{subject && <> · <span className={hasSubject ? "" : "text-rojo"}>{subject}</span></>}</span>
                <span className="shrink-0 font-bold text-rojo">Cambiar</span>
              </button>
              {kind === "entrevista" && playerId && (
                <button type="button" onClick={() => setSheet("interview")} className="mt-2 flex min-h-11 w-full items-center gap-2 rounded-xl bg-white px-3.5 py-2 text-left text-sm font-semibold ring-1 ring-black/10">
                  <MessageCircleQuestion size={18} className="shrink-0 text-rojo" /><span className="min-w-0 flex-1 truncate">{interviewLine}</span><ChevronRight size={18} className="shrink-0 text-rojo" />
                </button>
              )}

              <div className="mt-5">
                <PaperField id="kicker" label="Antetítulo" value={kicker} onChange={setKicker} maxLength={60} placeholder={kind === "cronica" ? "Antetítulo: Jornada 6" : "Antetítulo"} className="news-kicker text-base !text-rojo" />
                <PaperField id="title" label="Titular" value={title} onChange={setTitle} maxLength={140} placeholder="El titular" className="news-head mt-1 text-[2.6rem] leading-[0.98] sm:text-[4rem]" />
                <PaperField id="summary" label="Entradilla" value={summary} onChange={setSummary} maxLength={500} placeholder="Una o dos frases que resuman la noticia" className="news-deck mt-2.5 text-[1.2rem] !font-semibold leading-snug" />
              </div>

              <div className="mt-4">
                {cover ? (
                  <figure>
                    <div className="news-photo relative aspect-[16/10]">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={cover} alt="Foto de portada" className="h-full w-full object-cover" />
                      <div className="absolute right-2 top-2 flex gap-1.5">
                        <button type="button" onClick={() => coverInput.current?.click()} disabled={!!uploading} className="flex h-10 items-center rounded-full bg-negro/75 px-3.5 text-sm font-bold text-white hover:bg-negro">{uploading === "cover" ? "Subiendo…" : "Cambiar"}</button>
                        <button type="button" onClick={() => setCover("")} aria-label="Quitar la foto de portada" className="grid h-10 w-10 place-items-center rounded-full bg-negro/75 text-white hover:bg-negro"><Trash2 size={17} /></button>
                      </div>
                    </div>
                    <input id="cover_caption" aria-label="Pie de la foto de portada" maxLength={140} value={caption} onChange={(e) => setCaption(e.target.value)} placeholder="Pie de foto" className="folio-campo news-caption mt-1.5 border-b border-[#141210]/15 pb-1" />
                  </figure>
                ) : (
                  <button type="button" onClick={() => coverInput.current?.click()} disabled={!!uploading} className="flex w-full flex-col items-center gap-0.5 rounded border-[1.5px] border-dashed border-[#141210]/35 px-3 py-4 text-center text-sm hover:border-[#141210]/60">
                    <span className="flex items-center gap-2 font-bold"><ImagePlus size={18} /> {uploading === "cover" ? "Subiendo la foto…" : "Foto de portada"}</span>
                    {NO_COVER[kind] && <span className="text-[13px] text-[#141210]/70">{NO_COVER[kind].replace("Sin foto de portada: saldrá", "Sin foto, saldrá")}</span>}
                  </button>
                )}
                <input ref={coverInput} type="file" accept="image/*" aria-label="Elegir la foto de portada" className="hidden" onChange={(e) => pickPhoto(e, "cover")} />
              </div>

              <Folio api={folio} blocks={blocks} onChange={setBlocks} interview={kind === "entrevista"} voices={players.map((p) => (p.number != null ? `${p.name}, dorsal ${p.number}` : p.name))} />
              {/* Tocar debajo del texto lleva al final, como en un papel */}
              <button type="button" tabIndex={-1} aria-hidden onClick={() => folio.current?.focusEnd()} className="block h-40 w-full cursor-text" />
              <input ref={bodyInput} type="file" accept="image/*" aria-label="Elegir una foto para el texto" className="hidden" onChange={(e) => pickPhoto(e, "body")} />
            </>
          )}
        </div>
      </div>

      {undo && undoBar && view === "write" && (
        <div role="status" className="flex shrink-0 items-center gap-2 bg-dorado px-4 py-1.5 text-sm font-semibold text-[#080808]">
          <span className="mx-auto flex w-full max-w-3xl items-center gap-2">
            <span className="flex-1">Hecho: {undo.label}. Repásalo.</span>
            <button type="button" onClick={undoAi} className="flex min-h-10 items-center gap-1.5 rounded-lg bg-[#080808] px-3 font-bold text-white"><Undo2 size={16} /> Deshacer</button>
            <button type="button" onClick={() => setUndoBar(false)} className="min-h-10 rounded-lg px-2.5 font-bold">Vale</button>
          </span>
        </div>
      )}
      {view === "write" && (
        <div role="toolbar" aria-label="Formato" className="folio-barra shrink-0 bg-white px-2 pt-2 text-negro shadow-[0_-1px_0_rgba(0,0,0,0.12)]">
          <div className="mx-auto flex max-w-3xl gap-1.5">
            {/* onMouseDown sin efecto: el botón no se queda con el foco y el teclado del móvil no se cierra */}
            {tools.map((t) => (
              <button key={t.label} type="button" onMouseDown={(e) => e.preventDefault()} onClick={t.run} className="flex min-h-12 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-xl bg-gris text-[11px] font-bold text-negro">{t.icon}<span className="max-w-full truncate">{t.label}</span></button>
            ))}
            <button type="button" onClick={() => { setTitles(null); setSheet("ai"); }} className="flex min-h-12 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-xl bg-dorado text-[11px] font-bold text-[#080808]"><Sparkles size={20} />IA</button>
          </div>
        </div>
      )}

      {sheet === "setup" && (
        <SetupSheet kind={kind} onKind={pickKind} locked={locked} lockedName={locked ? player?.name ?? "el jugador" : ""} matches={matches} matchId={matchId} onMatch={(v) => { setMatchId(v); setPrompt(null); }}
          players={players} playerId={playerId} onPlayer={(v) => { setPlayerId(v); setPrompt(null); }} sponsors={sponsors} sponsorId={sponsorId} onSponsor={(v) => { setSponsorId(v); setPrompt(null); }}
          fresh={!a && !body && !title} published={published} busy={pending} onClose={() => setSheet(null)}
          onUnpublish={unpublish && (() => runOther(unpublish, `${dirty ? "Los cambios que no has guardado se quedan solo en este móvil. " : ""}¿Retirar la pieza de la portada? Vuelve a borrador.`, false))}
          onRemove={remove && (() => runOther(remove, "¿Eliminar esta pieza? No se puede deshacer.", true))} />
      )}
      {sheet === "interview" && (
        <Sheet title={`Entrevista a ${player?.name ?? "un jugador"}`} onClose={() => setSheet(null)}>
          <InterviewBox player={player} interview={interview && interview.player_id === playerId ? interview : null} questions={questions} setQuestions={setQuestions}
            aiReady={aiReady} busy={aiBusy} pending={pending || preparing || sending} msg={state?.error ? state : ivMsg} onPropose={proposeQuestions} onUseAnswers={answersToBody} onSend={() => submit("interview")} />
        </Sheet>
      )}
      {sheet === "ai" && (
        <AiSheet keys={kind === "cronica" || kind === "previa"} ready={aiReady} hasText={body.trim().length >= 40} busy={aiBusy} msg={aiMsg} titles={titles} onTitle={(t) => patch("el titular nuevo", { title: t })} onJob={onJob}
          onCancel={() => { jobNo.current++; setAiBusy(null); }} notes={notes} onNotes={setNotes} notesHint={NOTES_HINT[kind]} undo={undo?.label ?? null} onUndo={undoAi}
          answered={kind === "entrevista" && interview?.status === "answered"} prompt={prompt} onPrompt={makePrompt} copied={copied} onReply={applyReply}
          onClose={() => { jobNo.current++; setAiBusy(null); setTitles(null); setSheet(null); }} />
      )}
      {sheet === "publish" && (
        <PublishSheet published={published} summary={`${meta.label} · ${words} ${words === 1 ? "palabra" : "palabras"} · ${minutes} min de lectura`}
          checks={publishChecks({ title, summary, body, cover, subject: hasSubject, subjectLabel: meta.needs ? SUBJECT[meta.needs] : null, noCover: NO_COVER[kind] })}
          byline={byline} onByline={setByline} notify={notify} onNotify={setNotify} canNotify={!a?.notified_at} featured={featured} onFeatured={setFeatured}
          msg={state?.error ? state : undefined} pending={preparing || sending || pending} onPublish={() => submit("publish")} onClose={() => setSheet(null)} />
      )}
    </div>
  );
}

type Patch = { kicker?: string; title?: string; summary?: string; body?: string };
/** Lo que se guarda en la app (todo menos las preguntas sin mandar). */
const sameWork = (x: { snap: Snap; featured: boolean }, y: { snap: Snap; featured: boolean }) => x.featured === y.featured && sameSnap({ ...x.snap, questions: [] }, { ...y.snap, questions: [] });

function Preview({ kindLabel, kicker, title, summary, byline, minutes, cover, caption, body, kind, drop, noCover }: { kind: NewsKind; kindLabel: string; kicker: string; title: string; summary: string; byline: string; minutes: number; cover: string; caption: string; body: string; drop: boolean; noCover: string }) {
  // 5.41.0 · Como sale publicada: crónicas, previas y entrevistas, con el titular sobre la foto
  const hero = kind === "cronica" || kind === "previa" || kind === "entrevista";
  const missing = !cover && noCover && <p className="mt-5 rounded border border-dashed border-[#141210]/30 px-3 py-2 text-center text-[13px] text-[#141210]/70">{noCover}</p>;
  const photo = cover && (
    <div className="news-photo aspect-[4/3] sm:aspect-[16/9]">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={cover} alt={caption || title} className="h-full w-full object-cover" />
    </div>
  );
  return (
    <article>
      {hero ? (
        <>
          <div className="lead -mx-5 sm:mx-0">
            {photo}
            <div className={`lead-text ${cover ? "" : "!mt-0 !bg-none !pt-5"}`}>
              <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                <span className="news-tag bg-rojo text-white">{kindLabel}</span>
                {kicker && <span className="news-kicker !text-dorado">{kicker}</span>}
              </p>
              <h1 className={`news-head lead-title mt-2 ${leadSize(title || UNTITLED)} ${kind === "entrevista" ? "!normal-case" : ""}`}>{title || UNTITLED}</h1>
              {summary && <p className="news-deck mt-3 text-[1.1rem] leading-snug text-white/90 sm:text-xl">{summary}</p>}
            </div>
          </div>
          {cover && caption && <p className="news-caption mt-1.5">{caption}</p>}
          <p className="news-meta pt-3"><span className="block text-sm font-bold text-[#141210]">{byline}</span>{minutes} min de lectura</p>
          {missing}
        </>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <span className="news-tag bg-rojo text-white">{kindLabel}</span>
            {kicker && <p className="news-kicker text-base leading-none">{kicker}</p>}
          </div>
          <h1 className="news-head mt-2.5 text-[2.9rem] leading-[0.93] text-balance sm:text-[4.5rem]">{title || UNTITLED}</h1>
          {summary && <p className="news-deck mt-3 text-[1.2rem] !font-semibold leading-snug text-[#141210]/80 sm:text-[1.35rem]">{summary}</p>}
          <p className="news-rule-thin news-meta mt-4 pt-3"><span className="block text-sm font-bold text-[#141210]">{byline}</span>{minutes} min de lectura</p>
          {photo ? <figure className="mt-5">{photo}{caption && <figcaption className="news-caption mt-1.5">{caption}</figcaption>}</figure> : missing}
        </>
      )}
      {body ? <ArticleBody body={body} drop={drop} title={kind === "previa" ? "La previa en 20 segundos" : undefined} /> : <p className="mt-6 text-sm text-negro/60">Aún no hay texto.</p>}
    </article>
  );
}

/**
 * El editor ocupa justo lo que se ve. En el iPhone el teclado no encoge la página: tapa la parte de abajo y la barra
 * de botones quedaría debajo. Solo se le hace caso mientras se escribe, porque iOS a veces sigue dando la altura del
 * teclado cuando ya está cerrado (mismo fallo que la barra inferior, lib/sistema/nav-anchor.ts).
 */
function useKeyboardFrame(ref: React.RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    // Lo de detrás ni se mueve ni se puede tocar mientras tanto
    const behind = [...document.querySelectorAll<HTMLElement>('#contenido, .franja, nav[aria-label="Menú principal"]')].filter((x) => !el.contains(x) && !x.inert);
    behind.forEach((x) => { x.inert = true; });
    const overflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    const vv = window.visualViewport;
    let raf = 0;
    const place = () => {
      raf = 0;
      if (!vv) return;
      const active = document.activeElement as HTMLElement | null;
      const typing = !!active && el.contains(active) && (active.isContentEditable || /^(TEXTAREA|INPUT)$/.test(active.tagName));
      const keyboard = typing && window.innerHeight - vv.height > 120 && vv.scale < 1.01;
      const was = el.dataset.teclado === "1";
      el.dataset.teclado = keyboard ? "1" : "";
      el.style.top = keyboard ? `${vv.offsetTop}px` : "";
      el.style.bottom = keyboard ? "auto" : "";
      el.style.height = keyboard ? `${vv.height}px` : "";
      if (keyboard && !was) active.scrollIntoView({ block: "nearest" });
    };
    const soon = () => { if (!raf) raf = requestAnimationFrame(place); };
    const settle = () => { soon(); setTimeout(soon, 120); setTimeout(soon, 400); };
    vv?.addEventListener("resize", soon);
    vv?.addEventListener("scroll", soon);
    document.addEventListener("focusin", settle);
    document.addEventListener("focusout", settle);
    return () => {
      if (raf) cancelAnimationFrame(raf);
      vv?.removeEventListener("resize", soon);
      vv?.removeEventListener("scroll", soon);
      document.removeEventListener("focusin", settle);
      document.removeEventListener("focusout", settle);
      behind.forEach((x) => { x.inert = false; });
      document.documentElement.style.overflow = overflow;
    };
  }, [ref]);
}
