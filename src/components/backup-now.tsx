"use client";
import { useState, useTransition } from "react";
import { Archive } from "lucide-react";
import type { BackupNowState } from "@/app/(app)/admin/copia/actions";
import { BoardMessage } from "@/components/board-message";

export function BackupNow({ action }: { action: () => Promise<BackupNowState> }) {
  const [pending, start] = useTransition();
  const [state, setState] = useState<BackupNowState>();
  return (
    <div>
      <button type="button" className="btn-dark" disabled={pending} onClick={() => start(async () => setState(await action()))}>
        <Archive size={16} /> {pending ? "Haciendo la copia…" : "Hacer copia ahora"}
      </button>
      {state?.ok && <BoardMessage className="mt-2">{state.ok}</BoardMessage>}
      {state?.error && <BoardMessage tone="error" className="mt-2">{state.error}</BoardMessage>}
    </div>
  );
}
