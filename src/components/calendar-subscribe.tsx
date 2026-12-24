"use client";
import { useState, useTransition } from "react";
import { CalendarPlus } from "lucide-react";
import { calendarLink } from "@/app/(app)/perfil/calendar-actions";
import { CalendarLinks } from "@/components/calendar-links";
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
      <CalendarLinks url={url} />
      <p className="text-xs text-negro/65">
        El enlace es <b>personal</b>: no lo compartas. Si cambias la contraseña, deja de valer y tendrás que añadirlo otra vez.
        Google tarda unas horas en poner al día los cambios; el iPhone, menos.
      </p>
    </div>
  );
}
