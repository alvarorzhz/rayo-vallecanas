"use client";
import { useState, useTransition } from "react";
import Link from "next/link";
import { Mic } from "lucide-react";
import { badgeChanged } from "@/components/app-badge";
import { FormMessage } from "@/components/form-message";
import { QuoteMark } from "@/components/news/article-body";
import { ZONE_MAX, type ZoneStatus } from "@/lib/noticias/mixed-zone";
import type { ZoneState } from "@/app/(app)/la-voz/zona-actions";

const big = "min-h-14 w-full px-4 py-3 text-lg font-bold transition disabled:opacity-50";

/** 5.42.0 · La pregunta de la zona mixta y el sitio para contestarla. */
export function ZoneAnswer({ action, name, photo, label, question, answer, status, mine, open }: {
  action: (answer: string | null) => Promise<ZoneState>;
  name: string;
  photo: string | null;
  label: string;
  question: string;
  answer: string | null;
  status: ZoneStatus;
  /** false: la está mirando la redacción, que no puede contestar por nadie. */
  mine: boolean;
  open: boolean;
}) {
  const [text, setText] = useState(answer ?? "");
  const [editing, setEditing] = useState(status === "pending");
  const [msg, setMsg] = useState<ZoneState>();
  const [pending, start] = useTransition();
  const send = (value: string | null) => start(async () => {
    const r = await action(value).catch(() => ({ error: "No se ha podido mandar. Mira si tienes cobertura y prueba otra vez." }));
    setMsg(r);
    if (r && "status" in r && r.status) { setEditing(false); badgeChanged(); }
  });
  const writing = mine && open && editing;
  const said = status === "answered" && answer;
  const head = !mine ? `La pregunta para ${name}`
    : writing ? `${name}, una pregunta y te dejamos ir`
      : said ? `Gracias, ${name}` : status === "declined" ? "Otro día será" : "La zona mixta ya se ha cerrado";

  return (
    <section className="flex min-h-[calc(100dvh-15rem)] flex-col bg-negro px-5 pb-6 pt-6 text-white sm:min-h-0">
      <div className="flex items-center gap-4">
        {photo
          // eslint-disable-next-line @next/next/no-img-element
          ? <img src={photo} alt="" className="h-20 w-20 shrink-0 rounded-full object-cover object-top ring-[3px] ring-dorado" />
          : <span className="grid h-20 w-20 shrink-0 place-items-center rounded-full bg-[#1c1c1c] text-dorado ring-[3px] ring-dorado"><Mic size={30} /></span>}
        <div className="min-w-0">
          <p className="text-[15px] font-bold text-dorado">{label}</p>
          <h1 className="news-head mt-1 text-[1.75rem] leading-[0.98] text-balance">{head}</h1>
        </div>
      </div>

      <h2 id="pregunta" className={`news-head mt-8 leading-[0.95] text-balance ${question.length > 90 ? "text-[2.1rem]" : "text-[2.75rem]"}`}>{question}</h2>

      {writing ? (
        <form className="mt-6 flex flex-1 flex-col" onSubmit={(e) => { e.preventDefault(); if (text.trim()) send(text); else setMsg({ error: "Escribe algo antes de mandarlo" }); }}>
          <textarea aria-labelledby="pregunta" aria-describedby="zona-nota" rows={4} maxLength={ZONE_MAX} value={text} onChange={(e) => setText(e.target.value)}
            placeholder="Con tus palabras, en una frase" className="block w-full resize-none rounded-none border-0 bg-white p-4 text-xl leading-snug text-[#141210] outline-none placeholder:text-[#141210]/60 focus-visible:ring-4 focus-visible:ring-dorado" />
          <p className="mt-2.5 flex justify-between gap-4 text-[15px] text-white/80">
            <span id="zona-nota">Saldrá con tu nombre en La Voz. Si la crónica se publica en la web, también puede salir ahí.</span>
            <span className="shrink-0 tabular-nums">{text.length} de {ZONE_MAX}</span>
          </p>
          <div className="mt-auto space-y-2.5 pt-8">
            <FormMessage state={msg} />
            <button type="submit" disabled={pending} className={`${big} bg-rojo text-white hover:bg-[#b30b14]`}><span className="news-head text-2xl">{pending ? "Mandando…" : "Mandar a La Voz"}</span></button>
            <button type="button" disabled={pending} onClick={() => send(null)} className={`${big} border-2 border-white hover:bg-white hover:text-negro`}>Hoy no hablo con la prensa</button>
          </div>
        </form>
      ) : (
        <>
          {said && (
            <figure className="mt-6 bg-white p-5 text-negro">
              <QuoteMark className="mb-3 h-7 w-auto text-rojo" />
              <blockquote className="news-head text-[2rem] leading-[0.98] text-balance">{answer}</blockquote>
              <figcaption className="mt-3 text-[15px] font-bold text-rojo">{name}</figcaption>
            </figure>
          )}
          <p className="mt-4 text-[15px] leading-snug text-white/80">
            {!mine ? (said ? "Ya ha contestado." : status === "declined" ? "Hoy no habla con la prensa." : open ? "Aún no ha contestado. Nadie más puede hacerlo." : "No ha contestado y ya se ha cerrado.")
              : said ? "Saldrá en la crónica del partido." : status === "declined" ? "Hoy no hablas con la prensa, sin problema." : "Se podía contestar durante los tres días siguientes al partido."}
          </p>
          <div className="mt-auto space-y-2.5 pt-8">
            {mine && open && <button type="button" onClick={() => setEditing(true)} className={`${big} border-2 border-white hover:bg-white hover:text-negro`}>{said ? "Cambiar lo que has dicho" : "Me lo he pensado mejor"}</button>}
            <Link href="/la-voz" className={`${big} block bg-rojo text-center hover:bg-[#b30b14]`}><span className="news-head text-2xl">Leer La Voz</span></Link>
          </div>
        </>
      )}
    </section>
  );
}
