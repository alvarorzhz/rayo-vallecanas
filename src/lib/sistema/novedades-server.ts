import "server-only";
import { CHANGELOG, visibleChanges } from "@/lib/sistema/changelog";
import { groupOlderReleases, RECENT_RELEASES } from "@/lib/sistema/novedades";

/** Las versiones que ve cada uno, con sus cambios ya elegidos. A los jugadores no se les cuentan las cosas de gestión. */
export function releaseLog(staff: boolean) {
  // La versión actual sale siempre (con lo que haya para ellos)
  return CHANGELOG.map((r) => ({ version: r.version, date: r.date, title: r.title, list: visibleChanges(r, staff) }))
    .filter((r, i) => i === 0 || r.list.length > 0);
}

/** Las versiones anteriores a las recientes, por tandas de diez. */
export const olderReleases = (staff: boolean) => groupOlderReleases(releaseLog(staff).slice(RECENT_RELEASES));
