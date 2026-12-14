"use client";
import { useState, useTransition } from "react";
import { CalendarPlus, Check, Copy } from "lucide-react";
import { calendarLink } from "@/app/(app)/perfil/calendar-actions";
import { FormMessage } from "@/components/form-message";
import { trackButton } from "@/components/usage-tracker";

/**
 * 4.32.4 · Suscribirse una vez al calendario con todos los partidos. El móvil lo vuelve a leer solo,
 * así que los cambios de fecha u hora llegan sin hacer nada (sustituye a «añadir» partido a partido).
 */
export function CalendarSubscribe() {
  const [pending, start] = useTransition();
  const [url, setUrl] = useState<string>();
  const [msg, setMsg] = useState<{ ok?: string; error?: string }>();
  const webcal = url?.replace(/^https?:/, "webcal:");
  const google = webcal ? `https://calendar.google.com/calendar/render?cid=${encodeURIComponent(webcal)}` : undefined;

  if (!url)
    return (
      <div className="space-y-2">
        <button type="button" className="btn-primary" disabled={pending}
          onClick={() => start(async () => {
            trackButton("b_calendario");
            const r = await calendarLink().catch(() => ({ error: "Sin conexión. Prueba otra vez.", url: undefined }));
            if (r.url) setUrl(r.url); else setMsg({ error: r.error });
          })}>
          <CalendarPlus size={18} /> {pending ? "Preparando…" : "Añadir a mi calendario"}
        </button>
        <FormMessage state={msg} />
      </div>
    );

  return (
    <div className="space-y-3">
      <div className="grid gap-2 sm:grid-cols-2">
        <a href={webcal} className="btn-dark justify-center">iPhone o Mac</a>
        <a href={google} target="_blank" rel="noopener" className="btn-dark justify-center">Google Calendar (Android)</a>
      </div>
      <button type="button" className="btn-ghost w-full justify-center"
        onClick={async () => {
          try { await navigator.clipboard.writeText(url); setMsg({ ok: "Enlace copiado. Pégalo en tu calendario como «Añadir calendario desde URL»." }); }
          catch { setMsg({ error: "No se ha podido copiar. Mantén pulsado el enlace de abajo para copiarlo." }); }
        }}>
        {msg?.ok ? <Check size={16} /> : <Copy size={16} />} Copiar enlace (Outlook y otros)
      </button>
      <p className="break-all rounded-lg bg-black/[0.04] px-3 py-2 font-mono text-xs text-negro/65 select-all">{url}</p>
      <FormMessage state={msg} />
      <p className="text-xs text-negro/65">
        El enlace es <b>personal</b>: no lo compartas. Si cambias la contraseña, deja de valer y tendrás que añadirlo otra vez.
        Google tarda unas horas en poner al día los cambios; el iPhone, menos.
      </p>
    </div>
  );
}
