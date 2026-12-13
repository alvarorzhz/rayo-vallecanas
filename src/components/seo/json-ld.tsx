import { jsonLdText } from "@/lib/comun/site";

/**
 * 4.52.0 · Datos estructurados para Google (schema.org). El contenido sale de la base de datos (titulares que escribe
 * un gestor), así que se escapan «<», «>» y «&»: nadie puede cerrar la etiqueta <script> con un titular y colar código.
 */
export function JsonLd({ data }: { data: unknown }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdText(data) }} />;
}
