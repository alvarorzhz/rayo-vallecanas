import { siteUrl } from "@/lib/loteria/receipt";

/** Datos que la página pública de la rifa recibe de la base de datos (sin datos personales). */
export type RafflePublicEvent = {
  kind: "closed" | "reopened" | "drawn";
  at: string;
  sold_count: number | null;
  sold_numbers: number[] | null;
  fingerprint: string | null;
  winning_number: number | null;
  draw_mode: "random" | "manual" | null;
  actor: string | null;
};

export type RafflePublic = {
  name: string;
  year: number;
  draw_date: string | null;
  price_cents: number;
  total: number;
  status: "active" | "closed" | "drawn";
  prize: string | null;
  purpose: string | null;
  sold_numbers: number[];
  voided_numbers: number[];
  /** 4.45.1 · Reservados mientras está a la venta; `seller` es el vendedor sin acceso (un bar…) o null. Falta antes de 4.45.1. */
  reserved?: { seller: string | null; numbers: number[] }[];
  winning_number: number | null;
  raised_cents: number | null;
  /** 4.51.0 · Premio entregado (fecha y foto). Faltan antes de 4.51.0. */
  prize_delivered_at?: string | null;
  prize_photo_url?: string | null;
  events: RafflePublicEvent[];
};

export type RaffleCheck = {
  found: boolean;
  number?: number;
  sold_on?: string;
  paid?: boolean;
  in_frozen_list?: boolean | null;
  winner?: boolean;
} | null;

export const publicRaffleUrl = (slug: string) => `${siteUrl()}/rifa/${slug}`;

/** Último cierre de ventas: su lista y su huella son las oficiales. */
export const lastClose = (events: RafflePublicEvent[]) => [...events].reverse().find((e) => e.kind === "closed");

export const DRAW_MODE_LABEL = {
  random: "Al azar, por la app, entre los números vendidos",
  manual: "Número indicado por un gestor (sorteo en directo)",
} as const;

/** 4.45.1 · Números reservados y, de cada uno, dónde se vende (el bar) o null si está reservado a mano. */
export function reservedMap(r: RafflePublic) {
  const m = new Map<number, string | null>();
  for (const g of r.reserved ?? []) for (const n of g.numbers) m.set(n, g.seller);
  return m;
}
