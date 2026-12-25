/**
 * 5.38.0 · Dos columnas solo donde caben (iPad en horizontal y ordenador: desde 1080 px, el corte `ancho` de globals.css).
 *
 * En el móvil las columnas desaparecen (`contents`) y cada bloque sale en el orden de siempre, el de su número `o`,
 * que va seguido entre las dos: main 1, side 2, main 3… Dentro de cada columna, los números van de menor a mayor.
 */
export function Columns({ main, side, gap = "", grid = "ancho:grid-cols-[minmax(0,1fr)_20rem] xl:grid-cols-[minmax(0,1fr)_22.5rem]", sideClass = "" }: {
  main: React.ReactNode; side: React.ReactNode;
  /** Separación entre bloques; sin ella, la ponen los propios bloques con su margen. */
  gap?: string;
  grid?: string;
  sideClass?: string;
}) {
  const col = `contents min-w-0 ancho:flex ancho:flex-col ${gap}`;
  return (
    <div className={`flex flex-col ancho:grid ancho:items-start ancho:gap-x-6 ${gap} ${grid}`}>
      <div className={col}>{main}</div>
      <div className={`${col} ${sideClass}`}>{side}</div>
    </div>
  );
}

/** Un bloque con su puesto en el móvil. Si su contenido no pinta nada, no deja hueco. */
export function Block({ o, className = "", children }: { o: number; className?: string; children: React.ReactNode }) {
  return <div style={{ order: o }} className={`min-w-0 empty:hidden ${className}`}>{children}</div>;
}
