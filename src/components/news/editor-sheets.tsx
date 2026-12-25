"use client";
import { useEffect, useRef, useState } from "react";
import { AlertTriangle, AlignLeft, Check, ClipboardCopy, Heading1, OctagonX, Scissors, SpellCheck, Trash2, Undo2, Wand2, X, Zap } from "lucide-react";
import { FormMessage } from "@/components/form-message";
import { FEATURED_HOURS, KINDS, type NewsKind } from "@/lib/noticias/news";
import type { AssistTask } from "@/lib/noticias/news-assist";
import type { Check as Point } from "@/lib/noticias/news-blocks";
import type { MatchOption, PlayerOption, SponsorCard } from "@/lib/noticias/news-queries";

type Msg = { error?: string; ok?: string } | undefined;

/** Hoja que sube desde abajo (en el ordenador, en el centro). */
export function Sheet({ title, hint, onClose, children }: { title: string; hint?: string; onClose: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
    return () => d?.close();
  }, []);
  return (
    <dialog ref={ref} aria-label={title} onCancel={(e) => { e.preventDefault(); onClose(); }} onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
      className="folio-hoja w-full max-w-none p-0 sm:max-w-lg">
      <div className="max-h-[88dvh] overflow-y-auto overscroll-contain rounded-t-3xl bg-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] text-negro shadow-2xl sm:rounded-3xl">
        <div className="mb-4 flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <h2 className="news-head !text-2xl font-black leading-tight">{title}</h2>
            {hint && <p className="mt-0.5 text-sm text-negro/60">{hint}</p>}
          </div>
          <button type="button" onClick={onClose} aria-label="Cerrar" className="-mr-1 grid h-11 w-11 shrink-0 place-items-center rounded-full bg-gris text-negro/70"><X size={20} /></button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

const Spin = () => <span aria-hidden className="h-5 w-5 shrink-0 animate-spin rounded-full border-2 border-current border-r-transparent" />;

// ------------------------------------------------------------------ Qué se escribe
export function SetupSheet({ kind, onKind, locked, lockedName, matches, matchId, onMatch, players, playerId, onPlayer, sponsors, sponsorId, onSponsor, onClose, fresh, published, onUnpublish, onRemove, busy }: {
  kind: NewsKind; onKind: (k: NewsKind) => void; locked: boolean; lockedName: string;
  matches: MatchOption[]; matchId: string; onMatch: (id: string) => void;
  players: PlayerOption[]; playerId: string; onPlayer: (id: string) => void;
  sponsors: SponsorCard[]; sponsorId: string; onSponsor: (id: string) => void;
  onClose: () => void; fresh: boolean; published: boolean; onUnpublish?: () => void; onRemove?: () => void; busy: boolean;
}) {
  const needs = KINDS.find((k) => k.key === kind)!.needs;
  const list = kind === "cronica" ? matches.filter((m) => m.played) : kind === "previa" ? [...matches].filter((m) => !m.played).reverse() : [];
  return (
    <Sheet title="¿Qué vas a escribir?" onClose={onClose}>
      <div className="grid grid-cols-2 gap-2">
        {KINDS.map((k) => (
          <button key={k.key} type="button" onClick={() => onKind(k.key)} aria-pressed={kind === k.key} disabled={locked && k.key !== kind}
            className={`rounded-xl p-3 text-left ring-1 transition disabled:cursor-not-allowed disabled:opacity-40 ${kind === k.key ? "bg-negro text-white ring-negro" : "bg-[#f7f7f4] ring-black/10 hover:ring-black/30"}`}>
            <span className="news-head block text-lg font-black leading-tight">{k.label}</span>
            <span className={`mt-0.5 block text-xs leading-snug ${kind === k.key ? "text-white/70" : "text-negro/60"}`}>{k.hint}</span>
          </button>
        ))}
      </div>
      {locked && <p className="mt-3 rounded-xl bg-[#f7f7f4] px-3 py-2 text-sm text-negro/75 ring-1 ring-black/5">Esta pieza es la entrevista de {lockedName}: ya le has mandado las preguntas, así que no se puede convertir en otra cosa.</p>}
      {needs === "match" && (
        <Pick id="match_id" label="Partido" empty="Elige el partido…" value={matchId} onChange={onMatch} gone="El partido de esta pieza"
          options={list.map((m) => ({ id: m.id, label: `${m.label}${kind === "cronica" && !m.hasReport ? " (sin acta)" : ""}` }))}
          hint={kind === "cronica" ? "La ficha técnica (resultado, alineación, goles y MVP) sale sola del acta." : undefined} />
      )}
      {needs === "player" && <Pick id="player_id" label="Jugador entrevistado" empty="Elige al jugador…" value={playerId} onChange={onPlayer} disabled={locked} gone="El jugador de esta pieza" options={players} />}
      {needs === "sponsor" && (
        <Pick id="sponsor_id" label="Patrocinador" empty="Elige el patrocinador…" value={sponsorId} onChange={onSponsor} gone="El patrocinador de esta pieza"
          options={sponsors.map((s) => ({ id: s.id, label: `${s.name}${s.tier === "main" ? " · principal" : ""}` }))} hint="Su logo y su web salen solos al final de la pieza, con el sello «Promoción»." />
      )}
      <button type="button" onClick={onClose} className="btn-primary mt-5 w-full">{fresh ? "Empezar a escribir" : "Listo"}</button>
      {(onUnpublish || onRemove) && (
        <div className="mt-3 flex flex-wrap gap-2 border-t border-black/10 pt-3">
          {published && onUnpublish && <button type="button" onClick={onUnpublish} disabled={busy} className="btn-ghost flex-1"><Undo2 size={16} /> Retirar</button>}
          {onRemove && <button type="button" onClick={onRemove} disabled={busy} className="btn-ghost flex-1 !text-rojo"><Trash2 size={16} /> Eliminar</button>}
        </div>
      )}
    </Sheet>
  );
}

function Pick({ id, label, empty, gone, hint, value, onChange, options, disabled }: { id: string; label: string; empty: string; gone: string; hint?: string; value: string; onChange: (v: string) => void; options: { id: string; label: string }[]; disabled?: boolean }) {
  return (
    <div className="mt-4">
      <label className="label" htmlFor={id}>{label}</label>
      <select id={id} className="input !text-base disabled:opacity-60" value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)}>
        <option value="">{empty}</option>
        {options.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
        {value && !options.some((o) => o.id === value) && <option value={value}>{gone}</option>}
      </select>
      {hint && <p className="mt-1 text-xs text-negro/60">{hint}</p>}
    </div>
  );
}

