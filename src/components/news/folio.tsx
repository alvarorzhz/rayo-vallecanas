"use client";
import { Fragment, useEffect, useImperativeHandle, useLayoutEffect, useRef, type Ref } from "react";
import { flushSync } from "react-dom";
import { ArrowDown, ArrowUp, Trash2 } from "lucide-react";
import { inline } from "@/lib/noticias/news";
import { autoFormat, blockId, nextType, pasteLines, textBlock, withTail, type EditorBlock, type TextType } from "@/lib/noticias/news-blocks";

/**
 * 5.23.0 · El texto de la noticia, escrito directamente sobre el papel: cada párrafo, ladillo, cita, pregunta o foto es
 * un trozo que se ve como saldrá publicado. Cada trozo de texto es su propio campo editable (no uno grande): así el
 * iPhone solo tiene que hacer lo que sabe hacer (escribir, corregir, dictar, negrita) y partir o juntar párrafos lo
 * hace la app. Lo que se guarda sigue siendo el texto de siempre (lib/noticias/news-blocks.ts).
 */
export type FolioApi = {
  /** Convierte el párrafo donde se está escribiendo (o abre uno nuevo al final); si ya era eso, vuelve a párrafo. */
  toggle: (t: TextType) => void;
  bold: () => void;
  insertPhoto: (url: string) => void;
  focusEnd: () => void;
};

const LINE_CLASS: Record<TextType, string> = { p: "folio-p", h: "folio-h", quote: "folio-cita", q: "folio-q", a: "folio-a", key: "folio-clave" };
const PLACEHOLDER: Record<TextType, string> = { p: "Sigue escribiendo…", h: "Ladillo", quote: "Una frase para destacar", q: "La pregunta", a: "La respuesta", key: "Titular corto: una frase que lo explica" };
const LABEL: Record<TextType, string> = { p: "Párrafo", h: "Ladillo", quote: "Cita", q: "Pregunta", a: "Respuesta", key: "Clave" };

// ------------------------------------------------------------------ Del texto al campo editable y vuelta
const escape = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const toHtml = (text: string) => inline(text).map((x) => (x.bold ? `<b>${escape(x.text)}</b>` : escape(x.text))).join("");

/** Lo escrito en el campo, con la negrita como **así** y un salto de línea donde el navegador haya metido uno. */
function readText(root: Node): string {
  const runs: { text: string; bold: boolean }[] = [];
  const add = (text: string, bold: boolean) => {
    if (!text) return;
    const last = runs[runs.length - 1];
    if (last && last.bold === bold) last.text += text;
    else runs.push({ text, bold });
  };
  const walk = (n: Node, bold: boolean) => {
    for (const c of n.childNodes) {
      if (c.nodeType === Node.TEXT_NODE) add((c.nodeValue ?? "").replace(/\u00a0/g, " ").replace(/\u200b/g, ""), bold);
      else if (c instanceof HTMLBRElement) { if (c.nextSibling || c.parentNode !== root) add("\n", bold); }
      else if (c instanceof HTMLElement) {
        if (/^(DIV|P)$/.test(c.tagName) && runs.length) add("\n", bold);
        const w = c.style.fontWeight;
        walk(c, w ? w === "bold" || Number(w) >= 600 : bold || /^(B|STRONG)$/.test(c.tagName));
      }
    }
  };
  walk(root, false);
  return runs.map((r) => (r.bold && r.text.trim() && !r.text.includes("*") ? `**${r.text}**` : r.text)).join("");
}

function setCaret(el: HTMLElement, at: number | "end") {
  const sel = getSelection();
  if (!sel) return;
  const range = document.createRange();
  range.selectNodeContents(el);
  if (at === "end") range.collapse(false);
  else {
    let left = at;
    const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let node = walk.nextNode();
    while (node && left > (node.nodeValue?.length ?? 0)) { left -= node.nodeValue?.length ?? 0; node = walk.nextNode(); }
    if (node) range.setStart(node, left);
    range.collapse(true);
  }
  sel.removeAllRanges();
  sel.addRange(range);
}

/** Lo que hay a cada lado del cursor (si había algo seleccionado, se quita). No toca el campo. */
function aroundCaret(el: HTMLElement): { before: string; after: string } {
  const sel = getSelection();
  if (!sel?.rangeCount || !el.contains(sel.getRangeAt(0).startContainer)) return { before: readText(el), after: "" };
  const r = sel.getRangeAt(0);
  const a = document.createRange();
  a.selectNodeContents(el);
  a.setEnd(r.startContainer, r.startOffset);
  const b = document.createRange();
  b.selectNodeContents(el);
  b.setStart(r.endContainer, r.endOffset);
  return { before: readText(a.cloneContents()), after: readText(b.cloneContents()) };
}

