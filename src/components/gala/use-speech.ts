"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { splitSentences, type PressCues } from "@/lib/noticias/president";

export type SpeechText = { text: string; audioUrl: string | null; cues: PressCues | null };

/**
 * 5.4.0 · Don Rayo habla en la gala: con la voz grabada o, si no la hay, con la del propio móvil, frase a frase.
 * Un único <audio> para toda la gala: en el iPhone solo suena sin tocar el que ya sonó con un toque.
 */
export function useSpeech(muted: boolean) {
  const audio = useRef<HTMLAudioElement | null>(null);
  const turn = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const mutedRef = useRef(muted);
  const [line, setLine] = useState(-1);
  const [talking, setTalking] = useState(false);

  const stop = useCallback(() => {
    turn.current++;
    clearTimeout(timer.current);
    audio.current?.pause();
    try { window.speechSynthesis?.cancel(); } catch { /* sin voz en este móvil */ }
    setTalking(false);
    setLine(-1);
  }, []);

  const play = useCallback((s: SpeechText) => {
    stop();
    const me = turn.current;
    const sentences = splitSentences(s.text);
    const end = () => { if (me === turn.current) { setTalking(false); setLine(-1); } };
    const phone = () => {
      const synth = window.speechSynthesis as SpeechSynthesis | undefined;
      let i = 0;
      const next = () => {
        if (me !== turn.current) return;
        if (i >= sentences.length) return end();
        const k = i++;
        setLine(k);
        const read = 700 + sentences[k].length * 60;
        if (!synth || mutedRef.current) { timer.current = setTimeout(next, read); return; }
        let done = false;
        const go = () => { if (!done) { done = true; clearTimeout(timer.current); timer.current = setTimeout(next, 250); } };
        const u = new SpeechSynthesisUtterance(sentences[k]);
        u.lang = "es-ES";
        const voice = synth.getVoices().filter((v) => v.lang?.toLowerCase().startsWith("es"))
          .sort((a, b) => Number(b.lang.toLowerCase() === "es-es") - Number(a.lang.toLowerCase() === "es-es"))[0];
        if (voice) u.voice = voice;
        u.pitch = 0.8;
        u.onend = go;
        u.onerror = go;
        // Hay móviles que nunca avisan de que han terminado: la gala no se queda parada
        timer.current = setTimeout(go, read * 2 + 2000);
        synth.speak(u);
      };
      next();
    };
    setTalking(true);
    if (!s.audioUrl || !s.cues) return phone();
    const a = (audio.current ??= new Audio());
    const cues = s.cues.cues;
    a.src = s.audioUrl;
    a.muted = mutedRef.current;
    a.ontimeupdate = () => {
      if (me !== turn.current) return;
      const t = a.currentTime;
      setLine(cues.findIndex((c, k) => t >= c.start - 0.1 && t < (cues[k + 1]?.start ?? c.end + 0.6)));
    };
    a.onended = end;
    a.play().catch(() => { if (me === turn.current) phone(); });
  }, [stop]);

  useEffect(() => {
    mutedRef.current = muted;
    if (audio.current) audio.current.muted = muted;
    // Si hablaba el móvil, al callarlo se sigue con los subtítulos (su aviso de «terminado» pasa a la frase siguiente)
    if (muted) try { window.speechSynthesis?.cancel(); } catch { /* nada */ }
  }, [muted]);
  useEffect(() => stop, [stop]);

  return { play, stop, line, talking };
}
