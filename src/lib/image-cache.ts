import "server-only";
import { createHash } from "node:crypto";
import { APP_VERSION } from "@/lib/sistema/changelog";

/**
 * 4.38.3 · Imágenes para compartir sin redibujarlas cada vez.
 *
 * Dibujar un póster (satori + resvg) es lo que más CPU gasta por petición. La imagen sale siempre igual
 * con los mismos datos, así que se guarda por la huella de esos datos:
 * - en memoria del servidor (mientras siga encendido), para no redibujar si alguien la vuelve a pedir;
 * - con ETag, para que el móvil que ya la tiene reciba un «no ha cambiado» (304) sin bajarla de nuevo.
 * Si cambia cualquier dato (un gol, el MVP, una foto, el patrocinador…) cambia la huella y se dibuja otra.
 * La huella solo se calcula después de comprobar la sesión y leer los datos con los permisos de quien pide.
 */
type Img = { body: Buffer | Uint8Array; type: string };

const MAX_BYTES = 64 * 1024 * 1024;
const store = new Map<string, Img>();
let bytes = 0;

/** Huella de los datos de la imagen (la versión de la app va dentro: si cambia el dibujo, cambia la huella). */
export function imageKey(kind: string, data: unknown): string {
  return createHash("sha1").update(JSON.stringify([APP_VERSION, kind, data])).digest("base64url");
}

function remember(key: string, img: Img) {
  if (img.body.byteLength > MAX_BYTES / 4) return;
  store.set(key, img);
  bytes += img.body.byteLength;
  // Se van los más antiguos (Map guarda el orden de entrada)
  for (const [k, v] of store) {
    if (bytes <= MAX_BYTES) break;
    store.delete(k);
    bytes -= v.body.byteLength;
  }
}

/**
 * Responde con la imagen: 304 si el móvil ya la tiene, la guardada si ya se dibujó, y si no la dibuja.
 * `cacheControl` es la cabecera de siempre de cada ruta.
 */
export async function imageResponse(req: Request, kind: string, data: unknown, draw: () => Promise<Img>, cacheControl: string): Promise<Response> {
  const key = imageKey(kind, data);
  const etag = `"${key}"`;
  const headers = { "Cache-Control": cacheControl, ETag: etag };
  const sent = req.headers.get("if-none-match");
  if (sent && sent.split(",").some((t) => t.trim().replace(/^W\//, "") === etag)) return new Response(null, { status: 304, headers });

  let img = store.get(key);
  if (img) {
    // Vuelve al final: es de las últimas usadas
    store.delete(key);
    store.set(key, img);
  } else {
    img = await draw();
    remember(key, img);
  }
  return new Response(new Uint8Array(img.body), { headers: { ...headers, "Content-Type": img.type } });
}

/** Para las pruebas. */
export function imageCacheSize() {
  return { entries: store.size, bytes };
}
