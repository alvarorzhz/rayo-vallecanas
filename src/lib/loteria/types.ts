export type Campaign = {
  id: string;
  name: string;
  year: number;
  kind: "lottery" | "raffle";
  lottery_number: string | null;
  winning_number: number | null;
  archived_at: string | null;
  draw_type: string;
  draw_date: string | null;
  price_cents: number;
  played_cents: number;
  donation_cents: number;
  total_shares: number;
  numbering_mode: "auto" | "booklet" | "manual";
  ref_prefix: string;
  status: "draft" | "active" | "closed" | "drawn";
  winning_prize_cents: number | null;
  notes: string | null;
  created_at: string;
  public_enabled: boolean;
  public_slug: string | null;
  prize_text: string | null;
  public_purpose: string | null;
  /** 4.42.0 · Si su recaudación se pasa a Finanzas. */
  to_finances: boolean;
  /** 4.51.0 · Premio de la rifa entregado (y foto de la entrega, pública). */
  prize_delivered_at: string | null;
  prize_photo_url: string | null;
};

export type Summary = {
  total: number;
  available: number;
  reserved: number;
  sold: number;
  voided: number;
  sales_count?: number;
  sold_cents?: number;
  paid_cents?: number;
  pending_cents?: number;
  pending_sales?: number;
  buyers?: number;
};
