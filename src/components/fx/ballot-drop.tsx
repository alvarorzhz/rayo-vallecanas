/**
 * 4.49.0 · Al votar (MVP o votaciones): una papeleta se dobla y entra por la ranura de la urna.
 * Se monta con una key nueva cada vez que el voto se guarda, así que solo se mueve justo después de votar.
 */
export function BallotDrop() {
  return (
    <span aria-hidden className="ballot">
      <span className="ballot-paper" />
      <span className="ballot-box" />
    </span>
  );
}
