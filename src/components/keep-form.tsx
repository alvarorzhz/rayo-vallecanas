"use client";
import { useLayoutEffect, useRef, useState, useTransition, type ComponentProps } from "react";

type Props = Omit<ComponentProps<"form">, "action"> & {
  /** La función que devuelve useActionState. */
  action: (f: FormData) => void;
  /** Lo último que ha contestado el servidor (lo primero que devuelve useActionState). */
  state: { error?: string } | undefined;
};

/**
 * 5.28.0 · Formulario que no pierde lo escrito si el servidor contesta con un error.
 *
 * Con `<form action={…}>`, React vacía los campos al acabar, haya ido bien o mal. Aquí se envía a mano, que React no
 * toca, y se vacía solo cuando ha ido bien. SubmitButton sigue sabiendo que se está enviando: React lo apunta igual
 * si el envío va dentro de una transición. Se usa en lugar de `<form>` en todo formulario con useActionState.
 *
 * 5.31.2 · Para vaciarlo se monta de nuevo en vez de llamar a reset(). Con reset(), las casillas y los desplegables
 * volvían a como estaban al abrir la pantalla aunque ya se hubiera guardado otra cosa, y al guardar otra vez se
 * deshacía el cambio (a una persona con permisos a medida se los quitaba). Montado de nuevo sale lo recién guardado.
 */
export function KeepForm({ action, state, onSubmit, ...rest }: Props) {
  const sent = useRef<HTMLFormElement | null>(null);
  const [pending, start] = useTransition();
  const [round, setRound] = useState(0);

  // Al acabar el envío: la transición no termina hasta que está la respuesta. No basta con mirar si `state` cambia,
  // porque quien guarda y se queda en la misma pantalla («Guardar y apuntar otro») contesta siempre lo mismo: nada
  useLayoutEffect(() => {
    if (pending || !sent.current) return;
    sent.current = null;
    if (!state?.error) setRound((n) => n + 1);
  }, [pending, state]);

  return (
    <form key={round} {...rest} action={action}
      onSubmit={(e) => {
        onSubmit?.(e);
        // Lo ha parado una pregunta de «¿seguro?»: ya lo volverá a enviar ella si dicen que sí
        if (e.defaultPrevented) return;
        e.preventDefault();
        const form = e.currentTarget;
        const by = (e.nativeEvent as SubmitEvent).submitter;
        const data = new FormData(form);
        // El botón pulsado también cuenta (algunos llevan nombre y valor)
        if (by instanceof HTMLButtonElement && by.name) data.append(by.name, by.value);
        sent.current = form;
        start(() => action(data));
      }} />
  );
}
