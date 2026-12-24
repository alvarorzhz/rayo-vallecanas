"use client";
import { useState } from "react";

const eur = new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
const eur2 = new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR" });
const short = (c: number) => {
  const v = Math.abs(c / 100);
  return v >= 1000 ? `${(c / 100000).toFixed(1).replace(".", ",")} mil €` : eur.format(c / 100);
};

/** Escala "bonita" para el eje: 0, 50, 100… */
function niceMax(v: number) {
  if (v <= 0) return 10000;
  const exp = Math.pow(10, Math.floor(Math.log10(v)));
  for (const m of [1, 2, 2.5, 4, 5, 6, 8, 10]) if (m * exp >= v) return m * exp;
  return 10 * exp;
}

export type MonthPoint = { label: string; long: string; income: number; expense: number; balance: number | null };

/** Colores sobre la pizarra negra (comprobados con daltonismo; además, la dirección de la barra dice qué es). */
const IN = "#C79A1E", OUT = "#E5343D";

/** Recuadro del mes tocado, encima del gráfico: así no tapa las barras. */
function Readout({ children }: { children: React.ReactNode }) {
  return <div className="flex min-h-11 flex-wrap items-center gap-x-4 gap-y-1 text-xs" aria-live="polite">{children}</div>;
}

/**
 * Ingresos y gastos por mes. 5.26.0 · Sobre una pizarra de táctica: lo que entra ataca hacia arriba y lo que sale
 * se queda en campo propio; la línea de medio campo es el cero. Los doce meses caben en el móvil sin deslizar.
 */
