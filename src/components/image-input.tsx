"use client";
import { useState } from "react";
import { fitImage } from "@/lib/comun/shrink-image";

/**
 * 5.28.0 · Elegir un logo o un escudo para mandarlo con su formulario. Si pesa más de lo que admite el envío (1 MB, y
 * si se pasa sale la pantalla de fallo), se reduce aquí mismo y es la copia pequeña la que se manda.
 */
export function ImageInput({ id, name, accept, onPick }: { id: string; name: string; accept: string; onPick: (f: File | null) => void }) {
  const [note, setNote] = useState<{ text: string; error?: boolean }>();

  async function pick(e: React.ChangeEvent<HTMLInputElement>) {
    const input = e.currentTarget;
    const file = input.files?.[0] ?? null;
    setNote(undefined);
    input.setCustomValidity("");
    if (!file) return onPick(null);
    // Mientras se reduce no se puede enviar: iría la imagen grande
    input.setCustomValidity("Espera un momento: se está preparando la imagen.");
    const small = await fitImage(file);
    if (input.files?.[0] !== file) return; // ha elegido otra mientras tanto
    input.setCustomValidity("");
    if (!small) {
      input.value = "";
      setNote({ text: "No se ha podido leer esa imagen. Prueba con otra, en PNG o JPG.", error: true });
      return onPick(null);
    }
    if (small !== file) {
      const box = new DataTransfer();
      box.items.add(small);
      input.files = box.files;
      setNote({ text: "Pesaba mucho, así que la hemos reducido. Se verá igual de bien." });
    }
    onPick(small);
  }

  return (
    <>
      <input id={id} name={name} type="file" accept={accept} onChange={pick} aria-describedby={note ? `${id}-nota` : undefined}
        className="block w-full text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-negro file:px-3 file:py-1.5 file:text-sm file:font-bold file:text-white" />
      {note && <p id={`${id}-nota`} role={note.error ? "alert" : "status"} className={`mt-1 text-xs ${note.error ? "font-bold text-rojo" : "text-negro/65"}`}>{note.text}</p>}
    </>
  );
}
