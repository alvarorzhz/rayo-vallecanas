"use client";
import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { FormMessage } from "@/components/form-message";

/**
 * Los botones para suscribirse a un calendario .ics: el personal de Mi perfil (4.32.4) y el de la afición en la web del
 * club (5.28.0, con `dark`, que va sobre fondo negro).
 */
export function CalendarLinks({ url, dark = false }: { url: string; dark?: boolean }) {
  const [msg, setMsg] = useState<{ ok?: string; error?: string }>();
  const webcal = url.replace(/^https?:/, "webcal:");
  const google = `https://calendar.google.com/calendar/render?cid=${encodeURIComponent(webcal)}`;
  const main = dark ? "btn-primary justify-center" : "btn-dark justify-center";
  return (
    <>
      <div className="grid gap-2 sm:grid-cols-2">
        <a href={webcal} className={main}>iPhone, iPad o Mac</a>
        <a href={google} target="_blank" rel="noopener" className={main}>Google Calendar (Android)</a>
      </div>
      <button type="button" className={dark ? "btn w-full justify-center bg-white/10 text-white hover:bg-white/20" : "btn-ghost w-full justify-center"}
        onClick={async () => {
          try { await navigator.clipboard.writeText(url); setMsg({ ok: "Enlace copiado. Pégalo en tu calendario como «Añadir calendario desde URL»." }); }
          catch { setMsg({ error: "No se ha podido copiar. Mantén pulsado el enlace de abajo para copiarlo." }); }
        }}>
        {msg?.ok ? <Check size={16} /> : <Copy size={16} />} Copiar enlace (Outlook y otros)
      </button>
      <p className={`break-all rounded-lg px-3 py-2 font-mono text-xs select-all ${dark ? "bg-black/40 text-white/75" : "bg-black/[0.04] text-negro/65"}`}>{url}</p>
      <FormMessage state={msg} />
    </>
  );
}
