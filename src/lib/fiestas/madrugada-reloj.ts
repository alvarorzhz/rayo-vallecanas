/** 4.46.2 · Hora de Madrid y «¿es de madrugada?» (ver madrugada.ts). */
import { madridNow } from "../comun/dates.ts";

export const NOCHE_DESDE = 1;
export const NOCHE_HASTA = 6; // sin incluir: hasta las 5:59

export type Reloj = { h: number; m: number; day: string };

/** Hora, minuto y día de Madrid de un instante. */
export function relojMadrid(at: Date): Reloj {
  const s = madridNow(at); // "2026-11-08 18:30"
  return { h: Number(s.slice(11, 13)), m: Number(s.slice(14, 16)), day: s.slice(0, 10) };
}

export const esMadrugada = (r: Pick<Reloj, "h">) => r.h >= NOCHE_DESDE && r.h < NOCHE_HASTA;

/** «Para probar»: ?madrugada=1 (hora real) o ?madrugada=3:12 (hora fingida). Devuelve la hora fingida o null. */
export function horaForzada(valor: string | null, real: Reloj): Reloj | null {
  if (!valor) return null;
  const m = /^(\d{1,2})[:.h](\d{2})$/.exec(valor.trim());
  if (m && Number(m[1]) < 24 && Number(m[2]) < 60) return { h: Number(m[1]), m: Number(m[2]), day: real.day };
  return { ...real, h: esMadrugada(real) ? real.h : 3, m: esMadrugada(real) ? real.m : 12 };
}

