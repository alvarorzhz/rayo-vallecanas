/** 4.40.0 · Un balón que rueda de izquierda a derecha dejando la estela dorada (estilos .run-* en globals.css). */
export function RunBar({ label = "Cargando" }: { label?: string }) {
  return (
    <div role="progressbar" aria-label={label} className="run-bar pointer-events-none fixed inset-x-0 top-[env(safe-area-inset-top)] z-[60] h-1 bg-dorado/20">
      <div className="run-trail">
        <svg viewBox="0 0 32 32" className="run-ball" aria-hidden>
          <circle cx="16" cy="16" r="14.5" fill="#fff" stroke="#080808" strokeWidth="2" />
          <path d="M16 9.5l5.6 4.1-2.1 6.6h-7l-2.1-6.6z" fill="#080808" />
          <path d="M16 9.5V3.2M21.6 13.6l6-2M19.5 20.2l3.8 5.2M12.5 20.2l-3.8 5.2M10.4 13.6l-6-2" stroke="#080808" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      </div>
    </div>
  );
}
