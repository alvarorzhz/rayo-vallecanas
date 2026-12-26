import Image from "next/image";

/**
 * 5.39.0 · El túnel de vestuarios: paredes en perspectiva de verdad (CSS 3D) y, al fondo, el campo con los focos.
 * Mientras se entra, la cámara avanza hacia la luz (globals.css, «.tunel»). Es solo dibujo: no baja ninguna imagen
 * aparte del escudo, que ya está en la app.
 */
export function Tunnel() {
  return (
    <div className="tunel">
      <div aria-hidden className="tunel-vista">
        <div className="tunel-caja">
          <div className="tunel-campo">
            <svg viewBox="0 0 200 200" preserveAspectRatio="xMidYMid slice">
              <defs>
                <linearGradient id="tn-cielo" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stopColor="#0b1524" /><stop offset="1" stopColor="#35506b" />
                </linearGradient>
                <radialGradient id="tn-luz"><stop offset="0" stopColor="#fff" stopOpacity=".95" /><stop offset=".25" stopColor="#fff6d8" stopOpacity=".5" /><stop offset="1" stopColor="#fff6d8" stopOpacity="0" /></radialGradient>
              </defs>
              <rect width="200" height="200" fill="url(#tn-cielo)" />
              <path d="M0 112 L0 96 L200 96 L200 112Z" fill="#101318" />
              <path d="M0 112h200v5H0z" fill="#D20D17" />
              <path d="M0 117h200v83H0z" fill="#2c7a35" />
              {[[117, 5], [128, 9], [147, 14], [177, 23]].map(([y, h]) => <path key={y} d={`M0 ${y}h200v${h}H0z`} fill="#338a3d" />)}
              <g fill="none" stroke="#fff" strokeOpacity=".85" strokeWidth="1.3">
                <path d="M0 150h200" /><ellipse cx="100" cy="150" rx="46" ry="12" />
                <path d="M83 118v-13h34v13" strokeWidth="1.6" />
              </g>
              {[26, 174].map((x) => (
                <g key={x}>
                  <path d={`M${x} 100V40`} stroke="#20262e" strokeWidth="3" />
                  <circle cx={x} cy="36" r="42" fill="url(#tn-luz)" />
                  <rect x={x - 11} y="30" width="22" height="11" rx="1.5" fill="#fffbe9" />
                </g>
              ))}
            </svg>
          </div>
          <div className="tunel-techo" />
          <div className="tunel-suelo" />
          <div className="tunel-pared tunel-pared-i"><span>Aúpa</span></div>
          <div className="tunel-pared tunel-pared-d"><span>Rayo</span></div>
        </div>
      </div>
      <div className="tunel-rotulo">
        <Image src="/escudo.png" alt="Escudo del Rayo Vallecañas" width={108} height={128} priority className="tunel-escudo" />
        <h1 className="sport relative text-[2.6rem] font-black leading-[0.85] text-white lg:text-7xl">Rayo Vallecañas</h1>
      </div>
    </div>
  );
}