function atEdge(el: HTMLElement, side: "start" | "end"): boolean {
  const sel = getSelection();
  if (!sel?.rangeCount || !sel.isCollapsed) return false;
  const { before, after } = aroundCaret(el);
  return !(side === "start" ? before : after);
}

/** ¿Está el cursor en la primera (o última) línea del párrafo? */
function onEdgeLine(el: HTMLElement, side: "start" | "end"): boolean {
  if (atEdge(el, side)) return true;
  const sel = getSelection();
  if (!sel?.rangeCount || !sel.isCollapsed) return false;
  const c = sel.getRangeAt(0).getBoundingClientRect();
  if (!c.height) return false;
  const text = document.createRange();
  text.selectNodeContents(el);
  const box = text.getBoundingClientRect();
  return side === "start" ? c.top - box.top < c.height * 0.6 : box.bottom - c.bottom < c.height * 0.6;
}

// ------------------------------------------------------------------ Un trozo de texto
type LineHandlers = {
  input: (el: HTMLElement) => void;
  enter: (el: HTMLElement) => void;
  back: () => void;
  paste: (el: HTMLElement, text: string) => void;
  move: (dir: -1 | 1) => boolean;
  focus: () => void;
};

function Line({ b, placeholder, label, on }: { b: Extract<EditorBlock, { t: TextType }>; placeholder: string; label: string; on: LineHandlers }) {
  const ref = useRef<HTMLDivElement>(null);
  const handlers = useRef(on);
  useLayoutEffect(() => { handlers.current = on; });

  // Solo se reescribe el campo si el texto ha cambiado desde fuera (IA, deshacer, partir…): si no, saltaría el cursor
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (readText(el) !== b.text) el.innerHTML = toHtml(b.text);
    el.dataset.vacio = b.text ? "" : "1";
  }, [b.text]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    // El Intro del teclado del móvil (y el de verdad) llega por aquí en todos los navegadores
    const before = (e: InputEvent) => {
      if (e.inputType === "insertParagraph" || e.inputType === "insertLineBreak") {
        e.preventDefault();
        handlers.current.enter(el);
      } else if (/^format(?!Bold)/.test(e.inputType)) e.preventDefault(); // ni cursiva ni subrayado: no existen en la noticia
    };
    el.addEventListener("beforeinput", before);
    return () => el.removeEventListener("beforeinput", before);
  }, []);

  return (
    <div ref={ref} contentEditable suppressContentEditableWarning role="textbox" aria-multiline="true" aria-label={label} data-bloque={b.id} data-placeholder={placeholder}
      spellCheck autoCapitalize="sentences" className={`folio-linea ${LINE_CLASS[b.t]}`}
      onFocus={() => on.focus()}
      onInput={(e) => on.input(e.currentTarget)}
      onDrop={(e) => e.preventDefault()}
      onPaste={(e) => { e.preventDefault(); on.paste(e.currentTarget, e.clipboardData.getData("text/plain")); }}
      onKeyDown={(e) => {
        if (e.nativeEvent.isComposing || e.shiftKey || e.metaKey || e.ctrlKey || e.altKey) return;
        const el = e.currentTarget;
        if (e.key === "Backspace" && atEdge(el, "start")) { e.preventDefault(); on.back(); }
        else if (e.key === "ArrowUp" && onEdgeLine(el, "start") && on.move(-1)) e.preventDefault();
        else if (e.key === "ArrowDown" && onEdgeLine(el, "end") && on.move(1)) e.preventDefault();
        else if (e.key === "ArrowLeft" && atEdge(el, "start") && on.move(-1)) e.preventDefault();
        else if (e.key === "ArrowRight" && atEdge(el, "end") && on.move(1)) e.preventDefault();
      }} />
  );
}

