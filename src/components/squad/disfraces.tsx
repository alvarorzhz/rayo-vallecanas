import type { ReactNode } from "react";
import type { Line } from "@/lib/plantilla/squad";

/**
 * Disfraces de Carnaval para los cromos. El gorro va colgado del marco: la foto no se toca.
 * Sin degradados ni patrones SVG con id: hay muchos cromos en la misma pantalla.
 */
export type Disfraz = {
  key: string; label: string; line: Line;
  /** Cara oscura: letras claras. */
  dark: boolean;
  face: string; edge: string; accent: string;
  hat: ReactNode;
};

const N = "#141414";
const st = { stroke: N, strokeWidth: 2.4, strokeLinejoin: "round" as const, strokeLinecap: "round" as const };

export const DISFRACES: Disfraz[] = [
  {
    key: "pulpo", label: "Pulpo", line: "GK", dark: true, edge: "#ffb3a0", accent: "#ffd9ce",
    face: "radial-gradient(circle at 20% 88%,rgba(255,255,255,.16) 0 5%,transparent 5.5%),radial-gradient(circle at 84% 70%,rgba(255,255,255,.12) 0 4%,transparent 4.5%),radial-gradient(circle at 88% 20%,rgba(255,255,255,.14) 0 6%,transparent 6.5%),linear-gradient(180deg,#1f8fb5,#0b4a72 60%,#06283f)",
    hat: <g {...st}>
      {["M34 62 Q14 60 12 78 Q11 88 20 87", "M46 68 Q34 76 36 92", "M74 68 Q86 76 84 92", "M86 62 Q106 60 108 78 Q109 88 100 87", "M60 70 V94"].map((d) => <g key={d}><path d={d} fill="none" strokeWidth={13} /><path d={d} fill="none" stroke="#f0644a" strokeWidth={8.5} /></g>)}
      <path d="M28 48 Q26 8 60 8 Q94 8 92 48 Q92 72 60 72 Q28 72 28 48 Z" fill="#f0644a" />
      <path d="M38 34 Q42 18 56 15" fill="none" stroke="#ffb3a0" strokeWidth={5} />
      <circle cx="47" cy="46" r="8.5" fill="#fff" /><circle cx="73" cy="46" r="8.5" fill="#fff" />
      <circle cx="49" cy="47" r="3.4" fill={N} stroke="none" /><circle cx="71" cy="47" r="3.4" fill={N} stroke="none" />
      <path d="M53 60 Q60 65 67 60" fill="none" />
    </g>,
  },
  {
    key: "astronauta", label: "Astronauta", line: "GK", dark: true, edge: "#dfe6ee", accent: "#ffd34d",
    face: "radial-gradient(circle at 22% 62%,#fff 0 .7%,transparent 1%),radial-gradient(circle at 80% 12%,#fff 0 .9%,transparent 1.2%),radial-gradient(circle at 88% 58%,#fff 0 .7%,transparent 1%),radial-gradient(circle at 12% 45%,#fff 0 .8%,transparent 1.1%),radial-gradient(circle at 78% 92%,#fff 0 .7%,transparent 1%),radial-gradient(circle at 92% 34%,#8a93c9 0 11%,transparent 11.5%),linear-gradient(170deg,#2b2f77,#12143d 55%,#070818)",
    hat: <g {...st}>
      <path d="M92 26 L104 10" /><circle cx="105" cy="8" r="5" fill="#e0202a" />
      <path d="M20 56 Q20 10 60 10 Q100 10 100 56 L100 78 Q60 90 20 78 Z" fill="#f4f6f8" />
      <path d="M32 54 Q32 24 60 24 Q88 24 88 54 Q88 68 60 68 Q32 68 32 54 Z" fill="#2a3a66" />
      <path d="M40 50 Q41 34 55 31" fill="none" stroke="#9fc3ff" strokeWidth={5} />
      <rect x="13" y="44" width="11" height="20" rx="4" fill="#e0202a" /><rect x="96" y="44" width="11" height="20" rx="4" fill="#e0202a" />
      <path d="M22 76 Q60 88 98 76" fill="none" stroke="#d5af32" strokeWidth={4} />
    </g>,
  },
  {
    key: "romano", label: "Romano", line: "DEF", dark: true, edge: "#e3c255", accent: "#ffe08a",
    face: "repeating-linear-gradient(90deg,rgba(0,0,0,.16) 0 6%,transparent 6% 14%),linear-gradient(180deg,#b3202a,#7d0f18 60%,#4b070d)",
    hat: <g {...st}>
      <path d="M22 34 Q24 0 60 0 Q96 0 98 34 L84 38 Q82 18 60 18 Q38 18 36 38 Z" fill="#d20d17" />
      {[34, 44, 54, 66, 76, 86].map((x) => <path key={x} d={`M${60 + (x - 60) * 0.72} 19 L${x} ${3 + Math.abs(x - 60) * 0.22}`} strokeWidth={1.6} />)}
      <path d="M30 54 Q30 18 60 18 Q90 18 90 54 L90 84 L77 90 L74 62 Q60 54 46 62 L43 90 L30 84 Z" fill="#e3c255" />
      <path d="M30 52 Q60 40 90 52" fill="none" stroke="#a8821a" strokeWidth={5} />
      <path d="M40 34 Q45 26 54 24" fill="none" stroke="#fff3c0" strokeWidth={4} />
      <circle cx="60" cy="46" r="4" fill="#d20d17" />
    </g>,
  },
  {
    key: "vikingo", label: "Vikingo", line: "DEF", dark: true, edge: "#c9ccd1", accent: "#ffd98a",
    face: "repeating-linear-gradient(0deg,rgba(0,0,0,.22) 0 1.2%,transparent 1.2% 13%),linear-gradient(180deg,#8a5a34,#5f3a1e 60%,#38200f)",
    hat: <g {...st}>
      <path d="M30 58 Q4 54 6 16 Q16 38 38 40 Z" fill="#f5ead0" /><path d="M90 58 Q116 54 114 16 Q104 38 82 40 Z" fill="#f5ead0" />
      <path d="M28 68 Q26 20 60 20 Q94 20 92 68 Z" fill="#aeb4bc" />
      <path d="M55 20 H65 V68 H55 Z" fill="#c8962c" />
      <path d="M24 62 H96 V77 H24 Z" fill="#c8962c" />
      {[34, 47, 73, 86].map((x) => <circle key={x} cx={x} cy="69.5" r="2.6" fill="#fff3c0" strokeWidth={1.4} />)}
      <path d="M55 77 L60 92 L65 77 Z" fill="#c8962c" />
      <path d="M38 46 Q40 34 48 30" fill="none" stroke="#eef1f4" strokeWidth={4} />
    </g>,
  },
  {
    key: "toro", label: "Toro", line: "DEF", dark: false, edge: "#7a1016", accent: "#ffffff",
    face: "radial-gradient(70% 12% at 50% 100%,#c8102e 0 98%,transparent 100%),radial-gradient(74% 13.5% at 50% 100%,#fff 0 98%,transparent 100%),linear-gradient(180deg,#f7d98b,#e7b04a)",
    hat: <g {...st}>
      <path d="M36 46 Q6 46 8 10 Q18 28 44 30 Z" fill="#f7efdc" /><path d="M84 46 Q114 46 112 10 Q102 28 76 30 Z" fill="#f7efdc" />
      <path d="M8 10 Q10 20 16 25 L19 21 Q12 17 8 10 Z" fill={N} /><path d="M112 10 Q110 20 104 25 L101 21 Q108 17 112 10 Z" fill={N} />
      <path d="M32 52 Q12 50 10 66 Q24 72 36 62 Z" fill="#3a2418" /><path d="M88 52 Q108 50 110 66 Q96 72 84 62 Z" fill="#3a2418" />
      <path d="M30 74 Q28 24 60 24 Q92 24 90 74 Q60 86 30 74 Z" fill="#3a2418" />
      <path d="M44 28 Q48 48 54 36 Q58 54 63 36 Q70 48 76 28 Q60 16 44 28 Z" fill="#1d110a" />
      <circle cx="46" cy="60" r="4.5" fill="#fff" /><circle cx="74" cy="60" r="4.5" fill="#fff" /><circle cx="47" cy="61" r="1.9" fill={N} stroke="none" /><circle cx="73" cy="61" r="1.9" fill={N} stroke="none" />
    </g>,
  },
  {
    key: "mago", label: "Mago", line: "MID", dark: true, edge: "#d5af32", accent: "#ffe08a",
    face: "radial-gradient(circle at 16% 48%,#ffe08a 0 1.3%,transparent 1.7%),radial-gradient(circle at 86% 16%,#ffe08a 0 1.6%,transparent 2%),radial-gradient(circle at 90% 54%,#ffe08a 0 1%,transparent 1.4%),radial-gradient(circle at 24% 92%,#ffe08a 0 1%,transparent 1.4%),linear-gradient(165deg,#6b3fb8,#3a1d78 55%,#1c0c40)",
    hat: <g {...st}>
      <path d="M34 72 Q44 34 52 16 Q58 2 78 6 Q70 12 74 26 Q80 50 88 72 Z" fill="#4a2a9a" />
      <path d="M33 64 Q60 76 86 64 L89 76 Q60 88 31 76 Z" fill="#d5af32" />
      <ellipse cx="60" cy="78" rx="50" ry="9" fill="#4a2a9a" /><path d="M32 72 Q60 83 88 72 L86 63 Q60 73 35 63 Z" fill="#d5af32" />
      <path d="M60 28 l3 6.5 7 .8 -5.2 4.8 1.4 7 -6.2 -3.5 -6.2 3.5 1.4 -7 -5.2 -4.8 7 -.8 Z" fill="#ffe08a" strokeWidth={1.6} />
      <circle cx="50" cy="56" r="2.6" fill="#ffe08a" stroke="none" /><circle cx="74" cy="55" r="3" fill="#ffe08a" stroke="none" />
    </g>,
  },
  {
    key: "payaso", label: "Payaso", line: "MID", dark: false, edge: "#d20d17", accent: "#c10c15",
    face: "radial-gradient(circle at 14% 58%,#e0202a 0 4.5%,transparent 5%),radial-gradient(circle at 88% 14%,#1f7fd1 0 5%,transparent 5.5%),radial-gradient(circle at 90% 50%,#21a366 0 4%,transparent 4.5%),radial-gradient(circle at 10% 84%,#1f7fd1 0 3.4%,transparent 3.9%),radial-gradient(circle at 90% 84%,#e0202a 0 3.8%,transparent 4.3%),linear-gradient(180deg,#fff6c9,#ffd94a)",
    hat: <g {...st}>
      {[[24, 56, 15], [30, 38, 14], [96, 56, 15], [90, 38, 14], [22, 74, 12], [98, 74, 12], [46, 30, 13], [74, 30, 13]].map(([x, y, r]) => <circle key={`${x}-${y}`} cx={x} cy={y} r={r} fill="#f0641e" />)}
      <path d="M34 50 Q60 26 86 50 L84 38 Q60 20 36 38 Z" fill="#f0641e" stroke="none" />
      <path d="M46 30 L48 6 H74 L76 30 Z" fill="#1f7fd1" /><path d="M46.5 24 H75.5 V31 H46 Z" fill="#ffd94a" /><path d="M36 32 Q60 40 86 32" fill="none" strokeWidth={7} /><path d="M37 32 Q60 39 85 32" fill="none" stroke="#1f7fd1" strokeWidth={3.4} />
      <path d="M72 14 V-2" stroke="#21a366" strokeWidth={3} />
      {[0, 72, 144, 216, 288].map((a) => <circle key={a} cx={(72 + 6 * Math.cos((a * Math.PI) / 180)).toFixed(1)} cy={(-3 + 6 * Math.sin((a * Math.PI) / 180)).toFixed(1)} r="4" fill="#fff" strokeWidth={1.4} />)}
      <circle cx="72" cy="-3" r="3.6" fill="#e0202a" strokeWidth={1.4} />
    </g>,
  },
  {
    key: "chef", label: "Cocinero", line: "MID", dark: false, edge: "#c10c15", accent: "#c10c15",
    face: "repeating-linear-gradient(90deg,rgba(210,13,23,.13) 0 8%,transparent 8% 16%),repeating-linear-gradient(0deg,rgba(210,13,23,.13) 0 5.8%,transparent 5.8% 11.6%),linear-gradient(180deg,#fff,#f3ece2)",
    hat: <g {...st}>
      <path d="M36 56 Q12 52 18 32 Q24 16 42 22 Q46 4 62 5 Q78 5 80 21 Q98 16 103 33 Q106 52 84 56 L84 82 Q60 89 36 82 Z" fill="#fff" />
      <path d="M36 68 Q60 75 84 68" fill="none" /><path d="M48 60 V44 M60 62 V40 M72 60 V44" fill="none" stroke="#b9bec6" />
    </g>,
  },
  {
    key: "arlequin", label: "Arlequín", line: "MID", dark: true, edge: "#d5af32", accent: "#ffe08a",
    face: "linear-gradient(180deg,rgba(0,0,0,.05) 40%,rgba(0,0,0,.62) 62%),repeating-conic-gradient(from 28deg at 50% 50%,#d20d17 0 34.5%,#101010 0 50%) 0 0/25% 21%",
    hat: <g {...st}>
      <path d="M60 30 Q34 -2 12 34 Q30 30 34 72 L60 76 Z" fill="#d20d17" /><path d="M60 30 Q86 -2 108 34 Q90 30 86 72 L60 76 Z" fill="#1b1b1b" stroke="#d5af32" />
      <path d="M36 70 Q44 26 60 6 Q76 26 84 70 Z" fill="#d5af32" />
      <circle cx="12" cy="38" r="6.5" fill="#ffe08a" /><circle cx="108" cy="38" r="6.5" fill="#ffe08a" /><circle cx="60" cy="5" r="6.5" fill="#ffe08a" />
      <path d="M31 68 Q60 60 89 68 L88 82 Q60 74 32 82 Z" fill="#fff" />
    </g>,
  },
  {
    key: "pirata", label: "Pirata", line: "FWD", dark: true, edge: "#d9b26a", accent: "#ffe0a0",
    face: "radial-gradient(ellipse at 50% 110%,#0a2230 0 40%,transparent 40.5%),radial-gradient(ellipse at 20% 104%,#12384c 0 38%,transparent 38.5%),radial-gradient(circle at 84% 18%,#f6e7b8 0 9%,transparent 9.5%),linear-gradient(180deg,#27566b,#173a4c 60%,#0c212d)",
    hat: <g {...st}>
      <path d="M10 66 Q18 60 24 44 Q34 8 60 10 Q86 8 96 44 Q102 60 110 66 Q90 84 60 78 Q30 84 10 66 Z" fill="#1b1b1b" stroke="#d9b26a" />
      <path d="M18 66 Q36 74 60 69 Q84 74 102 66" fill="none" stroke="#d9b26a" strokeWidth={2.4} />
      <path d="M44 56 L76 36 M44 36 L76 56" stroke="#fff" strokeWidth={5} />
      <path d="M48 36 Q48 24 60 24 Q72 24 72 36 Q72 44 67 46 V52 H53 V46 Q48 44 48 36 Z" fill="#fff" strokeWidth={1.6} />
      <circle cx="55" cy="37" r="3.4" fill={N} stroke="none" /><circle cx="65" cy="37" r="3.4" fill={N} stroke="none" /><path d="M58 47 V52 M62 47 V52" strokeWidth={1.4} />
    </g>,
  },
  {
    key: "superheroe", label: "Superhéroe", line: "FWD", dark: true, edge: "#ffd34d", accent: "#ffd34d",
    face: "radial-gradient(circle,rgba(255,255,255,.22) 0 22%,transparent 24%) 0 0/7% 5%,linear-gradient(180deg,rgba(6,20,60,0) 45%,rgba(6,20,60,.75) 70%),repeating-conic-gradient(from 0deg at 56% 32%,#1f63d1 0 15deg,#174aa3 15deg 30deg)",
    hat: <g {...st}>
      <path d="M12 44 Q32 34 60 46 Q88 34 108 44 Q110 78 84 78 Q68 78 60 66 Q52 78 36 78 Q10 78 12 44 Z" fill="#d20d17" />
      <path d="M26 56 Q38 50 50 60 Q46 68 38 68 Q27 67 26 56 Z" fill="#fff" /><path d="M94 56 Q82 50 70 60 Q74 68 82 68 Q93 67 94 56 Z" fill="#fff" />
      <path d="M66 4 L44 30 H58 L52 50 L78 21 H63 Z" fill="#ffd34d" />
    </g>,
  },
  {
    key: "vaquero", label: "Vaquero", line: "FWD", dark: false, edge: "#6b3b1a", accent: "#4a2008",
    face: "radial-gradient(circle at 82% 18%,#fff2c4 0 10%,transparent 10.5%),radial-gradient(ellipse at 20% 112%,#e8904a 0 45%,transparent 45.5%),radial-gradient(ellipse at 88% 112%,#e27f38 0 42%,transparent 42.5%),linear-gradient(180deg,#ffc56b,#f39a4a)",
    hat: <g {...st}>
      <path d="M34 66 Q36 18 48 14 Q56 12 60 20 Q64 12 72 14 Q84 18 86 66 Z" fill="#8f5527" />
      <path d="M4 52 Q14 64 34 62 Q60 56 86 62 Q106 64 116 52 Q112 82 60 82 Q8 82 4 52 Z" fill="#a4652f" />
      <path d="M35 56 Q60 49 85 56 L86 65 Q60 58 34 65 Z" fill="#d20d17" />
      <path d="M60 50 l2.6 5 5.6 .7 -4.1 3.9 1 5.5 -5.1 -2.7 -5.1 2.7 1 -5.5 -4.1 -3.9 5.6 -.7 Z" fill="#ffd34d" strokeWidth={1.5} />
    </g>,
  },
];

export function Gorro({ d, className, style }: { d: Disfraz; className?: string; style?: React.CSSProperties }) {
  return <svg aria-hidden viewBox="0 -8 120 104" className={className} style={{ overflow: "visible", ...style }}>{d.hat}</svg>;
}
