"use client";
import { useEffect, useState, useTransition } from "react";
import { Monitor, Moon, Sun } from "lucide-react";
import { saveTemaAction } from "@/app/account-actions";
import { isTema, TEMA_AT_KEY, TEMA_KEY, type Tema } from "@/lib/sistema/tema";

type Win = Window & { __rvTema?: () => void };

/** Aplica el modo en este momento (la regla está en TEMA_SCRIPT, que deja window.__rvTema). */
function apply(tema: Tema, at: number, smooth = false) {
  try {
    localStorage.setItem(TEMA_KEY, tema);
    localStorage.setItem(TEMA_AT_KEY, String(at));
  } catch {}
  const html = document.documentElement;
  if (smooth) {
    html.classList.add("tema-cambiando");
    setTimeout(() => html.classList.remove("tema-cambiando"), 350);
  }
  (window as Win).__rvTema?.();
}

/** Lo elegido en este dispositivo y cuándo. */
function local(): { tema: Tema; at: number } {
  try {
    const t = localStorage.getItem(TEMA_KEY);
    return { tema: isTema(t) ? t : "auto", at: Number(localStorage.getItem(TEMA_AT_KEY)) || 0 };
  } catch {
    return { tema: "auto", at: 0 };
  }
}

/**
 * 5.0.0 · Pone al día este dispositivo con lo guardado en la cuenta (por si se cambió en otro móvil u ordenador).
 * Manda lo más reciente: una pantalla guardada de antes (apertura rápida) trae el modo viejo de la cuenta y no
 * debe deshacer lo que se acaba de elegir aquí. Va en el layout de la app.
 */
export function TemaSync({ tema, at }: { tema: Tema; at: number }) {
  useEffect(() => {
    const mine = local();
    if (at > mine.at) apply(tema, at);
  }, [tema, at]);
  return null;
}

const OPTIONS: { value: Tema; label: string; icon: typeof Sun }[] = [
  { value: "auto", label: "Automático", icon: Monitor },
  { value: "claro", label: "Claro", icon: Sun },
  { value: "oscuro", label: "Oscuro", icon: Moon },
];

/** 5.0.0 · Mi perfil → Aspecto: Automático (como el móvil), Claro u Oscuro. Cambia al momento y se guarda en la cuenta. */
export function TemaPicker({ tema, at }: { tema: Tema; at: number }) {
  const [value, setValue] = useState<Tema>(tema);
  const [failed, setFailed] = useState(false);
  const [, start] = useTransition();
  // Lo que se ve marcado es lo que manda en este dispositivo (puede ser más nuevo que la página guardada)
  useEffect(() => {
    const mine = local();
    if (mine.at > at) setValue(mine.tema);
  }, [at]);
  function pick(t: Tema) {
    const at = Date.now();
    setValue(t);
    setFailed(false);
    apply(t, at, true);
    start(async () => {
      if (!(await saveTemaAction(t, at))) setFailed(true);
    });
  }
  return (
    <div>
      <div role="radiogroup" aria-label="Aspecto de la app" className="grid grid-cols-3 gap-2">
        {OPTIONS.map(({ value: v, label, icon: Icon }) => {
          const on = value === v;
          return (
            <button key={v} type="button" role="radio" aria-checked={on} onClick={() => pick(v)}
              className={`flex flex-col items-center gap-1.5 rounded-xl px-2 py-3 text-sm font-bold ring-1 transition ${on ? "bg-negro text-white ring-dorado" : "bg-gris text-negro/75 ring-black/10 hover:ring-black/25"}`}>
              <Icon size={20} className={on ? "text-dorado" : ""} />
              {label}
            </button>
          );
        })}
      </div>
      <p className="mt-2 text-xs text-negro/65">
        {failed ? "Se ha cambiado en este móvil, pero no se ha podido guardar en tu cuenta. Prueba otra vez más tarde."
          : value === "auto" ? "Se pone oscura o clara a la vez que tu móvil." : "Se guarda en tu cuenta: vale para todos tus dispositivos."}
      </p>
    </div>
  );
}
