import Link from "next/link";
import { CLUB } from "@/lib/comun/club";
import { HostingProviders, PolicyShell, Rights, S } from "./policy-shell";

export const metadata = { title: "Política de privacidad de la web" };

/** Quien visita la web no tiene por qué conocer a ningún gestor: mientras no haya email del club, el Instagram oficial. */
const contacto = CLUB.contact
  ? <>escribiendo a <b>{CLUB.contact}</b></>
  : <>con un mensaje a nuestro <a className="font-semibold text-rojo" href={CLUB.instagram} target="_blank" rel="noopener">Instagram oficial</a> o,
      si has comprado lotería o una rifa, hablando con la persona que te la vendió</>;

/**
 * 5.24.0 · La política de la web: para gente de fuera (visitantes, lectores, compradores de lotería y rifas, patrocinadores).
 * La de los miembros del equipo está en ./equipo. Si cambia qué se guarda en la web o en una venta, se cambia aquí.
 */
export default function WebPrivacyPage() {
  return (
    <PolicyShell title="Política de privacidad" subtitle="Web, lotería y rifas"
      summary={<>puedes ver la web sin darnos ningún dato. Si nos escribes, usamos tus datos solo para contestarte y se borran a los 3 meses. Si compras lotería o una rifa, guardamos solo lo necesario para tu compra.
        No vendemos tus datos ni te mandamos publicidad.</>}
      back={{ href: "/club", label: "Volver a la web" }}>
      <p className="text-[15px] text-negro/80">¿Eres del equipo y usas la app? Lo tuyo está
        en <Link href="/privacidad/equipo" className="font-semibold text-rojo">Privacidad del equipo</Link>.</p>

      <S title="1. Quién es el responsable">
        <p>El responsable del tratamiento es el <b>{CLUB.name}</b>, {CLUB.description} de Salamanca. Puedes contactar con nosotros {contacto}.</p>
      </S>

      <S title="2. Si visitas la web">
        <p>Para ver los partidos, la clasificación, las noticias o la página de una rifa no hace falta registrarse ni dar ningún dato.</p>
        <p><b>Visitas:</b> contamos cuántas veces se abre cada página de la web y de las noticias, desde qué web se llega (por ejemplo,
          Google o Instagram) y si es un móvil o un ordenador. Son solo sumas por día: no guardamos la dirección IP ni nada que diga
          quién eres.</p>
      </S>

      <S title="3. Cookies" id="cookies">
        <p>Solo usamos cookies propias. Ninguna es de publicidad ni se comparte con nadie, y por eso no te pedimos permiso con un aviso:</p>
        <ul className="list-disc space-y-1 pl-5">
          <li><b>rv-visita:</b> solo dice «ya he entrado hoy», para no contar dos veces a la misma persona. Se borra a medianoche.</li>
          <li><b>Si entras en la app del equipo:</b> las que mantienen tu sesión abierta y <b>rv-app</b>, que recuerda durante unos 13 meses que
            en ese navegador se ha usado la app, para llevarte directo a la entrada.</li>
        </ul>
        <p>Puedes borrarlas cuando quieras desde los ajustes de tu navegador.</p>
      </S>

      <S title="4. Si compras lotería o una rifa" id="compras">
        <p><b>Qué guardamos:</b> nombre y apellidos, teléfono y/o email, los números o participaciones que compras, el importe, lo que has
          pagado y quién te lo vendió.</p>
        <p><b>Para qué:</b> registrar tu compra, enviarte el justificante, controlar los cobros y avisarte si te toca. Nada más: no te
          mandaremos otras comunicaciones del club.</p>
        <p><b>Quién lo ve:</b> los gestores del club y la persona que te lo vendió, que solo ve sus propias ventas. El resto del equipo no.</p>
        <p><b>Página pública de la rifa:</b> cualquiera puede ver qué números están vendidos, el número ganador y lo recaudado, pero nunca
          los nombres ni los teléfonos de los compradores. Para comprobar tu número hace falta la referencia de tu justificante. Cuando
          se entrega el premio, el club puede publicar una foto de la entrega.</p>
      </S>

      <S title="5. Si nos escribes desde «Juega con nosotros»" id="mensajes">
        <p><b>Qué guardamos:</b> tu nombre, el teléfono o el email que nos dejes y lo que nos cuentes: de qué juegas, tu equipo o tu negocio, y
          el mensaje. Para probar con el equipo hay que ser mayor de edad; si no lo eres, tiene que escribirnos tu madre, tu padre o tu tutor.</p>
        <p><b>Para qué:</b> contestarte, por WhatsApp, por teléfono o por email. Nada más.</p>
        <p><b>Quién lo ve:</b> los gestores del club que llevan los usuarios de la app. Les llega un aviso al móvil con tu nombre y lo que pides. El resto del equipo no lo ve.</p>
        <p><b>Contra los envíos masivos:</b> guardamos como mucho hasta el día siguiente una huella de tu conexión (no la dirección IP), solo para
          limitar cuántos mensajes seguidos se pueden mandar.</p>
      </S>

      <S title="6. Si sales en la web o en una noticia">
        <p>La portada de la web lleva una foto del equipo y el apodo, el dorsal y los goles de nuestro máximo goleador.</p>
        <p>Las noticias públicas de La Voz del Rayo pueden llevar el nombre deportivo, la foto y los datos del partido de nuestros jugadores,
          como cualquier crónica deportiva. La web y las noticias pueden aparecer en buscadores como Google. Si sales en una y no
          quieres, dínoslo y lo retiramos.</p>
      </S>

      <S title="7. Si eres patrocinador o colaboras con el club">
        <p>Guardamos el nombre, el teléfono y el email de la persona de contacto y lo acordado con el club, para llevar el patrocinio y sus
          cobros. Solo lo ven los gestores con permiso. En público solo sale el nombre y el logo del patrocinador y, si vende
          papeletas de una rifa, su nombre como punto de venta.</p>
      </S>

      <S title="8. Por qué podemos tratarlos (base jurídica)">
        <ul className="list-disc space-y-1 pl-5">
          <li><b>Compras de lotería y rifas:</b> es necesario para gestionar la compra que nos pides (art. 6.1.b RGPD).</li>
          <li><b>Mensajes desde la web:</b> contestar a lo que nos pides antes de llegar a un acuerdo (art. 6.1.b).</li>
          <li><b>Mensajes seguidos desde una conexión:</b> el interés legítimo en evitar envíos masivos (art. 6.1.f).</li>
          <li><b>Justificar las cuentas y evitar errores o fraudes:</b> el interés legítimo del club (art. 6.1.f).</li>
          <li><b>Patrocinios:</b> el acuerdo con el club y el interés legítimo en poder hablar con vosotros (art. 6.1.b y 6.1.f).</li>
          <li><b>Noticias e imágenes:</b> el interés legítimo del club en contar su actividad deportiva (art. 6.1.f). Puedes oponerte cuando quieras.</li>
          <li><b>Visitas a la web:</b> el interés legítimo del club en saber cuánto se visita (art. 6.1.f), con cifras anónimas.</li>
        </ul>
      </S>

      <S title="9. Con quién se comparten">
        <p>No cedemos tus datos a nadie. Usamos estos proveedores:</p>
        <ul className="list-disc space-y-1 pl-5">
          <HostingProviders />
          <li><b>WhatsApp</b>, si quien te vende te manda el justificante, o un gestor contesta a tu mensaje, desde su propio WhatsApp.</li>
        </ul>
        <p>Si sigues un enlace a Instagram o a otra web, allí valen sus propias normas de privacidad.</p>
      </S>

      <S title="10. Cuánto tiempo los guardamos">
        <p><b>Compras y patrocinios:</b> mientras dura la campaña o el acuerdo y, después, el tiempo necesario para justificar las cuentas del
          club y atender posibles reclamaciones (como máximo 6 años).</p>
        <p><b>Mensajes desde la web:</b> 3 meses como mucho, y después se borran solos. No van en las copias de seguridad.</p>
        <p><b>Cifras de visitas:</b> un año, y después se borran solas.</p>
        <p><b>Copias de seguridad:</b> se hace una cada lunes, en un almacén privado de Frankfurt, y se conservan las 8 últimas (unos dos meses).</p>
      </S>

      <Rights title="11. Tus derechos" contact={contacto} />

      <S title="12. Seguridad">
        <p>Las comunicaciones van cifradas (HTTPS). Los datos de las compras no están en la parte pública de la web: solo se ven entrando en la app con
          usuario y contraseña, y cada persona ve solo lo que le corresponde.</p>
      </S>
    </PolicyShell>
  );
}
