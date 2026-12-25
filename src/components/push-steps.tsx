import { Share, SquarePlus } from "lucide-react";

/** Pasos para poder activar los avisos. Van sobre fondo negro: la pantalla de avisos y Mi perfil → Avisos. */
export function IosSteps() {
  return (
    <ol className="space-y-2.5 rounded-2xl bg-white/5 p-3 text-sm ring-1 ring-white/10">
      <li className="text-xs font-bold uppercase tracking-wider text-dorado">En iPhone y iPad, primero instala la app</li>
      <li className="flex gap-2"><b className="sport w-5 shrink-0 text-dorado">1</b><span>Pulsa <Share size={16} className="inline align-[-2px]" aria-hidden /> <b>Compartir</b>. Si no lo ves, está dentro del botón <b>···</b></span></li>
      <li className="flex gap-2"><b className="sport w-5 shrink-0 text-dorado">2</b><span>Baja y elige <SquarePlus size={16} className="inline align-[-2px]" aria-hidden /> <b>Añadir a pantalla de inicio</b></span></li>
      <li className="flex gap-2"><b className="sport w-5 shrink-0 text-dorado">3</b><span>Abre la app desde el escudo, entra y activa los avisos</span></li>
      <li className="text-white/60">¿Ya tienes el escudo en el móvil? Ábrela desde ahí y ve directo al paso 3.</li>
    </ol>
  );
}

export function DeniedSteps({ ios }: { ios: boolean }) {
  return (
    <div className="space-y-2 rounded-2xl bg-white/5 p-3 text-sm ring-1 ring-white/10">
      {ios ? (
        <p><b>iPhone y iPad:</b> Ajustes → Notificaciones → Rayo Vallecañas → activa <b>Permitir notificaciones</b>.</p>
      ) : (
        <>
          <p><b>Android:</b> mantén pulsado el icono de la app → <b>Información de la app</b> → <b>Notificaciones</b> → actívalas.</p>
          <p><b>En el navegador:</b> toca el candado junto a la dirección → <b>Permisos</b> → <b>Notificaciones</b> → Permitir.</p>
        </>
      )}
      <p className="text-white/60">Luego vuelve a abrir la app y listo.</p>
    </div>
  );
}