// ------------------------------------------------------------------ El folio
export function Folio({ api, blocks, onChange, interview, voices }: { api: Ref<FolioApi>; blocks: EditorBlock[]; onChange: (b: EditorBlock[]) => void; interview: boolean; /** Nombres que se ofrecen al poner de quién es una cita. */ voices: string[] }) {
  const root = useRef<HTMLDivElement>(null);
  const last = useRef<string | null>(null);
  const elOf = (id: string | null | undefined) => (id ? root.current?.querySelector<HTMLElement>(`[data-bloque="${id}"]`) ?? null : null);
  const commit = (next: EditorBlock[]) => flushSync(() => onChange(withTail(next)));
  const focus = (id: string, at: number | "end") => {
    const el = elOf(id);
    if (!el) return;
    el.focus();
    setCaret(el, at);
  };
  const swap = (i: number, ...by: EditorBlock[]) => [...blocks.slice(0, i), ...by, ...blocks.slice(i + 1)];
  const current = () => blocks.findIndex((b) => b.id === last.current && b.t !== "img");

  useImperativeHandle(api, () => ({
    toggle: (t) => {
      const i = current();
      if (i < 0) {
        const tail = blocks[blocks.length - 1];
        const b = textBlock(t);
        commit(tail && tail.t !== "img" && !tail.text.trim() ? swap(blocks.length - 1, b) : [...blocks, b]);
        return focus(b.id, "end");
      }
      const b = blocks[i];
      const to = b.t === t ? "p" : t;
      const { before } = elOf(b.id) ? aroundCaret(elOf(b.id)!) : { before: b.text };
      commit(swap(i, { ...b, t: to, text: to === "p" || to === "a" ? b.text : b.text.replace(/\*\*/g, "") } as EditorBlock));
      focus(b.id, before.replace(/\*\*/g, "").length);
    },
    bold: () => {
      const i = current();
      const b = blocks[i];
      if (!b || (b.t !== "p" && b.t !== "a")) return;
      const el = elOf(b.id);
      if (el && document.activeElement !== el) focus(b.id, "end");
      document.execCommand("bold");
    },
    insertPhoto: (url) => {
      const photo: EditorBlock = { id: blockId(), t: "img", url, text: "" };
      const i = current();
      if (i < 0) return commit([...blocks.filter((b, j) => j < blocks.length - 1 || b.t === "img" || b.text.trim()), photo]);
      // Detrás del párrafo donde se estaba escribiendo (o en su sitio, si estaba vacío)
      const empty = blocks[i].t !== "img" && !blocks[i].text.trim();
      commit(empty ? swap(i, photo) : swap(i, blocks[i], photo));
    },
    focusEnd: () => {
      const tail = [...blocks].reverse().find((b) => b.t !== "img");
      if (tail) focus(tail.id, "end");
    },
  }));

  const handlers = (i: number): LineHandlers => {
    const b = blocks[i] as Extract<EditorBlock, { t: TextType }>;
    const put = (parts: EditorBlock[], id: string, at: number | "end") => { commit(swap(i, ...parts)); focus(id, at); };
    return {
      focus: () => { last.current = b.id; },
      input: (el) => {
        const text = readText(el);
        // Dictado o teclados que meten el salto de línea por su cuenta
        if (text.includes("\n")) {
          const parts = pasteLines(b.t, "", text, "").filter((x, j, all) => j < all.length - 1 || x.t === "img" || x.text || all.length === 1);
          if (/\n\s*$/.test(text)) parts.push(textBlock(nextType(b.t)));
          const end = parts[parts.length - 1] ?? textBlock();
          return put(parts.length ? parts : [end], end.id, "end");
        }
        const f = b.t === "p" ? autoFormat(text, interview) : null;
        if (f) return put([{ id: b.id, t: f.t, text: f.text }], b.id, 0);
        el.dataset.vacio = text ? "" : "1";
        onChange(swap(i, { ...b, text }));
      },
      enter: (el) => {
        const { before, after } = aroundCaret(el);
        // Intro en un ladillo, cita o pregunta sin nada: vuelve a ser un párrafo
        if (!before.trim() && !after.trim() && b.t !== "p") return put([{ ...b, t: "p", text: "" }], b.id, 0);
        const next = textBlock(after.trim() && b.t === "a" ? "a" : nextType(b.t), after.trimStart());
        put([{ ...b, text: before }, next], next.id, 0);
      },
      back: () => {
        if (b.t !== "p") { commit(swap(i, { ...b, t: "p" })); return focus(b.id, 0); }
        const prev = blocks[i - 1];
        if (!prev) return;
        if (prev.t === "img") {
          // Encima hay una foto: no se borra sin querer; solo desaparece el párrafo si está vacío y hay otro sitio donde escribir
          const up = blocks.slice(0, i).reverse().find((x) => x.t !== "img");
          if (!b.text.trim() && i < blocks.length - 1 && up) { focus(up.id, "end"); commit(blocks.filter((x) => x.id !== b.id)); }
          return;
        }
        const at = prev.text.replace(/\*\*/g, "").length;
        // Primero el foco al de arriba: si se quita antes el campo donde se escribe, el iPhone cierra el teclado
        focus(prev.id, "end");
        commit(blocks.filter((x) => x.id !== b.id).map((x) => (x.id === prev.id ? { ...prev, text: prev.text + b.text } : x)));
        focus(prev.id, at);
      },
      paste: (el, raw) => {
        const text = raw.replace(/\u00a0/g, " ");
        if (!/\n/.test(text.trim())) { document.execCommand("insertText", false, text.trim() === text ? text : text.replace(/\s*\n\s*/g, " ")); return; }
        const { before, after } = aroundCaret(el);
        const parts = pasteLines(b.t, before, text, after);
        const end = parts[parts.length - 1];
        put(parts, end.id, end.t === "img" ? 0 : Math.max(0, end.text.replace(/\*\*/g, "").length - after.replace(/\*\*/g, "").length));
      },
      move: (dir) => {
        for (let j = i + dir; j >= 0 && j < blocks.length; j += dir) {
          if (blocks[j].t === "img") continue;
          focus(blocks[j].id, dir < 0 ? "end" : 0);
          return true;
        }
        return false;
      },
    };
  };

  const shift = (i: number, dir: -1 | 1) => {
    const next = [...blocks];
    [next[i], next[i + dir]] = [next[i + dir], next[i]];
    onChange(withTail(next));
  };

  const only = blocks.length === 1;
  return (
    <div ref={root} className="folio">
      {blocks.map((b, i) => b.t === "img" ? (
        <figure key={b.id} className="folio-foto">
          <div className="news-photo relative">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={b.url} alt={b.text || "Foto de la noticia"} className="block h-auto w-full" />
            <div className="absolute right-2 top-2 flex gap-1.5">
              <PhotoButton label="Subir la foto" onClick={() => shift(i, -1)} disabled={i === 0}><ArrowUp size={18} /></PhotoButton>
              <PhotoButton label="Bajar la foto" onClick={() => shift(i, 1)} disabled={i >= blocks.length - 2}><ArrowDown size={18} /></PhotoButton>
              <PhotoButton label="Quitar la foto" onClick={() => onChange(withTail(blocks.filter((x) => x.id !== b.id)))}><Trash2 size={17} /></PhotoButton>
            </div>
          </div>
          <input value={b.text} maxLength={140} onChange={(e) => onChange(swap(i, { ...b, text: e.target.value.replace(/[[\]]/g, "") }))} aria-label="Pie de foto" placeholder="Pie de foto" className="folio-campo news-caption mt-1.5 border-b border-[#141210]/15 pb-1" />
        </figure>
      ) : (
        <Fragment key={b.id}>
          <Line b={b} on={handlers(i)} label={LABEL[b.t]}
            placeholder={only && b.t === "p" ? "Escribe aquí. Con Intro empiezas otro párrafo." : PLACEHOLDER[b.t]} />
          {b.t === "quote" && (
            <input value={b.by ?? ""} maxLength={40} list="voces" autoCapitalize="words" autoComplete="off" aria-label="Quién lo dice" placeholder="¿Quién lo dice?"
              onChange={(e) => onChange(swap(i, { ...b, by: e.target.value }))} className="folio-campo folio-voz" />
          )}
        </Fragment>
      ))}
      <datalist id="voces">{voices.map((v) => <option key={v} value={v} />)}</datalist>
    </div>
  );
}

