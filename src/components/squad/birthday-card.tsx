"use client";
import { useOptimistic, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Mic, PenLine } from "lucide-react";
import { saveWishMessage, toggleWish } from "@/app/(app)/birthday-actions";
import { Jersey } from "@/components/squad/jersey";
import { BirthdayCake } from "@/components/squad/birthday-cake";
import { DatoAbsurdo } from "@/components/matches/dato-absurdo";
import { DonRayo } from "@/components/news/don-rayo";
import type { Dato } from "@/lib/fiestas/absurdo";
import type { PressCues } from "@/lib/noticias/president";
import { WISH_MAX } from "@/lib/fiestas/birthday-texts";

export type BirthdayToday = {
  playerId: string;
  name: string;
  number: number | null;
  photo: string | null;
  gk: boolean;
  isMe: boolean;
  /** Quiénes le han felicitado (nombres de pila) y su dedicatoria, si la dejaron. */
  wishes: { name: string; message: string | null; mine: boolean }[];
  wished: boolean;
  /** 4.35.0 · Mi dedicatoria (si la he escrito). */
  myMessage: string | null;
  /** 4.35.0 · Los datos del Departamento de Estadística Absurda, sección Cumpleaños (5.36.0: varios). */
  datos: Dato[];
  /** 4.35.0 · La felicitación de Don Rayo (si ya está escrita). */
  greeting: { text: string; audioUrl: string | null; cues: PressCues | null } | null;
};

const BALLOONS = [
  { left: "6%", color: "#D20D17", delay: "0s" },
  { left: "22%", color: "#D5AF32", delay: "2.2s" },
  { left: "78%", color: "#ffffff", delay: "1.1s" },
  { left: "92%", color: "#D20D17", delay: "3.4s" },
];

/** 4.35.1 · «Te ha felicitado Dani» (antes «Te han felicitado 1: Dani»). */
function myLine(n: number, names: string) {
  if (!n) return "Todo el Rayo te desea un gran día. ⚡";
  return n === 1 ? `Te ha felicitado ${names}. ⚡` : `Te han felicitado ${n}: ${names}. ⚡`;
}

/** 4.35.1 · «Le has felicitado» cuando eres el único (antes «Le ha felicitado 1 (tú también)»). */
function theirLine(n: number, wished: boolean) {
  if (!n) return "Sé el primero en felicitarle.";
  if (wished) return n === 1 ? "Le has felicitado. ¡Eres el primero!" : `Le habéis felicitado ${n}, tú también.`;
  return n === 1 ? "Le ha felicitado 1 persona." : `Le han felicitado ${n}.`;
}

