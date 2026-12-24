import Link from "next/link";
import { CLUB } from "@/lib/comun/club";

export const metadata = { title: "Protección de datos" };

const contacto = CLUB.contact
  ? <>escribiendo a <b>{CLUB.contact}</b> o hablando con cualquier gestor del club</>
  : <>hablando con cualquier gestor o con la persona que te vendió la lotería o la rifa</>;

function S({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2">
      <h2 className="sport text-xl font-black text-negro">{title}</h2>
      <div className="space-y-2 text-[15px] leading-relaxed text-negro/80">{children}</div>
    </section>
  );
}

export default function PrivacyPage() {
  return (
    <main className="min-h-dvh bg-gris">
      <header className="franja bg-negro px-4 pb-6 pt-[calc(env(safe-area-inset-top)+1.5rem)] text-white">
        <div className="mx-auto flex max-w-3xl items-center gap-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/escudo.png" alt="" width={48} height={57} className="relative drop-shadow" />
          <div className="relative">
            <h1 className="sport text-3xl font-black">Protección de datos</h1>
            <p className="text-sm text-dorado">Cómo trata el {CLUB.name} tus datos personales</p>
          </div>
        </div>
      </header>
      <article className="mx-auto max-w-3xl space-y-8 px-4 py-8">
        <p className="rounded-2xl bg-white p-4 text-[15px] ring-1 ring-black/5">
          <b>En resumen:</b> solo guardamos los datos necesarios para organizar el equipo y las ventas de lotería y rifas.
          No los vendemos ni los cedemos a nadie, y no te enviaremos publicidad si no lo has aceptado expresamente.
        </p>

        <S title="1. Quién es el responsable">
          <p>El responsable del tratamiento es el <b>{CLUB.name}</b>, {CLUB.description}. Puedes contactar con nosotros {contacto}.</p>
        </S>

        <S title="2. Qué datos tratamos y para qué">
          <p><b>Si compras lotería o una rifa:</b> nombre y apellidos, teléfono y/o email, los números o participaciones que compras,
            el importe, lo que has pagado y quién te lo vendió. Los usamos para registrar tu compra, enviarte el justificante,
            controlar los cobros y avisarte si te toca.</p>
          <p><b>Si eres jugador o miembro del club y usas la app:</b> nombre, email, teléfono, tu foto de perfil si la subes, tu perfil
            y permisos, las ventas que registras y un registro de las operaciones importantes que haces (auditoría). Los usamos para
            darte acceso, organizar el equipo y llevar unas cuentas claras.</p>
          <p><b>Si estás en la plantilla:</b> nombre y apellidos, foto, dorsal, posición, estado (activo, lesionado o de baja),
            pierna y altura, y las temporadas en el club. Además, solo para los gestores y para ti: fecha de nacimiento, teléfono,
            email, un contacto de emergencia, observaciones deportivas o internas y los documentos que se suban a tu ficha (DNI,
            ficha federativa, certificado médico, autorizaciones o seguro), que se guardan en un almacén privado. Los usamos para
            organizar el equipo, tramitar las fichas y poder avisar a alguien si te pasa algo en un partido o entrenamiento. Si pagas
            una cuota, el pago queda apuntado en las cuentas del club con tu nombre. No guardamos tu dirección.</p>
          <p><b>Partidos:</b> tus respuestas a las convocatorias, los goles, asistencias, tarjetas y minutos que se apuntan en el acta
            (también en directo, si se lleva el acta en vivo), tu resultado en la porra, tus votos al MVP y las notas que pones a tus
            compañeros. El voto del MVP y las notas son secretos: nadie ve quién votó a quién ni quién puso cada nota, solo el ganador
            y la nota media. En la gala de fin de año (Rayos de Oro) se dice quién participa más en la app y quién pone de media las
            notas más altas y las más bajas, con esa media, pero nunca qué nota puso a nadie. Tus votos y frases de la gala son secretos:
            la frase puede leerse, sin tu nombre. Con todo ello se calculan las estadísticas, los logros y el resumen de temporada de cada jugador.</p>
          <p><b>Cumpleaños:</b> el día de tu cumpleaños el equipo ve una tarjeta para felicitarte y recibe un aviso (y la víspera, otro
            que avisa de que mañana es tu cumple). Solo se enseñan el día y el mes, nunca el año ni tu edad. Guardamos quién te ha
            felicitado y las dedicatorias que te escriben: las dedicatorias las ve el equipo ese día, y la lista de quién te ha
            felicitado solo la ves tú. Don Rayo, el presidente de broma, te graba una felicitación con la IA a partir de tu apodo y tus
            números de la temporada.</p>
          <p><b>La Voz del Rayo:</b> las noticias del club pueden llevar tu nombre deportivo (apodo o nombre), tu foto y tus datos del
            partido. Si te hacen una entrevista, guardamos tus respuestas. Si reaccionas a una noticia, tus compañeros ven tu reacción
            con tu nombre.</p>
          <p><b>Notificaciones:</b> si activas los avisos en tu dispositivo, guardamos el identificador técnico que da tu navegador
            para poder enviártelos. Puedes desactivarlos cuando quieras.</p>
          <p><b>Votaciones:</b> si votas en una votación del equipo, guardamos tu voto (sí, no o la opción que elijas) y cuándo votaste. En las votaciones
            abiertas, quienes pueden votar ven qué ha votado cada uno; en las de voto secreto, nadie lo ve, ni los gestores: solo el recuento.</p>
          <p><b>Accesos a la app:</b> cuándo entras y sales, con la dirección IP y el tipo de navegador o móvil, para poder detectar
            accesos extraños y cerrar sesiones abiertas. Solo lo ve el superadministrador.</p>
          <p><b>Uso de la app:</b> cuántas veces abres cada pantalla cada día (por ejemplo, «Partidos, 3 veces el lunes»), cuántas
            veces tocas unos pocos botones (compartir una imagen o una noticia, añadir el calendario, silenciar al locutor, el
            tutorial), si abres los avisos que te llegan, si usas la app instalada o el navegador y si es un móvil o un ordenador.
            Las horas a las que se entra se cuentan sin saber quién. No guardamos lo que escribes ni el resto de clics. Sirve para
            saber qué partes de la app se usan y cuáles sobran. Solo lo ve el superadministrador.</p>
          <p><b>Lectores de La Voz:</b> qué artículos de La Voz del Rayo has abierto en la app y cuándo los abriste por primera vez,
            para saber cuánto se lee cada uno. Solo lo ve el superadministrador.</p>
          <p><b>Visitas a la web del club:</b> en la web pública (portada, partidos, clasificación y noticias) contamos cuántas veces
            se abre cada página, desde qué web se llega (por ejemplo, Google o Instagram) y si es un móvil o un ordenador. Son solo
            sumas por día: no guardamos la dirección IP ni nada que diga quién eres. Para no contar dos veces a la misma persona, tu
            navegador guarda hasta medianoche una cookie propia (rv-visita) que solo dice «ya he entrado hoy». No se comparte con nadie
            ni sirve para publicidad, y por eso no necesita tu permiso.</p>
        </S>

        <S title="3. Lo que se ve fuera de la app">
          <p><b>Página pública de la rifa:</b> si el club publica una rifa, cualquiera puede ver su estado, el número ganador y lo
            recaudado. Nunca salen los nombres ni los teléfonos de los compradores ni de los vendedores. Para comprobar tu número hace
            falta la referencia de tu justificante.</p>
          <p><b>Web del club:</b> cualquiera puede ver los partidos de la temporada (rival, día, hora, campo y marcador) y la
            clasificación de la liga. No sale ningún jugador ni la convocatoria.</p>
          <p><b>Noticias públicas:</b> algunas noticias de La Voz del Rayo se pueden publicar en abierto (en la web del club, para
            compartirlas). Pueden incluir tu nombre deportivo, tu foto y tus datos del partido, como cualquier crónica deportiva.
            La web del club y estas noticias pueden aparecer en buscadores como Google. El resto de la app (plantilla, fichas, cuotas,
            finanzas, rifas…) está marcado para que los buscadores no lo guarden.
            Si no quieres salir, díselo a un gestor y se retira.</p>
          <p><b>Imágenes para compartir:</b> la convocatoria, el resultado o el resumen de temporada pueden llevar tu nombre deportivo
            y tu foto, y el club los puede compartir en sus redes.</p>
        </S>

        <S title="4. Por qué podemos tratarlos (base jurídica)">
          <ul className="list-disc space-y-1 pl-5">
            <li><b>Compras de lotería y rifas:</b> es necesario para gestionar la compra que nos pides (art. 6.1.b RGPD).</li>
            <li><b>Miembros del club:</b> la relación que tienes con el equipo y el interés legítimo del club en organizarse (art. 6.1.b y 6.1.f).</li>
            <li><b>Noticias, imágenes y estadísticas del equipo:</b> el interés legítimo del club en contar su actividad deportiva, como
              hace cualquier equipo (art. 6.1.f). Puedes oponerte cuando quieras.</li>
            <li><b>Registro de accesos:</b> el interés legítimo en mantener la app segura (art. 6.1.f).</li>
            <li><b>Uso de la app y lectores de La Voz:</b> el interés legítimo del club en mejorar la app y quitar lo que no se usa (art. 6.1.f). Puedes oponerte
              diciéndoselo a un gestor.</li>
            <li><b>Visitas a la web del club:</b> el interés legítimo del club en saber cuánto se visita su web (art. 6.1.f), con cifras
              anónimas.</li>
            <li><b>Registro de operaciones económicas:</b> el interés legítimo en poder justificar las cuentas y evitar errores o fraudes (art. 6.1.f).</li>
            <li><b>No enviamos publicidad:</b> los datos de quien compra lotería o rifas solo se usan para su compra (el justificante
              y el sorteo), nunca para mandarle otras comunicaciones del club.</li>
          </ul>
        </S>

        <S title="5. Quién puede ver tus datos">
          <p>Dentro del club, solo quien lo necesita: los gestores ven todas las ventas; cada vendedor ve solo las suyas; los jugadores
            no ven los datos de los compradores. De la plantilla, los compañeros solo ven tu nombre, foto, dorsal, posición, estado, tus estadísticas deportivas y el
            día de tu cumpleaños;
            tus datos personales y documentos solo los ven los gestores con permiso para ello, y tus cuotas solo tú y quien lleva las
            cuentas. Los permisos los controla la propia base de datos.</p>
          <p>Usamos estos proveedores, que tratan los datos por cuenta del club:</p>
          <ul className="list-disc space-y-1 pl-5">
            <li><b>Supabase</b> (base de datos y archivos), con los datos alojados en Frankfurt (Unión Europea).</li>
            <li><b>Vercel</b> (alojamiento de la app), con servidores en Frankfurt. Es una empresa de EE. UU. adherida al Marco de
              Privacidad de Datos UE-EE. UU. y con cláusulas contractuales tipo.</li>
            <li><b>WhatsApp</b>, cuando el vendedor te manda el justificante desde su propio WhatsApp, o un gestor te pasa tus datos de
              acceso, te recuerda la cuota o te avisa de una convocatoria (con un enlace personal para contestar).</li>
            <li><b>Google (Gemini)</b>, la inteligencia artificial que ayuda a redactar los borradores de La Voz del Rayo. Solo le
              mandamos los apodos y los datos del partido (o, para la felicitación de cumpleaños de Don Rayo, el apodo y los números de
              la temporada), nunca nombres completos, teléfonos ni otros datos personales. Usamos la
              versión gratuita, en la que Google puede usar ese texto para mejorar sus servicios; por eso no le mandamos nada que te
              identifique.</li>
            <li>Los servicios de notificaciones de tu navegador (Google, Apple o Mozilla), solo si activas los avisos.</li>
          </ul>
        </S>

        <S title="6. Cuánto tiempo los guardamos">
          <p>Los datos de cada campaña se guardan mientras dura y, después, el tiempo necesario para justificar las cuentas del club
            y atender posibles reclamaciones (como máximo 6 años). Los datos de los miembros se guardan mientras pertenezcan al club;
            al darse de baja se deshabilita su acceso y se conservan solo los registros económicos y de auditoría necesarios. Las
            estadísticas y la historia deportiva del equipo (partidos, goles, temporadas) se conservan como parte de la historia del club.</p>
          <p>Cada lunes se hace una copia de seguridad de todos los datos y archivos, que se guarda en el mismo almacén privado de
            Frankfurt. Se conservan las 8 últimas (unos dos meses) y solo las puede descargar el superadministrador.</p>
          <p>Las cuentas de uso de la app (qué pantallas se abren cada día), los lectores de La Voz y las cifras de visitas de la web se guardan un año y después se borran solos.</p>
          <p>La auditoría (quién cambió qué) y el historial de accesos a la app se guardan dos años y después se borran solos. Los
            datos privados de los jugadores (teléfono, email, contacto de emergencia, nacimiento y notas) no se copian en la auditoría:
            solo queda apuntado que se cambiaron, quién y cuándo.</p>
        </S>

        <S title="7. Tus derechos">
          <p>Puedes pedir en cualquier momento <b>acceder</b> a tus datos, <b>corregirlos</b>, <b>borrarlos</b>, <b>oponerte</b> o
            <b> limitar</b> su uso, o recibirlos en un formato que puedas llevarte (<b>portabilidad</b>), {contacto}.</p>
          <p>Si crees que no hemos tratado bien tus datos, puedes reclamar ante la Agencia Española de Protección de Datos
            (<a className="font-semibold text-rojo" href="https://www.aepd.es" target="_blank" rel="noopener">www.aepd.es</a>).</p>
        </S>

        <S title="8. Seguridad">
          <p>El acceso a la app es individual y con contraseña, las comunicaciones van cifradas (HTTPS), cada persona ve solo lo que le
            corresponde, las operaciones importantes y los accesos quedan registrados y hay copias de seguridad semanales.</p>
        </S>

        <p className="text-xs text-negro/65">Última actualización: {CLUB.updated}.</p>
        <Link href="/" className="btn-ghost">Volver a la app</Link>
      </article>
    </main>
  );
}
