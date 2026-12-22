"use client";
import { useRef, useState, useTransition } from "react";
import { Camera, CircleCheck, Undo2, X } from "lucide-react";
import type { ActionState } from "@/app/(app)/loteria/actions";
import { FormMessage } from "@/components/form-message";
import { askConfirm } from "@/components/confirm-dialog";
import { createClient } from "@/lib/supabase/client";
import { shrinkImage } from "@/lib/comun/shrink-image";
import { fecha } from "@/lib/comun/format";

type Props = {
  campaignId: string;
  deliveredAt: string | null;
  photoUrl: string | null;
  mark: (photoUrl: string | null) => Promise<ActionState>;
  undo: () => Promise<ActionState>;
};

/** Sube la foto de la entrega a su carpeta de la rifa (cajón público raffle-photos). */
async function upload(campaignId: string, file: File): Promise<string> {
  const f = await shrinkImage(file);
  if (!["image/jpeg", "image/png", "image/webp"].includes(f.type)) throw new Error("La foto tiene que ser JPG, PNG o WebP");
  if (f.size > 3 * 1024 * 1024) throw new Error("La foto pesa más de 3 MB");
  const ext = f.type === "image/png" ? "png" : f.type === "image/webp" ? "webp" : "jpg";
  const path = `${campaignId}/${crypto.randomUUID()}.${ext}`;
  const sb = await createClient();
  const { error } = await sb.storage.from("raffle-photos").upload(path, f, { contentType: f.type, cacheControl: "31536000" });
  if (error) throw new Error("No se ha podido subir la foto");
  return sb.storage.from("raffle-photos").getPublicUrl(path).data.publicUrl;
}

/**
 * 4.51.0 · «Premio entregado»: con una foto de la entrega (opcional) que sale en la página pública
 * de la rifa. Da confianza a quien compró: el premio llegó de verdad.
 */
export function PrizeDelivery({ campaignId, deliveredAt, photoUrl, mark, undo }: Props) {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [state, setState] = useState<ActionState>();
  const [pending, start] = useTransition();
  const input = useRef<HTMLInputElement>(null);

  if (deliveredAt) {
    return (
      <div className="flex w-full flex-wrap items-center gap-3 rounded-xl bg-green-50 p-3 ring-1 ring-green-600/15">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {photoUrl && <img src={photoUrl} alt="Entrega del premio" className="h-16 w-16 rounded-lg object-cover" />}
        <p className="min-w-0 flex-1 text-sm text-green-900">
          <CircleCheck size={16} className="mr-1 inline" aria-hidden /> <b>Premio entregado</b> el {fecha(deliveredAt)}.
          <span className="block text-xs text-green-900/70">{photoUrl ? "La foto sale en la página pública de la rifa." : "Sale en la página pública de la rifa."}</span>
        </p>
        <button type="button" className="btn-ghost text-sm" disabled={pending}
          onClick={async () => {
            if (!(await askConfirm("¿Quitar «Premio entregado»? También se borra la foto.", { ok: "Quitar" }))) return;
            start(async () => setState(await undo()));
          }}>
          <Undo2 size={15} /> Deshacer
        </button>
        <FormMessage state={state?.error ? state : undefined} />
      </div>
    );
  }

  const pick = (f: File | null) => {
    if (preview) URL.revokeObjectURL(preview);
    setFile(f);
    setPreview(f ? URL.createObjectURL(f) : null);
  };

  return (
    <div className="w-full rounded-xl bg-gris p-3">
      <p className="text-sm font-bold">¿Ya habéis entregado el premio?</p>
      <p className="text-xs text-negro/65">Márcalo y, si el ganador está de acuerdo, añade una foto de la entrega: sale en la página pública de la rifa.</p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => pick(e.target.files?.[0] ?? null)} />
        {preview ? (
          <span className="relative">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={preview} alt="Foto elegida" className="h-14 w-14 rounded-lg object-cover" />
            <button type="button" onClick={() => { pick(null); if (input.current) input.current.value = ""; }} aria-label="Quitar la foto"
              className="absolute -right-2 -top-2 rounded-full bg-negro p-0.5 text-white"><X size={14} /></button>
          </span>
        ) : (
          <button type="button" className="btn-ghost text-sm" onClick={() => input.current?.click()}><Camera size={15} /> Añadir foto</button>
        )}
        <button type="button" className="btn-dark text-sm" disabled={pending}
          onClick={() => start(async () => {
            try {
              const url = file ? await upload(campaignId, file) : null;
              setState(await mark(url));
            } catch (e) {
              setState({ error: e instanceof Error ? e.message : "No se ha podido guardar" });
            }
          })}>
          <CircleCheck size={15} /> {pending ? "Guardando…" : "Premio entregado"}
        </button>
      </div>
      <div className="mt-2"><FormMessage state={state} /></div>
    </div>
  );
}
