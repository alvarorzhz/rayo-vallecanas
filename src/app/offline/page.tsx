import { TroubleScreen } from "@/components/trouble-screen";

export const metadata = { title: "Sin conexión" };

/** 5.27.0 · Con el mismo marco que las demás pantallas de «algo va mal». */
export default function Offline() {
  return (
    <TroubleScreen full tag="Balón fuera" title="Sin conexión"
      // 4.30.4 · También sale si la conexión va tan lenta que la página no llega: un toque para reintentar
      actions={<a href="" className="btn-primary">Volver a intentar</a>}
      footer={<a href="/reparar" className="underline">¿Sigue sin cargar? Reparar la app</a>}>
      Puedes consultar las pantallas que ya habías abierto. Para registrar ventas o cobros necesitas conexión, así
      evitamos duplicados.
    </TroubleScreen>
  );
}
