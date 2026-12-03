/**
 * 4.46.5 · Que ningún error de la base de datos se pierda en silencio.
 *
 * Supabase no lanza excepciones: devuelve `{ data, error }`. Si nadie mira `error`, un fallo se ve como
 * «no hay datos» o como un botón que parece haber funcionado. Dos ayudas:
 *
 * - `must(res, qué)`: para lo que importa (dinero, permisos, lo que la persona acaba de pedir). Si hay error,
 *   lanza una excepción con un mensaje legible; la acción la convierte en aviso o la pantalla de error la enseña.
 * - `logDbError(res, dónde)`: para lo accesorio (registros de uso, marcas de «ya avisado»…). No corta nada,
 *   pero deja el fallo en el registro del servidor (Vercel → Logs) en vez de tirarlo.
 *
 * Una prueba (src/lib/__tests__/db-result.test.ts) falla si alguien vuelve a escribir en la base de datos
 * con `await supabase.from(…).update(…)` sin quedarse con el resultado.
 */

type WithError = { error: unknown };

/** Mensaje legible de un error de Supabase (PostgrestError, StorageError, Error o lo que sea). */
export function dbMessage(e: unknown): string {
  if (e instanceof Error) return e.message;
  if (typeof e === "object" && e && "message" in e) return String((e as { message: unknown }).message);
  return String(e);
}

/** Devuelve el resultado tal cual; si trae error, lanza una excepción (con `qué` delante, si se da). */
export function must<R extends WithError>(res: R, what?: string): R {
  if (res.error) {
    const msg = dbMessage(res.error);
    throw new Error(what ? `${what}: ${msg}` : msg);
  }
  return res;
}

/** Apunta el error en el registro del servidor sin cortar nada. Devuelve true si lo había. */
export function logDbError(res: WithError, where: string): boolean {
  if (!res.error) return false;
  console.error(`[bd] ${where}:`, dbMessage(res.error));
  return true;
}
