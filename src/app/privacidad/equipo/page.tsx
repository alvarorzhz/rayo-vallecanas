import Link from "next/link";
import { CLUB } from "@/lib/comun/club";
import { HostingProviders, PolicyShell, Rights, S } from "../policy-shell";

export const metadata = { title: "Privacidad del equipo" };

const contacto = CLUB.contact
  ? <>escribiendo a <b>{CLUB.contact}</b> o hablando con cualquier gestor del club</>
  : <>hablando con cualquier gestor del club</>;

/**
 * 5.24.0 · La política interna: jugadores, gestores y demás miembros que usan la app. Se lee sin sesión a propósito: hay que
 * poder leerla antes de entrar por primera vez, desde el enlace de la convocatoria y después de darse de baja.
 * La de la gente de fuera está en ../page.tsx. Si la app guarda algo nuevo de los miembros, se cuenta aquí.
 */
export default function TeamPrivacyPage() {
  return (
    <PolicyShell title="Privacidad del equipo" subtitle="Para jugadores y miembros"
      summary={<>guardamos lo necesario para organizar el equipo, los partidos y las cuentas. Tus datos privados solo los ven los gestores
        con permiso y tú. No los vendemos ni los cedemos a nadie.</>}
      back={{ href: "/", label: "Volver a la app" }}>
      <p className="text-[15px] text-negro/80">Esto es para los de dentro. Lo de la web del club y lo de quien compra lotería o rifas está en
        la <Link href="/privacidad" className="font-semibold text-rojo">Política de privacidad de la web</Link>.</p>

      <S title="1. Quién es el responsable">
        <p>El responsable del tratamiento es el <b>{CLUB.name}</b>, {CLUB.description} de Salamanca. Puedes contactar con nosotros {contacto}.</p>
      </S>

      <S title="2. Tu cuenta y tu ficha">
        <p><b>Tu cuenta en la app:</b> nombre, email, teléfono, tu foto de perfil si la subes, tu perfil y permisos, y un registro de las
          operaciones importantes que haces (auditoría). Los usamos para darte acceso y llevar las cosas claras.</p>
        <p><b>Tu ficha, lo que ve el equipo:</b> nombre y apellidos, foto, dorsal, posición, estado (activo, lesionado o de baja), pierna y
          altura, y las temporadas en el club.</p>
        <p><b>Tu ficha, solo para los gestores con permiso y para ti:</b> fecha de nacimiento, teléfono, email, un contacto de emergencia,
          observaciones deportivas o internas y los documentos que se suban (DNI, ficha federativa, certificado médico, autorizaciones
          o seguro), que se guardan en un almacén privado. Sirven para tramitar las fichas y poder avisar a alguien si te pasa algo en
          un partido o entrenamiento. No guardamos tu dirección.</p>
        <p><b>Sanciones y material:</b> las sanciones del comité que se apuntan en tu ficha y el material del club que tienes tú.</p>
        <p><b>Cuotas y ventas:</b> lo que pagas de cuota queda apuntado en las cuentas del club con tu nombre, y también las ventas de
          lotería y rifas que registras y lo que entregas de ellas.</p>
      </S>

      <S title="3. Los partidos">
        <p>Guardamos tus respuestas a las convocatorias (en la app, desde el aviso o con el enlace personal que te llega por WhatsApp), los
          goles, asistencias, tarjetas y minutos que se apuntan en el acta (también en directo, si se lleva el acta en vivo) y tu
          resultado en la porra. Con ello se calculan las estadísticas, los logros y el resumen de temporada de cada jugador.</p>
        <p><b>MVP y notas:</b> son secretos. Nadie ve quién votó a quién ni quién puso cada nota, solo el ganador y la nota media.</p>
      </S>

      <S title="4. La vida del equipo">
        <p><b>Votaciones:</b> si votas en una votación del equipo, guardamos tu voto (sí, no o la opción que elijas) y cuándo votaste. En las
          votaciones abiertas, quienes pueden votar ven qué ha votado cada uno; en las de voto secreto, nadie lo ve, ni los gestores:
          solo el recuento.</p>
        <p><b>Rayos de Oro:</b> en la gala de fin de año se dice quién participa más en la app y quién pone de media las notas más altas y las
          más bajas, con esa media, pero nunca qué nota puso a nadie. Tus votos y frases de la gala son secretos: la frase puede leerse,
          sin tu nombre.</p>
        <p><b>Cápsula del tiempo:</b> tus predicciones y mensajes se guardan bajo llave, sin que nadie los vea en la app, hasta que se abre al final
          de la temporada.</p>
        <p><b>Cumpleaños:</b> el día de tu cumpleaños el equipo ve una tarjeta para felicitarte y recibe un aviso (y la víspera, otro que avisa
          de que mañana es tu cumple). Solo se enseñan el día y el mes, nunca el año ni tu edad. Guardamos quién te ha felicitado y las
          dedicatorias que te escriben: las dedicatorias las ve el equipo ese día, y la lista de quién te ha felicitado solo la ves tú.</p>
        <p><b>La Voz del Rayo:</b> las noticias pueden llevar tu nombre deportivo (apodo o nombre), tu foto y tus datos del partido. Si te hacen
          una entrevista, guardamos tus respuestas. Después de un partido puede llegarte una pregunta de la zona mixta: si contestas, tu
          frase sale con tu nombre deportivo y tu foto en la crónica, y puedes cambiarla o retirarla durante tres días. Si reaccionas a una noticia, tus compañeros ven tu reacción con tu nombre.</p>
      </S>

      <S title="5. Lo que se guarda al usar la app">
        <p><b>Accesos:</b> cuándo entras y sales, con la dirección IP y el tipo de navegador o móvil, para poder detectar accesos extraños y
          cerrar sesiones abiertas.</p>
        <p><b>Uso:</b> cuántas veces abres cada pantalla cada día (por ejemplo, «Partidos, 3 veces el lunes»), cuántas veces tocas unos pocos
          botones (compartir una imagen o una noticia, añadir el calendario, silenciar al locutor, el tutorial), si abres los avisos que
          te llegan, si usas la app instalada o el navegador y si es un móvil o un ordenador. Las horas a las que se entra se cuentan
          sin saber quién. No guardamos lo que escribes ni el resto de clics. Sirve para saber qué partes de la app se usan y cuáles sobran.</p>
        <p><b>Lectores de La Voz:</b> qué artículos has abierto en la app y cuándo, para saber cuánto se lee cada uno.</p>
        <p><b>Fallos:</b> si algo se rompe, en qué pantalla te pasó y con qué tipo de dispositivo. Si la app se queda cargando, también la versión de tu móvil, cómo iba la conexión y qué faltaba por llegar. Es para poder arreglarlo.</p>
        <p>Los accesos, el uso, los lectores y los fallos solo los ve el superadministrador.</p>
        <p><b>Notificaciones:</b> si activas los avisos, guardamos el identificador técnico que da tu navegador para poder enviártelos. Puedes
          desactivarlos cuando quieras.</p>
        <p><b>En tu móvil:</b> la app guarda cookies y datos propios para mantener tu sesión abierta, abrir más rápido y recordar tus ajustes
          (como el modo oscuro). Nada de publicidad ni de otras empresas.</p>
      </S>

      <S title="6. Lo que se ve fuera de la app">
        <p><b>Web del club:</b> los partidos de la temporada y la clasificación. En la portada salen también una foto del equipo y
          el apodo, el dorsal y los goles del máximo goleador de la temporada, sin su nombre ni su foto. La convocatoria no sale.</p>
        <p><b>Noticias públicas:</b> algunas noticias de La Voz del Rayo se publican en abierto, con tu nombre deportivo, tu foto y tus datos del
          partido, y pueden aparecer en buscadores como Google. También puede salir lo que hayas dicho en la zona mixta, sin foto.</p>
        <p><b>Imágenes para compartir:</b> la convocatoria, el resultado o el resumen de temporada pueden llevar tu nombre deportivo y tu foto, y
          el club los puede compartir en sus redes.</p>
        <p>Si no quieres salir, díselo a un gestor y se retira. El resto de la app (plantilla, fichas, cuotas, finanzas…) no se ve desde fuera.</p>
      </S>

      <S title="7. Por qué podemos tratarlos (base jurídica)">
        <ul className="list-disc space-y-1 pl-5">
          <li><b>Organizar el equipo:</b> la relación que tienes con el club y su interés legítimo en organizarse (art. 6.1.b y 6.1.f RGPD).</li>
          <li><b>Noticias, imágenes y estadísticas:</b> el interés legítimo del club en contar su actividad deportiva, como hace cualquier equipo
            (art. 6.1.f). Puedes oponerte cuando quieras.</li>
          <li><b>Accesos y fallos:</b> el interés legítimo en que la app sea segura y funcione (art. 6.1.f).</li>
          <li><b>Uso de la app y lectores de La Voz:</b> el interés legítimo del club en mejorar la app y quitar lo que no se usa (art. 6.1.f).
            Puedes oponerte diciéndoselo a un gestor.</li>
          <li><b>Operaciones económicas:</b> el interés legítimo en poder justificar las cuentas y evitar errores o fraudes (art. 6.1.f).</li>
        </ul>
      </S>

      <S title="8. Quién puede ver tus datos">
        <p>Dentro del club, solo quien lo necesita. Tus compañeros ven tu nombre, foto, dorsal, posición, estado, tus estadísticas
          deportivas y el día de tu cumpleaños. Tus datos privados y documentos, solo los gestores con permiso para ello. Tus cuotas,
          solo tú y quien lleva las cuentas. Los permisos los controla la propia base de datos.</p>
        <p>Usamos estos proveedores:</p>
        <ul className="list-disc space-y-1 pl-5">
          <HostingProviders />
          <li><b>WhatsApp</b>, cuando un gestor te pasa tus datos de acceso, te recuerda la cuota o te avisa de una convocatoria.</li>
          <li><b>Google (Gemini)</b>, la inteligencia artificial que ayuda a redactar La Voz del Rayo y que pone voz a Don Rayo, el presidente de
            broma. Le mandamos apodos, datos de los partidos, números de la temporada, los premiados de la gala, las notas y borradores de las noticias y, si
            te hacen una entrevista, tus respuestas. No le mandamos teléfonos, emails, documentos, votos ni las frases de la gala. Usamos la versión
            gratuita, en la que Google puede usar ese texto para mejorar sus servicios.</li>
          <li>Los servicios de notificaciones de tu navegador (Google, Apple o Mozilla), solo si activas los avisos.</li>
        </ul>
      </S>

      <S title="9. Cuánto tiempo los guardamos">
        <ul className="list-disc space-y-1 pl-5">
          <li><b>Tu cuenta y tu ficha:</b> mientras pertenezcas al club.</li>
          <li><b>Si te das de baja:</b> tu cuenta se vacía (nombre, email, teléfono, foto de perfil, avisos y uso de la app) y lo que hiciste queda a nombre de
            «Antiguo miembro». Los datos privados y los documentos de tu ficha los borra un gestor si se lo pides.</li>
          <li><b>La historia del equipo</b> (partidos, goles, temporadas) se conserva como parte de la historia del club.</li>
          <li><b>Cuentas del club:</b> el tiempo necesario para justificarlas (como máximo 6 años).</li>
          <li><b>Uso de la app y lectores de La Voz:</b> un año. <b>Fallos y avisos enviados:</b> 90 días. Después se borran solos.</li>
          <li><b>Auditoría y accesos:</b> dos años, y después se borran solos. Tus datos privados no se copian en la auditoría: solo queda apuntado
            que se cambiaron, quién y cuándo.</li>
          <li><b>Copias de seguridad:</b> se hace una cada lunes, en un almacén privado de Frankfurt. Se conservan las 8 últimas (unos dos meses) y
            solo las puede descargar el superadministrador.</li>
        </ul>
      </S>

      <Rights title="10. Tus derechos" contact={contacto} />

      <S title="11. Seguridad">
        <p>El acceso es individual y con contraseña, las comunicaciones van cifradas (HTTPS), cada persona ve solo lo que le corresponde, las
          operaciones importantes y los accesos quedan registrados y hay copias de seguridad semanales.</p>
      </S>
    </PolicyShell>
  );
}
