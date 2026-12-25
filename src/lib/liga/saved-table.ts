/**
 * 5.32.0 · La clasificación guardada de cada liga (tabla league_tables). Sin dependencias, para poder probarlo.
 */
type Rows = { rows: { played: number }[] };

const played = (t: Rows) => t.rows.reduce((a, r) => a + r.played, 0);

/**
 * ¿Mandamos la guardada en lugar de la que acaba de dar la web? Solo si la web enseña menos de la mitad de los
 * partidos que ya había: eso es una competición vaciada o a medias. Una retirada de un equipo quita bastantes menos.
 */
export const keepSaved = (saved: Rows | null, fresh: Rows): boolean => !!saved && played(fresh) * 2 < played(saved);
