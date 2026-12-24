import { madridFormat } from "./dates.ts";
const eur = new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR" });

export const euros = (cents: number | null | undefined) => eur.format((cents ?? 0) / 100);

/**
 * Un importe escrito a mano, en céntimos: "12,50" | "12.5" | "12" -> 1250 / 1250 / 1200.
 * 5.28.1 · El punto con tres cifras detrás es de miles, como se escribe aquí: "1.250" -> 125000 y "1.250,50" -> 125050
 * (antes "1.250" se guardaba como 1,25 €). Lo que se puede leer de dos maneras ("1,250") no se adivina: es un error.
 */
export function parseEuros(value: FormDataEntryValue | null): number {
  const s = String(value ?? "").trim().replace(/\s|€/g, "");
  if (!s) return 0;
  // Con los puntos de miles bien puestos se quitan; si no los hay, vale una coma o un punto con hasta dos decimales
  const plain = /^[1-9]\d{0,2}(\.\d{3})+(,\d{0,2})?$/.test(s) ? s.replace(/\./g, "") : s;
  if (!/^(\d+([.,]\d{0,2})?|[.,]\d{1,2})$/.test(plain)) throw new Error("Importe no válido. Escríbelo así: 1.250,50");
  return Math.round(Number(plain.replace(",", ".")) * 100);
}

/** "lunes, 22 de diciembre de 2026" (para fechas sin hora, como la del sorteo). */
export const fechaLarga = (d: string | null | undefined) =>
  d
    ? madridFormat({ weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(
        new Date(/^\d{4}-\d{2}-\d{2}$/.test(d) ? `${d}T12:00:00Z` : d),
      )
    : "";

export const fecha = (d: string | Date | null | undefined, withTime = false) =>
  d
    ? madridFormat({
        dateStyle: "medium",
        ...(withTime ? { timeStyle: "short" } : {}),
      }).format(new Date(d))
    : "—";

/** Última conexión: «Ahora mismo» (menos de 5 min), «Hace 25 min» (menos de una hora) o la fecha con hora. */
export function ultimaConexion(d: string | null | undefined, now: number = Date.now()): string {
  if (!d) return "—";
  const min = Math.floor((now - new Date(d).getTime()) / 60_000);
  if (min < 5) return "Ahora mismo";
  if (min < 60) return `Hace ${min} min`;
  return fecha(d, true);
}

/** Convierte una lista de números en rangos legibles: [1,2,3,7,9,10] -> "1-3, 7, 9-10" */
export function ranges(nums: number[]): string {
  const sorted = [...nums].sort((a, b) => a - b);
  const out: string[] = [];
  for (let i = 0; i < sorted.length; i++) {
    const start = sorted[i];
    while (i + 1 < sorted.length && sorted[i + 1] === sorted[i] + 1) i++;
    out.push(start === sorted[i] ? `${start}` : `${start}-${sorted[i]}`);
  }
  return out.join(", ");
}

/** "1-3, 7" -> [1,2,3,7] */
export function parseRanges(input: string): number[] {
  const set = new Set<number>();
  for (const part of input.split(/[,;\s]+/).filter(Boolean)) {
    const m = part.match(/^(\d+)(?:-(\d+))?$/);
    if (!m) throw new Error(`Formato no válido: "${part}"`);
    const a = Number(m[1]);
    const b = m[2] ? Number(m[2]) : a;
    if (b < a || b - a > 10000) throw new Error(`Rango no válido: "${part}"`);
    for (let n = a; n <= b; n++) set.add(n);
  }
  return [...set].sort((x, y) => x - y);
}

/** Normaliza un teléfono español a formato internacional sin "+" (para WhatsApp). */
export function phoneE164(phone: string | null | undefined): string | null {
  if (!phone) return null;
  let p = phone.replace(/[^\d+]/g, "");
  if (p.startsWith("+")) p = p.slice(1);
  else if (p.startsWith("00")) p = p.slice(2);
  else if (/^[6789]\d{8}$/.test(p)) p = "34" + p;
  return p.length >= 10 ? p : null;
}

export const PAYMENT_METHOD_LABEL: Record<string, string> = {
  cash: "Efectivo",
  bizum: "Bizum",
  transfer: "Transferencia",
  card: "Tarjeta",
  other: "Otro",
};
