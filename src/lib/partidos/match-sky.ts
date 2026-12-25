/**
 * 5.35.0 · El cielo de la portada del partido: qué se dibuja (lluvia, niebla, helada…) según la previsión.
 * Sin dependencias del servidor, para poder probarlo. Lo pinta components/matches/match-sky.tsx.
 */
import { HOT, WINDY, skyOf, weatherLabel, type MatchWeather } from "./weather.ts";

export type SkyKind = "clear" | "cloud" | "rain" | "storm" | "snow" | "fog";
export type SkyScene = {
  kind: SkyKind;
  night: boolean;
  /** Lluvia (o nieve) con ganas. */
  heavy: boolean;
  /** Helada: el césped sale blanco. */
  frost: boolean;
  windy: boolean;
  hot: boolean;
};

/** Con 2 grados o menos en el termómetro (que mide a 2 metros), en la hierba suele haber helado. */
const FROST = 2;

export function skyScene(w: MatchWeather): SkyScene {
  // La misma regla que el texto: un código de lluvia con probabilidad baja se enseña como nublado
  const code = skyOf(w).text === weatherLabel(w.code).text ? w.code : 3;
  let kind: SkyKind = "clear";
  if (code >= 95) kind = "storm";
  else if ((code >= 71 && code <= 77) || code === 85 || code === 86) kind = "snow";
  else if (code >= 51 && code <= 82) kind = "rain";
  // El consejo ya dice «lo más probable es que llueva»: la portada, también
  else if (w.rain >= 60) kind = "rain";
  else if (code === 45 || code === 48) kind = "fog";
  else if (code === 3) kind = "cloud";
  return {
    kind,
    night: w.night,
    heavy: kind === "storm" || code === 65 || code === 67 || code === 75 || code === 82 || code === 86,
    // Con la mínima del día no vale: el partido no es de madrugada
    frost: kind !== "snow" && w.temp <= FROST,
    windy: (w.wind ?? 0) >= WINDY,
    hot: w.temp >= HOT,
  };
}

const base: MatchWeather = { hour: null, temp: 14, min: null, max: null, rain: 0, wind: 8, code: 0, night: false };
/** Para ver cada cielo sin esperar a que haga ese tiempo: Inicio con ?cielo=lluvia (solo superadministradores). */
export const SKY_PREVIEW: Record<string, MatchWeather> = {
  sol: { ...base, temp: 19 },
  noche: { ...base, temp: 9, night: true },
  nublado: { ...base, code: 3 },
  lluvia: { ...base, temp: 10, rain: 85, code: 63, wind: 18, night: true },
  tormenta: { ...base, temp: 16, rain: 90, code: 95, wind: 34, night: true },
  nieve: { ...base, temp: 0, rain: 80, code: 73 },
  niebla: { ...base, temp: 4, rain: 5, code: 45, wind: 3 },
  helada: { ...base, temp: 0, wind: 4 },
  viento: { ...base, temp: 12, wind: 45, code: 2 },
};
