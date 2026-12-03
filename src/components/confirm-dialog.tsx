"use client";
import { useEffect, useRef, useState, type FormEvent, type MouseEvent } from "react";
import { AlertTriangle } from "lucide-react";

/**
 * 4.48.0 · Confirmación propia de la app (auditoría UX/UI, hallazgo 10).
 * Antes 38 acciones preguntaban con la ventana gris del navegador, que en el iPhone instalado dice
 * «rayo-vallecanas.vercel.app dice…». Ahora preguntan con una hoja del club: el botón peligroso en rojo
 * y «Cancelar» al lado. `askConfirm` devuelve una promesa; si la hoja no está montada (páginas públicas),
 * cae en la ventana del navegador para no quedarse sin preguntar.
 */
export type ConfirmOptions = {
  /** Texto del botón que confirma. Por defecto «Sí, seguir». */
  ok?: string;
  /** false para acciones que no destruyen nada (botón negro en vez de rojo). Por defecto true. */
  danger?: boolean;
};
type Request = { question: string; opts: ConfirmOptions; resolve: (ok: boolean) => void };

let show: ((r: Request) => void) | null = null;

export function askConfirm(question: string, opts: ConfirmOptions = {}): Promise<boolean> {
  if (!show) return Promise.resolve(typeof window !== "undefined" && window.confirm(question));
  return new Promise((resolve) => show!({ question, opts, resolve }));
}

/** Para `onSubmit` de un formulario: pregunta y, si dice que sí, lo envía otra vez con el mismo botón. */
export function confirmSubmit(e: FormEvent<HTMLFormElement>, question: string, opts?: ConfirmOptions) {
  const form = e.currentTarget;
  if (form.dataset.confirmed === "1") { delete form.dataset.confirmed; return; }
  e.preventDefault();
  const submitter = (e.nativeEvent as SubmitEvent).submitter as HTMLElement | null;
  void askConfirm(question, opts).then((ok) => {
    if (!ok) return;
    form.dataset.confirmed = "1";
    form.requestSubmit(submitter instanceof HTMLButtonElement || submitter instanceof HTMLInputElement ? submitter : undefined);
  });
}

/** Para el `onClick` de un botón de enviar: pregunta y, si dice que sí, lo vuelve a pulsar. */
export function confirmClick(e: MouseEvent<HTMLButtonElement>, question: string, opts?: ConfirmOptions) {
  const btn = e.currentTarget;
  if (btn.dataset.confirmed === "1") { delete btn.dataset.confirmed; return; }
  e.preventDefault();
  void askConfirm(question, opts).then((ok) => {
    if (!ok) return;
    btn.dataset.confirmed = "1";
    btn.click();
  });
}

export function ConfirmHost() {
  const [req, setReq] = useState<Request | null>(null);
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    show = (r) => setReq((prev) => { prev?.resolve(false); return r; });
    return () => { show = null; };
  }, []);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (req && !d.open) d.showModal();
    if (!req && d.open) d.close();
  }, [req]);

  const answer = (ok: boolean) => {
    req?.resolve(ok);
    setReq(null);
  };
  const danger = req?.opts.danger !== false;

  return (
    <dialog ref={ref} aria-labelledby="rv-confirm-q"
      onCancel={(e) => { e.preventDefault(); answer(false); }}
      onClick={(e) => { if (e.target === e.currentTarget) answer(false); }}
      className="m-0 mt-auto w-full max-w-none bg-transparent p-0 backdrop:bg-black/55 sm:m-auto sm:max-w-md">
      {req && (
        <div className="confirm-sheet rounded-t-3xl bg-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl sm:rounded-3xl sm:pb-5">
          <div className="flex items-start gap-3">
            <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-full ${danger ? "bg-rojo/10 text-rojo" : "bg-negro/5 text-negro"}`}>
              <AlertTriangle size={20} aria-hidden />
            </span>
            <p id="rv-confirm-q" className="pt-2 text-[15px] leading-snug font-semibold text-negro">{req.question}</p>
          </div>
          <div className="mt-5 grid grid-cols-2 gap-2">
            {/* El foco va al botón seguro: un Enter sin querer no borra nada */}
            <button type="button" autoFocus className="btn-ghost" onClick={() => answer(false)}>Cancelar</button>
            <button type="button" className={danger ? "btn-primary" : "btn-dark"} onClick={() => answer(true)}>
              {req.opts.ok ?? "Sí, seguir"}
            </button>
          </div>
        </div>
      )}
    </dialog>
  );
}
