import { getSession } from "@/lib/sistema/session";
import { PageHeader } from "@/components/ui";
import { PushActivate } from "@/components/push-activate";

export const metadata = { title: "Activar los avisos" };

export default async function PushGuidePage() {
  await getSession();
  return (
    <>
      <PageHeader title="Avisos" subtitle="La convocatoria, los cambios de hora, el resultado y las votaciones, en tu móvil." />
      <div className="mx-auto max-w-md"><PushActivate /></div>
    </>
  );
}