/** Tarjeta de Inicio el día del cumpleaños: felicitar (con dedicatoria), soplar las velas, el dato absurdo y Don Rayo. */
export function BirthdayCard({ b, year }: { b: BirthdayToday; year: number }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string>();
  const [state, setState] = useOptimistic({ wished: b.wished, n: b.wishes.length }, (_, next: { wished: boolean; n: number }) => next);
  const [writing, setWriting] = useState(false);
  const [draft, setDraft] = useState(b.myMessage ?? "");
  const [president, setPresident] = useState(false);
  const [allNotes, setAllNotes] = useState(false);
  const others = b.wishes.length;
  const names = b.wishes.slice(0, 4).map((w) => w.name).join(", ") + (others > 4 ? ` y ${others - 4} más` : "");
  const notes = b.wishes.filter((w) => w.message);
  const shown = allNotes ? notes : notes.slice(0, 3);

  const send = () => start(async () => {
    setError(undefined);
    if (!state.wished) setState({ wished: true, n: state.n + 1 });
    const r = await saveWishMessage(b.playerId, year, draft).catch(() => ({ error: "Sin conexión" }));
    if (r.error) setError(`No se ha guardado la dedicatoria: ${r.error}`);
    else { setWriting(false); router.refresh(); }
  });

  return (
    <section aria-label={`Cumpleaños de ${b.name}`} className="relative mb-6 overflow-hidden rounded-2xl bg-negro p-4 text-white shadow-lg ring-1 ring-dorado/30">
      <div aria-hidden className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(213,175,50,0.28),transparent_60%)]" />
      <div aria-hidden className="pointer-events-none absolute inset-0">
        {BALLOONS.map((x, i) => (
          <span key={i} className="bday-balloon" style={{ left: x.left, animationDelay: x.delay }}>
            <svg width="22" height="34" viewBox="0 0 22 34"><ellipse cx="11" cy="11" rx="10" ry="11" fill={x.color} opacity="0.85" /><path d="M11 22 q-2 5 1 12" stroke="#ffffff80" fill="none" /></svg>
          </span>
        ))}
      </div>
      <div className="relative flex items-center gap-4">
        <span className="relative shrink-0">
          {b.photo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={b.photo} alt="" className="h-16 w-16 rounded-full object-cover ring-2 ring-dorado" />
          ) : (
            <span className="grid h-16 w-16 place-items-center rounded-full bg-white/10 ring-2 ring-dorado"><Jersey number={b.number} goalkeeper={b.gk} size={40} /></span>
          )}
          <span aria-hidden className="absolute -right-1 -top-2 text-2xl">🎂</span>
        </span>
        <div className="min-w-0 flex-1">
          <p className="sport text-xs font-black tracking-[0.2em] text-dorado">{b.isMe ? "HOY ES TU DÍA" : "HOY ES SU CUMPLE"}</p>
          <p className="sport text-2xl font-black leading-tight">{b.isMe ? `¡Feliz cumpleaños, ${b.name}!` : `¡Felicidades, ${b.name}!`}</p>
          <p className="text-sm text-white/75">
            {b.isMe ? myLine(others, names) : theirLine(state.n, state.wished)}
          </p>
        </div>
        {!b.isMe && (
          <button type="button" disabled={pending} aria-pressed={state.wished}
            onClick={() => start(async () => {
              setError(undefined);
              setState({ wished: !state.wished, n: state.n + (state.wished ? -1 : 1) });
              if (state.wished) { setDraft(""); setWriting(false); }
              // 4.32.4 · si no se guarda, el botón vuelve solo a como estaba y se dice por qué
              const r = await toggleWish(b.playerId, year).catch(() => ({ error: "Sin conexión" }));
              if (r.error) setError(`No se ha guardado la felicitación: ${r.error}`);
              else router.refresh();
            })}
            className={`shrink-0 rounded-xl px-3 py-2 text-sm font-black transition active:scale-95 ${state.wished ? "bg-dorado text-negro" : "bg-rojo text-white hover:bg-rojo-oscuro"}`}>
            {state.wished ? "🎉 ¡Hecho!" : "🎉 Felicitar"}
          </button>
        )}
      </div>

      {/* Sopla las velas: solo el que cumple */}
      {b.isMe && <div className="relative"><BirthdayCake candles={others} storageKey={`rv-velas-${b.playerId}-${year}`} /></div>}

      {/* Dedicatorias */}
      {!b.isMe && (
        <div className="relative mt-3">
          {writing ? (
            <form onSubmit={(e) => { e.preventDefault(); send(); }} className="space-y-2">
              <label htmlFor={`ded-${b.playerId}`} className="sr-only">Tu dedicatoria para {b.name}</label>
              <textarea id={`ded-${b.playerId}`} value={draft} onChange={(e) => setDraft(e.target.value.slice(0, WISH_MAX))} rows={2} maxLength={WISH_MAX} autoFocus
                placeholder={`Que este año marques de cabeza, ${b.name}, que ya toca…`}
                className="w-full resize-none rounded-xl bg-white/10 px-3 py-2 text-sm text-white ring-1 ring-white/20 placeholder:text-white/40 focus:outline-none focus:ring-2 focus:ring-dorado" />
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs text-white/50">{draft.length}/{WISH_MAX}</span>
                <span className="flex gap-2">
                  <button type="button" onClick={() => { setWriting(false); setDraft(b.myMessage ?? ""); }} className="rounded-lg px-3 py-1.5 text-sm font-bold text-white/70 hover:text-white">Cancelar</button>
                  <button type="submit" disabled={pending} className="rounded-lg bg-dorado px-3 py-1.5 text-sm font-black text-negro active:scale-95">{draft.trim() ? "Enviar dedicatoria" : "Guardar sin frase"}</button>
                </span>
              </div>
            </form>
          ) : (
            <button type="button" onClick={() => setWriting(true)} className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-3 py-1.5 text-sm font-bold text-white ring-1 ring-white/15 hover:bg-white/15">
              <PenLine size={15} /> {b.myMessage ? "Cambiar tu dedicatoria" : "Escribirle una dedicatoria"}
            </button>
          )}
        </div>
      )}
      {notes.length > 0 && (
        <ul className="relative mt-3 space-y-2" aria-label="Dedicatorias">
          {shown.map((w, i) => (
            <li key={i} className="rounded-xl bg-white/[0.07] px-3 py-2 ring-1 ring-white/10" style={{ transform: `rotate(${i % 2 ? 0.6 : -0.6}deg)` }}>
              <p className="text-sm italic leading-snug text-white/90">«{w.message}»</p>
              <p className="mt-0.5 text-xs font-bold text-dorado">— {w.mine ? "Tú" : w.name}</p>
            </li>
          ))}
          {notes.length > 3 && (
            <li><button type="button" onClick={() => setAllNotes(!allNotes)} className="text-sm font-bold text-dorado underline-offset-2 hover:underline">{allNotes ? "Ver menos" : `Ver las ${notes.length} dedicatorias`}</button></li>
          )}
        </ul>
      )}

      {b.datos.length > 0 && <div className="relative mt-4"><DatoAbsurdo datos={b.datos} section="Cumpleaños" /></div>}

      {b.greeting && (
        president ? (
          <div className="relative"><DonRayo text={b.greeting.text} audioUrl={b.greeting.audioUrl} cues={b.greeting.cues} score={null} birthday={b.name} /></div>
        ) : (
          <button type="button" onClick={() => setPresident(true)} className="relative mt-3 flex w-full items-center gap-2.5 rounded-xl bg-white/[0.07] py-2 pl-2.5 pr-3 text-left ring-1 ring-dorado/40 hover:bg-white/10">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-rojo"><Mic size={17} /></span>
            <span className="min-w-0 flex-1">
              <span className="sport block text-[15px] font-black uppercase italic tracking-wide text-dorado">Don Rayo tiene unas palabras</span>
              <span className="block truncate text-[13px] text-white/75">{b.isMe ? "El presidente te ha grabado una felicitación" : `El presidente felicita a ${b.name}`}</span>
            </span>
          </button>
        )
      )}

      {error && <p role="alert" className="relative mt-3 rounded-lg bg-rojo/20 px-3 py-2 text-sm font-medium text-white ring-1 ring-rojo/40">{error}</p>}
    </section>
  );
}
