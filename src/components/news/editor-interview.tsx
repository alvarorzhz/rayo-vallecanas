"use client";
import { Plus, Send, Sparkles, Wand2, X } from "lucide-react";
import { FormMessage } from "@/components/form-message";
import { askConfirm } from "@/components/confirm-dialog";
import { MAX_QUESTION, MAX_QUESTIONS } from "@/lib/noticias/news";
import type { Interview, PlayerOption } from "@/lib/noticias/news-queries";
import { madridFormat } from "@/lib/comun/dates";

function fmtDay(iso: string) {
  return madridFormat({ weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
}

/** Las preguntas para el jugador: se escriben (o las propone la IA), se le mandan y aquí se ven sus respuestas. */
export function InterviewBox({ player, interview: iv, questions, setQuestions, aiReady, busy, pending, msg, onPropose, onUseAnswers, onSend }: {
  player: PlayerOption | null;
  interview: Interview | null;
  questions: string[];
  setQuestions: (q: string[]) => void;
  aiReady: boolean;
  busy: string | null;
  pending: boolean;
  msg?: { error?: string; ok?: string };
  onPropose: () => void;
  onUseAnswers: () => void;
  onSend: () => void;
}) {
  const name = player?.name ?? "el jugador";
  const answered = iv?.questions.filter((x) => x.a?.trim()).length ?? 0;
  const sentSame = !!iv && iv.questions.length === questions.length && iv.questions.every((x, i) => x.q === questions[i]?.trim());
  const set = (i: number, v: string) => setQuestions(questions.map((q, j) => (j === i ? v : q)));
  const clean = questions.map((q) => q.trim()).filter((q) => q.length >= 3);

  if (player && !player.hasUser) {
    return (
      <section>
        <p className="text-sm text-negro/70">{name} aún no tiene usuario en la app, así que no se le pueden mandar las preguntas. Hazle la entrevista a mano y escribe sus respuestas en el texto (o en las notas para la IA, para que las ordene).</p>
      </section>
    );
  }

  return (
    <section className="space-y-3">
      <div>
        <p className="text-sm text-negro/70">Escribe las preguntas y mándaselas: le llega un aviso al móvil y las contesta desde la app. Sus respuestas vuelven aquí. Hasta que las mandes, las preguntas se guardan solo en este móvil.</p>
      </div>

      {iv && (
        <div className={`rounded-xl px-3 py-2 text-sm ring-1 ${iv.status === "answered" ? "bg-green-50 text-green-900 ring-green-600/15" : "bg-amber-50 text-amber-900 ring-amber-600/20"}`}>
          {iv.status === "answered"
            ? <><b>Contestada</b> el {fmtDay(iv.answered_at ?? iv.sent_at)}: {answered} de {iv.questions.length} respuestas.</>
            : <><b>Mandada</b> el {fmtDay(iv.sent_at)}. Esperando a {name}{answered ? ` (lleva ${answered} de ${iv.questions.length} guardadas)` : ""}.</>}
        </div>
      )}

      {iv?.status === "answered" && (
        <div className="space-y-2 rounded-xl bg-[#f7f7f4] p-3 ring-1 ring-black/5">
          {iv.questions.map((x, i) => (
            <div key={i} className="text-sm">
              <p className="font-bold">{x.q}</p>
              <p className={x.a ? "news-body whitespace-pre-line text-negro/80" : "italic text-negro/60"}>{x.a || "Sin contestar"}</p>
            </div>
          ))}
          <button type="button" onClick={onUseAnswers} className="btn-primary mt-1"><Wand2 size={18} /> Meter las respuestas en el texto</button>
        </div>
      )}

      {(() => {
        const editor = (
          <>
      <ol className="space-y-2">
        {questions.map((q, i) => (
          <li key={i} className="flex items-start gap-2">
            <span className="sport mt-2 w-5 shrink-0 text-right text-sm font-black text-rojo">{i + 1}</span>
            <textarea rows={2} maxLength={MAX_QUESTION} value={q} onChange={(e) => set(i, e.target.value)} aria-label={`Pregunta ${i + 1}`} className="input min-h-0 flex-1 !py-2 text-sm" placeholder="¿Cómo llegaste al Rayo?" />
            <button type="button" onClick={() => setQuestions(questions.filter((_, j) => j !== i))} aria-label={`Quitar la pregunta ${i + 1}`} className="mt-1.5 rounded-full p-1.5 text-negro/60 hover:bg-gris hover:text-rojo"><X size={16} /></button>
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap gap-2">
        {questions.length < MAX_QUESTIONS && (
          <button type="button" onClick={() => setQuestions([...questions, ""])} className="btn-ghost"><Plus size={16} /> {questions.length ? "Otra pregunta" : "Escribir una pregunta"}</button>
        )}
        {aiReady && (
          <button type="button" onClick={onPropose} disabled={pending || !!busy} className="btn-ghost">
            {busy === "questions" ? <span aria-hidden className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-current border-r-transparent" /> : <Sparkles size={16} className="text-dorado" />}
            {busy === "questions" ? "Pensando preguntas…" : "Que la IA proponga preguntas"}
          </button>
        )}
      </div>
          </>
        );
        return iv?.status === "answered" ? (
          <details className="space-y-3">
            <summary className="cursor-pointer text-sm font-bold text-negro/70">Cambiar las preguntas y volver a mandársela</summary>
            <div className="mt-3 space-y-3">{editor}</div>
          </details>
        ) : editor;
      })()}
      {aiReady && <p className="text-xs text-negro/60">La IA solo recibe su apodo, su posición y sus números de la temporada, más tus notas para la IA si las hay.</p>}
      <FormMessage state={msg} />
      {clean.length > 0 && !(iv && sentSame) && (
        <button type="button" className="btn-primary w-full" disabled={pending || !!busy}
          onClick={async () => { if (!answered || (await askConfirm(`${name} ya ha contestado ${answered} ${answered === 1 ? "pregunta" : "preguntas"}. Se conservan las respuestas de las preguntas que no cambies; las de las que cambies o quites se pierden. ¿Se la mandamos otra vez?`))) onSend(); }}>
          <Send size={18} /> {iv ? `Volver a mandársela a ${name}` : `Mandar las preguntas a ${name}`}
        </button>
      )}
      {iv && !sentSame && <p className="text-xs text-negro/60">Si se la vuelves a mandar, se conserva lo que ya haya contestado en las preguntas que no cambies.</p>}
    </section>
  );
}
