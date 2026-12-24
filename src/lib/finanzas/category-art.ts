/**
 * 5.26.0 · Qué dibujo lleva cada categoría de Finanzas. Las categorías las ponen los gestores, así que se
 * reconocen por palabras («Arbitrajes», «Pago al árbitro»…); lo que no se reconoce lleva el dibujo general.
 */
import { normalizeSearch } from "../comun/search.ts";
import type { FinanceKind } from "./finance.ts";

export type CategoryArt =
  | "fee" | "lottery" | "sponsor" | "prize" | "help" | "kit" | "gear" | "signup" | "referee" | "pitch" | "travel" | "insurance" | "food"
  | "income" | "expense";

const WORDS: [CategoryArt, string[]][] = [
  ["fee", ["cuota"]],
  ["lottery", ["loter", "rifa", "sorteo"]],
  ["sponsor", ["patrocin", "publicidad"]],
  ["prize", ["premio", "trofeo"]],
  ["help", ["colabora", "donati", "donaci", "ayuda", "subvenci"]],
  ["referee", ["arbitr", "sancion", "multa", "tarjeta"]],
  ["kit", ["equipaci", "camiseta", "ropa"]],
  ["gear", ["material", "balon"]],
  ["signup", ["inscripci", "ficha", "federa"]],
  ["pitch", ["instalaci", "campo", "alquiler"]],
  ["travel", ["desplaza", "viaje", "gasolina", "autobus"]],
  ["insurance", ["seguro", "mutua", "medic"]],
  ["food", ["cena", "comida", "bar", "bebida", "bocadillo"]],
];

export function categoryArt(name: string | null | undefined, kind: FinanceKind): CategoryArt {
  const words = normalizeSearch(name ?? "").split(/[^a-z0-9]+/).filter(Boolean);
  return WORDS.find(([, starts]) => words.some((w) => starts.some((x) => (x.length <= 3 ? w === x : w.startsWith(x)))))?.[0] ?? kind;
}
