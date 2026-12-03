/**
 * 4.51.0 · Anunciar el ganador de la rifa: los mensajes de WhatsApp ya escritos y lo que canta
 * el locutor en el bombo. Puro (sin servidor ni navegador) para poder probarlo.
 */
import type { Line } from "../commentator.ts";
import { euros } from "../format.ts";

/** Una rifa sorteada, tal y como la da raffle_draws() (para todo el equipo). */
export type RaffleDraw = {
  id: string;
  name: string;
  total: number;
  winning_number: number;
  prize: string | null;
  public_slug: string | null;
  drawn_at: string;
  sold: boolean;
  /** Quién lo vendió (el nombre de pila, o el del bar si es un vendedor sin acceso). */
  seller_name: string | null;
  /** Solo para quien gestiona sorteos. */
  buyer_name: string | null;
  sold_count: number;
  raised_cents: number;
  prize_delivered_at: string | null;
  prize_photo_url: string | null;
};

/** Horas que la tarjeta del ganador se queda en Inicio. */
export const WINNER_HOURS = 48;

/** El número con sus ceros delante, como en las papeletas (el 7 de 300 es el «007»). */
export const padNumber = (n: number, total: number) => String(n).padStart(String(total).length, "0");

/** Nombre de pila del comprador (para tutearle en el mensaje). */
export const firstName = (full: string | null | undefined) => (full ?? "").trim().split(/\s+/)[0] ?? "";

/** «la Rifa de Navidad» / «la rifa “Cesta”»: el nombre tal cual si ya dice «rifa». */
export function raffleName(name: string) {
  return /\brifa\b/i.test(name) ? `la ${name.replace(/^(la|el)\s+/i, "")}` : `la rifa «${name}»`;
}

/** Mensaje para el comprador del número ganador (lo manda el gestor o el vendedor desde su WhatsApp). */
export function winnerMessage(d: { buyer: string | null; number: number; raffle: string; prize: string | null; url: string | null }) {
  const hi = firstName(d.buyer);
  return [
    `🏆 ¡Enhorabuena${hi ? `, ${hi}` : ""}!`,
    `Tu número *${d.number}* ha salido premiado en ${raffleName(d.raffle)} del Rayo Vallecañas.`,
    ...(d.prize ? [`🎁 Premio: ${d.prize}`] : []),
    "Te escribimos para quedar y entregártelo. ¡Gracias por apoyar al club! ⚡",
    ...(d.url ? [`🔎 Aquí puedes ver el sorteo: ${d.url}`] : []),
  ].join("\n");
}

/** Mensaje para el grupo (del equipo, de la familia…): el número, sin nombres, y el enlace al acta. */
export function groupMessage(d: { number: number; raffle: string; prize: string | null; sold: boolean; soldCount: number; raisedCents: number; url: string | null }) {
  return [
    `🏆 ¡Ya tenemos ganador de ${raffleName(d.raffle)}!`,
    `El número premiado es el *${d.number}*.`,
    d.sold
      ? `${d.prize ? `Se lleva ${lowerFirst(d.prize)}. ` : ""}Enhorabuena al afortunado o afortunada 🎉`
      : "Ese número no se había vendido, así que el premio se queda en el club.",
    d.raisedCents > 0
      ? `Entre todos hemos vendido ${d.soldCount} números y recaudado ${euros(d.raisedCents)}. ¡Gracias por colaborar! ⚡`
      : "¡Gracias a todos por colaborar! ⚡",
    ...(d.url ? [`🔎 Comprueba tu número y mira cómo se hizo el sorteo: ${d.url}`] : []),
  ].join("\n");
}

const lowerFirst = (s: string) => (/^\p{Lu}\p{Ll}/u.test(s) ? s[0].toLowerCase() + s.slice(1) : s);

/** Enlace para abrir WhatsApp con el mensaje escrito (al número, o eligiendo el chat si no hay teléfono). */
export function whatsappUrl(phoneE164: string | null, text: string) {
  // api.whatsapp.com y no wa.me: la redirección de wa.me vuelve a codificar el texto y rompe los emojis
  return `https://api.whatsapp.com/send?${phoneE164 ? `phone=${phoneE164}&` : ""}text=${encodeURIComponent(text)}`;
}

// ---------------------------------------------------------------- El locutor del bombo

const CIFRAS = ["cero", "uno", "dos", "tres", "cuatro", "cinco", "seis", "siete", "ocho", "nueve"];
const ORDINAL = ["Primera", "Segunda", "Tercera", "Cuarta", "Quinta"];

/** Lo que canta el locutor en cada momento del bombo: al caer la bola, en cada cifra y al final. */
export function bomboCalls(number: number, total: number, sold: boolean): { start: Line[]; digits: Line[]; end: Line[] } {
  const digits = padNumber(number, total).split("");
  const say = (text: string): Line => ({ text, rate: 1.05, pitch: 1.05 });
  const shout = (text: string): Line => ({ text, rate: 1.05, pitch: 1.3 });
  return {
    start: [say("¡Atención! Sale la bola…")],
    // Con una sola cifra no hay «primera cifra»: se canta el número al final
    digits: digits.length > 1 ? digits.map((d, i) => say(`${ORDINAL[i] ?? "Siguiente"} cifra: ¡${CIFRAS[Number(d)]}!`)) : [],
    end: [
      shout(`¡El número ganador es el ${number}!`),
      ...(sold ? [shout("¡Enhorabuena!")] : [say("Ese número no se vendió.")]),
    ],
  };
}
