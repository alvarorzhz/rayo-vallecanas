import { createClient } from "@/lib/supabase/server";
import { loadAssets, type Format } from "@/lib/imagenes/result-image";
import { imageResponse } from "@/lib/imagenes/image-cache";
import { mainSponsorLogos, rivalCrest } from "@/lib/imagenes/poster-sources";
import { drawTablePoster, type TablePosterData } from "@/lib/imagenes/table-poster";
import { getCompetitionStandings } from "@/lib/liga/league-table";
import { rivalOfRow, situation, zones } from "@/lib/liga/standings";
import { competitionShort } from "@/lib/temporada/season-summary-queries";
import { CLUB_NAME, rivalColor, rivalShort, type Rival } from "@/lib/partidos/matches";

export const runtime = "nodejs";

/** 5.19.0 · Imagen de la clasificación de una liga del Rayo, para compartir. ?formato=historia para la de 1080 × 1920. */
export async function GET(req: Request, { params }: { params: Promise<{ competicion: string }> }) {
  const { competicion } = await params;
  const format: Format = new URL(req.url).searchParams.get("formato") === "historia" ? "story" : "post";
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims?.sub) return new Response("Sin sesión", { status: 401 });

  const [st, { crest }, sponsors, rivals] = await Promise.all([
    getCompetitionStandings(supabase, competicion, 8000),
    loadAssets(),
    mainSponsorLogos(supabase),
    supabase.from("rivals").select("name, short_name, color, crest_url, ext_id").not("ext_id", "is", null)
      .returns<(Pick<Rival, "name" | "short_name" | "color" | "crest_url"> & { ext_id: string | null })[]>().then((r) => r.data ?? []),
  ]);
  if (!st) return new Response("No encontrado", { status: 404 });
  const { table, us } = st;
  // En zona de descenso va sin la frase: la imagen es para publicarla fuera
  const sit = situation(table.rows, us);

  const data: TablePosterData = {
    crest, sponsors,
    competition: competitionShort(table.competition).toUpperCase(),
    round: table.round,
    me: sit?.started ? { pos: sit.me.pos, points: sit.me.points, note: sit.down ? null : sit.note } : null,
    form: (sit?.me.form ?? []).slice(-5),
    rows: await Promise.all(table.rows.map(async (r) => {
      const isUs = r.teamId === us;
      const rival = rivalOfRow(rivals, r);
      return {
        pos: r.pos, name: isUs ? CLUB_NAME : rival.name, short: isUs ? "RVA" : rivalShort(rival), color: isUs ? "#D20D17" : rivalColor(rival),
        crest: isUs ? crest : await rivalCrest(rival.crest_url, 80), isUs,
        played: r.played, won: r.won, drawn: r.drawn, lost: r.lost, gd: r.gd, points: r.points, zone: r.zone?.color ?? null,
      };
    })),
    zones: zones(table.rows).map((z) => ({ label: z.label, color: z.color })),
  };
  return imageResponse(req, `clasificacion-${format}`, data, () => drawTablePoster(data, format), "private, max-age=60");
}
