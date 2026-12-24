"use client";
import { useEffect } from "react";
import { whistle } from "@/lib/comun/haptics";

/** Confirmaciones que ya han sonado: el formulario se monta de nuevo al guardar (keep-form.tsx) y sonaría dos veces. */
const heard = new WeakSet<object>();

/** 4.55.0 · Suena (vibra) una vez cada vez que llega una confirmación nueva. No pinta nada. */
export function Whistle({ signal }: { signal: object }) {
  useEffect(() => {
    if (heard.has(signal)) return;
    heard.add(signal);
    whistle();
  }, [signal]);
  return null;
}
