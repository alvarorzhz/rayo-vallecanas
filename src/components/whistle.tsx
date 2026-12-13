"use client";
import { useEffect } from "react";
import { whistle } from "@/lib/comun/haptics";

/** 4.55.0 · Suena (vibra) una vez cada vez que llega una confirmación nueva. No pinta nada. */
export function Whistle({ signal }: { signal: unknown }) {
  useEffect(() => {
    whistle();
  }, [signal]);
  return null;
}
