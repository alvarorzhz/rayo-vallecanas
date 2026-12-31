/**
 * 5.37.0 · Mensaje de WhatsApp para quien no tiene los avisos activados (Gestión → Avisos).
 * Sale del WhatsApp del gestor, con el texto ya escrito y el enlace a los pasos.
 */
export const PUSH_GUIDE_PATH = "/perfil/avisos";

export function pushWaText(fullName: string, site: string): string {
  const name = fullName.trim().split(/\s+/)[0];
  return [
    `¡Hola${name ? `, ${name}` : ""}! ⚡ No te están llegando los avisos del Rayo: la convocatoria, los cambios de hora, el resultado…`,
    "",
    `Actívalos desde el móvil, es un minuto: ${site}${PUSH_GUIDE_PATH}`,
    "",
    "📱 En iPhone, abre la app desde el escudo de tu pantalla de inicio. Si no lo tienes, en ese enlace te explica cómo ponerlo.",
  ].join("\n");
}

/** 5.48.0 · El mismo recado para el grupo del equipo, sin señalar a nadie: llega también a quien no abre la app. */
export function pushGroupWaText(site: string): string {
  return [
    "⚡ *Avisos del Rayo* ⚡",
    "",
    "A varios no os llegan los avisos de la app: la convocatoria, los cambios de hora, el resultado…",
    "",
    `Se activan en un minuto desde el móvil: ${site}${PUSH_GUIDE_PATH}`,
    "",
    "📱 En iPhone, abrid la app desde el escudo de la pantalla de inicio. Si no lo tenéis, en ese enlace se explica cómo ponerlo.",
    "",
    "Si no os acordáis de la contraseña, decídselo a un gestor.",
  ].join("\n");
}