// ------------------------------------------------------------------ La IA
export type AiJob = AssistTask | "borrador";
const JOBS: { key: AssistTask; icon: React.ReactNode; label: string; hint: string }[] = [
  { key: "corregir", icon: <SpellCheck size={22} />, label: "Corregir faltas", hint: "Tildes, comas y erratas, sin cambiar lo que dices" },
  { key: "titulares", icon: <Heading1 size={22} />, label: "Proponer titulares", hint: "Tres opciones: tocas la que te guste" },
  { key: "entradilla", icon: <AlignLeft size={22} />, label: "Escribir la entradilla", hint: "Resume lo que ya has escrito" },
  { key: "acortar", icon: <Scissors size={22} />, label: "Acortar el texto", hint: "Lo mismo, con menos palabras" },
  { key: "claves", icon: <Zap size={22} />, label: "Sacar las tres claves", hint: "«El partido en 20 segundos», para abrir la noticia" },
];

export function AiSheet({ keys, ready, hasText, busy, msg, titles, onTitle, onJob, onCancel, notes, onNotes, notesHint, undo, onUndo, answered, prompt, onPrompt, copied, onReply, onClose }: {
  /** Las claves solo van en crónicas y previas. */ keys: boolean;
  ready: boolean; hasText: boolean; busy: string | null; msg: Msg; titles: string[] | null; onTitle: (t: string) => void; onJob: (j: AiJob) => void; onCancel: () => void;
  notes: string; onNotes: (v: string) => void; notesHint: string; undo: string | null; onUndo: () => void; answered: boolean;
  prompt: string | null; onPrompt: () => void; copied: boolean; onReply: (text: string) => void; onClose: () => void;
}) {
  const [reply, setReply] = useState("");
  return (
    <Sheet title="¿Te echo una mano?" hint="De la plantilla solo le llegan apodos. Nunca publica sola." onClose={onClose}>
      {busy ? (
        <div role="status" className="flex flex-col items-center gap-3 py-8 text-center">
          <Spin />
          <p className="font-bold">{busy}</p>
          <p className="text-sm text-negro/60">Suele tardar unos segundos.</p>
          <button type="button" onClick={onCancel} className="btn-ghost">Dejarlo</button>
        </div>
      ) : titles ? (
        <div className="space-y-2">
          <p className="text-sm text-negro/70">Toca el que más te guste:</p>
          {titles.map((t) => <button key={t} type="button" onClick={() => onTitle(t)} className="news-head block w-full rounded-xl bg-[#f7f7f4] p-3.5 text-left text-lg font-black leading-tight ring-1 ring-black/10 hover:ring-black/30">{t}</button>)}
          <button type="button" onClick={() => onJob("titulares")} className="btn-ghost w-full">Otros tres</button>
        </div>
      ) : (
        <div className="space-y-4">
          <FormMessage state={msg} />
          {undo && <button type="button" onClick={onUndo} className="btn w-full bg-dorado text-[#080808]"><Undo2 size={18} /> Deshacer: {undo}</button>}
          {ready && (
            <div className="space-y-2">
              {JOBS.filter((j) => keys || j.key !== "claves").map((j) => (
                <button key={j.key} type="button" onClick={() => onJob(j.key)} disabled={!hasText} className="flex w-full items-center gap-3 rounded-xl bg-[#f7f7f4] p-3 text-left ring-1 ring-black/10 transition hover:ring-black/30 disabled:opacity-45">
                  <span className="shrink-0 text-rojo">{j.icon}</span>
                  <span><b className="block leading-tight">{j.label}</b><span className="text-[13px] text-negro/60">{j.hint}</span></span>
                </button>
              ))}
              {!hasText && <p className="text-xs text-negro/60">Todas trabajan sobre tu texto: escribe antes un par de frases.</p>}
            </div>
          )}
          <div className="rounded-xl p-3 ring-1 ring-black/10">
            <p className="font-bold">Redactar el borrador entero</p>
            <p className="text-[13px] text-negro/60">Con tus notas y los datos que ya tiene la app.{answered ? " Usará las respuestas del jugador sin cambiar lo que dice." : ""}</p>
            <label className="label mt-3" htmlFor="ai_notes">Tus notas</label>
            <textarea id="ai_notes" rows={4} maxLength={3000} value={notes} onChange={(e) => onNotes(e.target.value)} className="input !text-base" placeholder={notesHint} />
            <p className="mt-1 text-xs text-negro/60">Solo las ve la redacción: nunca salen en la noticia.</p>
            {ready && <button type="button" onClick={() => onJob("borrador")} className="btn-primary mt-3 w-full"><Wand2 size={18} /> Redactar borrador</button>}
            <button type="button" onClick={onPrompt} className={`${ready ? "btn-ghost" : "btn-primary"} mt-2 w-full`}>
              {copied ? <Check size={18} /> : <ClipboardCopy size={18} />} {copied ? "Copiado: pégalo en tu IA" : "Copiar instrucciones para otra IA"}
            </button>
            {prompt && (
              <div className="mt-3 space-y-2">
                <details className="text-sm" open={!copied}>
                  <summary className="cursor-pointer font-bold">Ver las instrucciones</summary>
                  <textarea readOnly value={prompt} rows={6} aria-label="Instrucciones" className="input mt-2 font-mono !text-xs" onFocus={(e) => e.currentTarget.select()} />
                </details>
                <label className="label" htmlFor="ai_reply">Pega aquí lo que te devuelva</label>
                <textarea id="ai_reply" rows={4} value={reply} onChange={(e) => setReply(e.target.value)} className="input !text-base" placeholder="ANTETÍTULO: …  TITULAR: …  ENTRADILLA: …  CUERPO: …" />
                <button type="button" onClick={() => onReply(reply)} disabled={!reply.trim()} className="btn-primary w-full"><Wand2 size={18} /> Pasarlo a la noticia</button>
              </div>
            )}
          </div>
        </div>
      )}
    </Sheet>
  );
}