export function MonthlyBars({ data }: { data: MonthPoint[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 360, H = 270, X = 10, T = 10, B = 26;
  const max = niceMax(Math.max(...data.map((d) => Math.max(d.income, d.expense)), 1));
  const plotH = H - T - B, zero = T + plotH / 2, left = X + 6;
  const y = (c: number) => (c / max) * (plotH / 2 - 8);
  const step = (W - 2 * left) / data.length;
  const bw = 15;
  const h = hover !== null ? data[hover] : null;
  const line = "rgb(255 255 255 / 0.22)";

  return (
    <div className="rounded-2xl bg-[#101010] p-3 text-white">
      <Readout>
        {h ? (
          <>
            <b className="capitalize text-dorado">{h.long}</b>
            <span>Entró <b className="tabular-nums">{eur2.format(h.income / 100)}</b></span>
            <span>Salió <b className="tabular-nums">{eur2.format(h.expense / 100)}</b></span>
            <span>Resultado <b className="tabular-nums">{eur2.format((h.income - h.expense) / 100)}</b></span>
          </>
        ) : (
          <>
            <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-sm" style={{ background: IN }} /> Ingresos, hacia arriba</span>
            <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-sm" style={{ background: OUT }} /> Gastos, hacia abajo</span>
            <span className="text-white/60">Toca un mes para ver las cifras</span>
          </>
        )}
      </Readout>
      <svg viewBox={`0 0 ${W} ${H}`} className="mx-auto block w-full max-w-2xl" role="img" aria-label="Ingresos y gastos por mes" onMouseLeave={() => setHover(null)}>
        {/* El campo: bandas, áreas, medio campo y círculo central */}
        <g fill="none" stroke={line} strokeWidth="1.2" aria-hidden>
          <rect x={X} y={T} width={W - 2 * X} height={plotH} rx="3" />
          <path d={`M${W / 2 - 62},${T} v26 h124 v-26 M${W / 2 - 62},${T + plotH} v-26 h124 v26`} />
          <circle cx={W / 2} cy={zero} r="34" />
        </g>
        <line x1={X} x2={W - X} y1={zero} y2={zero} stroke="rgb(255 255 255 / 0.6)" strokeWidth="1.5" />
        {[1, -1].map((k) => (
          <text key={k} x={left} y={zero - k * y(max) + (k > 0 ? 10 : -3)} fill="rgb(255 255 255 / 0.7)" fontSize="11">{short(max)}</text>
        ))}
        {data.map((d, i) => {
          const cx = left + step * i + step / 2;
          return (
            <g key={d.label} opacity={hover === null || hover === i ? 1 : 0.4}>
              {d.income > 0 && <path d={barUp(cx - bw / 2, zero - 1.5, bw, Math.max(3, y(d.income)))} fill={IN} />}
              {d.expense > 0 && <path d={barDown(cx - bw / 2, zero + 1.5, bw, Math.max(3, y(d.expense)))} fill={OUT} />}
              <text x={cx} y={H - 8} textAnchor="middle" fontSize="11" fontWeight={hover === i ? 800 : 500} fill={hover === i ? "#D5AF32" : "rgb(255 255 255 / 0.75)"}>{d.label}</text>
              <rect x={left + step * i} y={T} width={step} height={H - T} fill="transparent" onMouseEnter={() => setHover(i)} onClick={() => setHover(i)} />
            </g>
          );
        })}
      </svg>
    </div>
  );
}

/** Saldo al final de cada mes (una sola serie, un solo eje). 5.26.0 · El balón va en el último mes contado. */
export function BalanceLine({ data }: { data: MonthPoint[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const pts = data.map((d, i) => ({ ...d, i })).filter((d) => d.balance !== null) as (MonthPoint & { i: number; balance: number })[];
  if (!pts.length) return <p className="text-sm text-negro/65">El saldo empieza a contar desde la fecha del saldo inicial.</p>;
  const W = 360, H = 200, X = 10, T = 16, B = 26, left = X + 6;
  const step = (W - 2 * left) / data.length;
  const vals = pts.map((p) => p.balance);
  const lo = Math.min(0, ...vals), hi = Math.max(...vals, 1);
  const top = niceMax(hi), bottom = lo < 0 ? -niceMax(-lo) : 0;
  const y = (c: number) => T + (1 - (c - bottom) / (top - bottom)) * (H - T - B);
  const x = (i: number) => left + step * i + step / 2;
  const path = pts.map((p, k) => `${k ? "L" : "M"}${x(p.i)},${y(p.balance)}`).join(" ");
  const last = pts[pts.length - 1];
  const h = pts.find((p) => p.i === hover) ?? last;

  return (
    <div className="rounded-2xl bg-[#101010] p-3 text-white">
      <Readout>
        <b className="capitalize text-dorado">{h.long}</b>
        <span>Saldo <b className="tabular-nums">{eur2.format(h.balance / 100)}</b></span>
      </Readout>
      <svg viewBox={`0 0 ${W} ${H}`} className="mx-auto block w-full max-w-2xl" role="img" aria-label="Saldo a final de cada mes" onMouseLeave={() => setHover(null)}>
        {[...new Set([bottom, 0, top])].map((v) => (
          <g key={v}>
            <line x1={X} x2={W - X} y1={y(v)} y2={y(v)} stroke={v === 0 ? "rgb(255 255 255 / 0.5)" : "rgb(255 255 255 / 0.18)"} />
            {v !== 0 && <text x={W - X} y={y(v) - 4} textAnchor="end" fill="rgb(255 255 255 / 0.7)" fontSize="11">{short(v)}</text>}
          </g>
        ))}
        {pts.length > 1 && <path d={`${path} L${x(last.i)},${y(0)} L${x(pts[0].i)},${y(0)} Z`} fill="#D5AF32" opacity="0.14" />}
        <path d={path} fill="none" strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" stroke="#D5AF32" />
        {pts.map((p) => p === last ? (
          <g key={p.i} transform={`translate(${x(p.i) - 9} ${y(p.balance) - 9}) scale(0.5625)`}>
            <circle cx="16" cy="16" r="14.5" fill="#fff" stroke="#101010" strokeWidth="3" />
            <path d="M16 9.5l5.6 4.1-2.1 6.6h-7l-2.1-6.6z" fill="#101010" />
            <path d="M16 9.5V3.2M21.6 13.6l6-2M19.5 20.2l3.8 5.2M12.5 20.2l-3.8 5.2M10.4 13.6l-6-2" stroke="#101010" strokeWidth="1.8" strokeLinecap="round" />
          </g>
        ) : (
          <circle key={p.i} cx={x(p.i)} cy={y(p.balance)} r={hover === p.i ? 6 : 4.5} strokeWidth={2} stroke="#101010" fill={p.balance < 0 ? OUT : "#D5AF32"} />
        ))}
        {data.map((d, i) => (
          <g key={d.label}>
            <text x={x(i)} y={H - 8} textAnchor="middle" fontSize="11" fill="rgb(255 255 255 / 0.75)">{d.label}</text>
            <rect x={left + step * i} y={0} width={step} height={H} fill="transparent" onMouseEnter={() => setHover(i)} onClick={() => setHover(i)} />
          </g>
        ))}
      </svg>
    </div>
  );
}

function barUp(x: number, base: number, w: number, h: number) {
  const r = Math.min(4, w / 2, h);
  return `M${x},${base} V${base - h + r} Q${x},${base - h} ${x + r},${base - h} H${x + w - r} Q${x + w},${base - h} ${x + w},${base - h + r} V${base} Z`;
}
function barDown(x: number, base: number, w: number, h: number) {
  const r = Math.min(4, w / 2, h);
  return `M${x},${base} V${base + h - r} Q${x},${base + h} ${x + r},${base + h} H${x + w - r} Q${x + w},${base + h} ${x + w},${base + h - r} V${base} Z`;
}
