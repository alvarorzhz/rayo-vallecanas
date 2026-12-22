/**
 * 5.11.1 · Las voces de Don Rayo pasan de WAV a MP3 sin perder ninguna: cambia la dirección donde esté apuntada, el
 * original solo se borra si la nueva está bien, y lo que no se entiende se queda como estaba.
 */
import { after, describe, test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { admin, ok, tag } from "./helpers.ts";
import { compressVoices, findVoice, saveVoice } from "../../src/lib/noticias/voice-store.ts";
import { wavFile } from "../../src/lib/noticias/president.ts";

const RATE = 24000;
const store = admin.storage.from("news-press");
const pcm = (secs: number) => {
  const s = Int16Array.from({ length: secs * RATE }, (_, i) => Math.round(8000 * Math.sin(i / 30) * (0.6 + 0.4 * Math.sin(i / 2000))));
  return new Uint8Array(s.buffer);
};
const dir = `prueba-${randomUUID()}`;
const files: string[] = [];
const articles: string[] = [];
const put = async (path: string, body: Uint8Array, metadata?: Record<string, string>) => {
  files.push(path, path.replace(/\.wav$/, ".mp3"));
  ok(await store.upload(path, new Blob([body as BlobPart], { type: "audio/wav" }), { contentType: "audio/wav", metadata }));
  return store.getPublicUrl(path).data.publicUrl;
};
const exists = async (path: string) => !(await store.info(path)).error;

after(async () => {
  if (files.length) await store.remove(files);
  if (articles.length) await admin.from("news_articles").delete().in("id", articles);
});

describe("voces en MP3", () => {
  test("una voz nueva se guarda en MP3, con sus datos", async () => {
    files.push(`${dir}/nueva.mp3`, `${dir}/nueva.wav`);
    const saved = await saveVoice(`${dir}/nueva`, pcm(3), RATE, { metadata: (f) => ({ formato: f }) });
    assert.equal(saved?.path, `${dir}/nueva.mp3`);
    const res = await fetch(saved!.url);
    assert.equal(res.headers.get("content-type"), "audio/mpeg");
    assert.ok((await res.arrayBuffer()).byteLength < pcm(3).length / 5);
    assert.equal((await findVoice(`${dir}/nueva`))?.metadata.formato, "mp3");
  });

  test("las que había se convierten; la noticia apunta a la nueva y no cuenta como editada", async () => {
    const url = await put(`${dir}/cronica.wav`, wavFile(pcm(3), RATE));
    await put(`${dir}/previa.wav`, wavFile(pcm(2), RATE), { text: "Hola, equipo", cues: "[1]" });
    await put(`${dir}/rota.wav`, wavFile(pcm(2), RATE).slice(0, 50_000));
    await put(`${dir}/turno-1.wav`, wavFile(new Uint8Array(0), RATE));
    const now = new Date().toISOString();
    const a = ok(await admin.from("news_articles").insert({ kind: "comunicado", title: tag("Voz"), status: "published", published_at: now, press_audio_url: url })
      .select("id, updated_at").single()) as { id: string; updated_at: string };
    articles.push(a.id);

    // Recién subidas no se tocan: aún se pueden estar guardando
    assert.equal((await compressVoices()).done, 0);
    const r = await compressVoices({ minAgeMs: 0 });
    assert.equal(r.done, 2, JSON.stringify(r));
    assert.equal(r.kept, 1);
    assert.match(r.problems[0], /rota\.wav/);

    const b = ok(await admin.from("news_articles").select("press_audio_url, updated_at").eq("id", a.id).single()) as { press_audio_url: string; updated_at: string };
    assert.equal(b.press_audio_url, url.replace(/\.wav$/, ".mp3"));
    assert.equal(b.updated_at, a.updated_at);
    assert.equal((await fetch(b.press_audio_url)).status, 200);
    assert.equal(await exists(`${dir}/cronica.wav`), false);
    assert.deepEqual((await findVoice(`${dir}/previa`))?.metadata, { text: "Hola, equipo", cues: "[1]" });
    assert.ok(await exists(`${dir}/rota.wav`), "lo que no se entiende, se queda");
    assert.ok(await exists(`${dir}/turno-1.wav`));

    // Editar de verdad sí cambia la fecha
    ok(await admin.from("news_articles").update({ body: "Otro texto" }).eq("id", a.id));
    const c = ok(await admin.from("news_articles").select("updated_at").eq("id", a.id).single()) as { updated_at: string };
    assert.notEqual(c.updated_at, a.updated_at);
    // Repetirlo no hace nada
    assert.equal((await compressVoices({ minAgeMs: 0 })).done, 0);
  });
});
