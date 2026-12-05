/**
 * 4.54.0 · Los avisos de «guardado» (y los errores) son el cartel luminoso del cuarto árbitro:
 * panel negro, la flecha en luces verdes (entra: hecho) o rojas (sale: algo ha fallado) y el texto encendido.
 * Sube como cuando el cuarto árbitro levanta el cartel y las luces parpadean al encenderse; nada con «reducir
 * movimiento». Estilos .board-* en globals.css. Sirve en servidor y en cliente (sin estado).
 */
/** La flecha en una matriz de 9×9 luces: encendidas las de la flecha, apagadas (muy tenues) las demás. */
const UP = ["....#....", "...###...", "..##.##..", ".##.#.##.", "##..#..##", "....#....", "....#....", "....#....", "....#...."];

function LedArrow({ down }: { down: boolean }) {
  const rows = down ? [...UP].reverse() : UP;
  return (
    <svg viewBox="0 0 36 36" width={27} height={27} className="board-arrow">
      {rows.flatMap((row, y) =>
        [...row].map((c, x) => <circle key={`${x}-${y}`} cx={2 + x * 4} cy={2 + y * 4} r={1.6} fill="currentColor" opacity={c === "#" ? 1 : 0.12} />),
      )}
    </svg>
  );
}

export function BoardMessage({
  tone = "ok",
  children,
  className = "",
}: {
  tone?: "ok" | "error";
  children: React.ReactNode;
  className?: string;
}) {
  const ok = tone === "ok";
  return (
    <div role={ok ? "status" : "alert"} className={`board ${ok ? "board-ok" : "board-error"} ${className}`}>
      <span aria-hidden className="board-panel">
        <LedArrow down={!ok} />
      </span>
      <span className="board-text">{children}</span>
    </div>
  );
}