// ------------------------------------------------------------------ Publicar
export function PublishSheet({ published, summary, checks, byline, onByline, notify, onNotify, canNotify, featured, onFeatured, msg, pending, onPublish, onClose }: {
  published: boolean; summary: string; checks: Point[]; byline: string; onByline: (v: string) => void;
  notify: boolean; onNotify: (v: boolean) => void; canNotify: boolean; featured: boolean; onFeatured: (v: boolean) => void;
  msg: Msg; pending: boolean; onPublish: () => void; onClose: () => void;
}) {
  const stop = checks.some((c) => c.level === "stop");
  return (
    <Sheet title={published ? "¿Guardamos los cambios?" : "¿Lo publicamos?"} hint={summary} onClose={onClose}>
      <ul className="space-y-2 text-[15px]">
        {checks.map((c) => (
          <li key={c.text} className="flex items-start gap-2.5">
            {c.level === "ok" ? <Check size={19} aria-label="Bien" className="mt-0.5 shrink-0 text-green-700" /> : c.level === "warn" ? <AlertTriangle size={18} aria-label="Ojo" className="mt-0.5 shrink-0 text-amber-700" /> : <OctagonX size={18} aria-label="Falta" className="mt-0.5 shrink-0 text-rojo" />}
            <span className={c.level === "stop" ? "font-bold" : ""}>{c.text}</span>
          </li>
        ))}
      </ul>
      <div className="mt-4 divide-y divide-black/10 border-y border-black/10">
        <label className="flex items-center gap-3 py-2.5"><b className="shrink-0">Firma</b><input id="byline" value={byline} maxLength={60} onChange={(e) => onByline(e.target.value)} className="input !text-base" /></label>
        {canNotify && <Switch on={notify} onChange={onNotify} label="Avisar al equipo" hint="Un aviso en el móvil, solo la primera vez" />}
        <Switch on={featured} onChange={onFeatured} label="Portada de Inicio" hint={`Inicio se abre con esta noticia los ${FEATURED_HOURS / 24} primeros días`} />
      </div>
      {msg && <div className="mt-3"><FormMessage state={msg} /></div>}
      <button type="button" onClick={onPublish} disabled={stop || pending} className="btn-primary mt-4 w-full !py-3 !text-lg">
        {pending ? <><Spin /> {published ? "Guardando…" : "Publicando…"}</> : published ? "Guardar cambios" : "Publicar"}
      </button>
      <button type="button" onClick={onClose} disabled={pending} className="btn-ghost mt-2 w-full">Seguir escribiendo</button>
    </Sheet>
  );
}

function Switch({ on, onChange, label, hint }: { on: boolean; onChange: (v: boolean) => void; label: string; hint: string }) {
  return (
    <label className="flex cursor-pointer items-center gap-3 py-3">
      <span className="flex-1"><b className="block leading-tight">{label}</b><span className="text-[13px] text-negro/60">{hint}</span></span>
      <input type="checkbox" role="switch" checked={on} onChange={(e) => onChange(e.target.checked)} className="peer sr-only" />
      <span aria-hidden className="relative h-8 w-[3.25rem] shrink-0 rounded-full bg-[#b9b9b5] transition-colors after:absolute after:left-1 after:top-1 after:h-6 after:w-6 after:rounded-full after:bg-[#fff] after:shadow after:transition-transform peer-checked:bg-rojo peer-checked:after:translate-x-5 peer-focus-visible:ring-4 peer-focus-visible:ring-dorado" />
    </label>
  );
}