function PhotoButton({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: React.ReactNode }) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick} disabled={disabled} className="grid h-10 w-10 place-items-center rounded-full bg-negro/75 text-white hover:bg-negro disabled:opacity-35">{children}</button>
  );
}

/** Titular, antetítulo y entradilla: campos sin caja, con la letra del periódico, que crecen con el texto. */
export function PaperField({ value, onChange, label, placeholder, maxLength, className, id }: {
  value: string; onChange: (v: string) => void; label: string; placeholder: string; maxLength: number; className: string; id: string;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fit = () => { el.style.height = "0"; el.style.height = `${el.scrollHeight}px`; };
    fit();
    // Al llegar las letras del periódico o girar el móvil cambia el alto
    void document.fonts?.ready.then(fit);
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, [value]);
  const left = maxLength - value.length;
  return (
    <div>
      <textarea ref={ref} id={id} rows={1} value={value} maxLength={maxLength} aria-label={label} placeholder={placeholder}
        onChange={(e) => onChange(e.target.value.replace(/\s*\n+\s*/g, " "))} onKeyDown={(e) => { if (e.key === "Enter" && !e.nativeEvent.isComposing) { e.preventDefault(); nextField(e.currentTarget); } }}
        className={`folio-campo block resize-none overflow-hidden ${className}`} />
      {left <= 20 && <p className="text-right text-xs text-negro/60">{left === 0 ? "No caben más letras" : `Quedan ${left} letras`}</p>}
    </div>
  );
}

/** Con Intro se pasa al campo siguiente: antetítulo, titular, entradilla y texto. */
function nextField(el: HTMLElement) {
  const all = [...(el.closest("[data-folio]")?.querySelectorAll<HTMLElement>("textarea.folio-campo, .folio-linea") ?? [])];
  const next = all[all.indexOf(el) + 1];
  next?.focus();
  if (next?.isContentEditable) setCaret(next, "end");
}
