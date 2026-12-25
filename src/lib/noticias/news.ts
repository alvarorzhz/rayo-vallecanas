/**
 * v4.0.0 · La Voz del Rayo, el periódico del club.
 * Tipos, etiquetas, el formato del texto y el prompt para la IA (sin dependencias del servidor).
 */

export type NewsKind = "cronica" | "previa" | "entrevista" | "comunicado" | "promocion";
export type NewsStatus = "draft" | "published";

export type Article = {
  id: string;
  kind: NewsKind;
  title: string;
  kicker: string | null;
  summary: string | null;
  body: string;
  match_id: string | null;
  player_id: string | null;
  /** Promoción: el patrocinador del que se habla (4.3.0). */
  sponsor_id?: string | null;
  cover_url: string | null;
  cover_caption: string | null;
  byline: string;
  ai_notes: string | null;
  featured: boolean;
  is_public?: boolean;
  public_slug?: string | null;
  public_at?: string | null;
  /** 4.27.0 · La rueda de prensa de Don Rayo (solo crónicas). */
  press_text?: string | null;
  press_audio_url?: string | null;
  press_cues?: unknown;
  press_at?: string | null;
  status: NewsStatus;
  published_at: string | null;
  notified_at: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

export const NEWS_NAME = "La Voz del Rayo";

/** Reacciones de las noticias (las mismas que admite la base de datos). */
export const REACTIONS = ["⚡", "🔥", "👏", "😂", "😮"] as const;
export type Reaction = (typeof REACTIONS)[number];
export const REACTION_LABEL: Record<Reaction, string> = { "⚡": "Rayo", "🔥": "Fuego", "👏": "Aplausos", "😂": "Risas", "😮": "Sorpresa" };

/** Recuento de reacciones de una noticia: cuántas de cada, quién y la mía. */
export function tallyReactions(rows: { emoji: string; user_id: string; name?: string | null }[], me: string) {
  const counts = Object.fromEntries(REACTIONS.map((r) => [r, 0])) as Record<Reaction, number>;
  const names = Object.fromEntries(REACTIONS.map((r) => [r, [] as string[]])) as Record<Reaction, string[]>;
  let mine: Reaction | null = null;
  for (const r of rows) {
    if (!(REACTIONS as readonly string[]).includes(r.emoji)) continue;
    const e = r.emoji as Reaction;
    counts[e]++;
    if (r.name) names[e].push(r.name);
    if (r.user_id === me) mine = e;
  }
  return { counts, names, mine, total: REACTIONS.reduce((n, r) => n + counts[r], 0) };
}

export const KINDS: { key: NewsKind; label: string; plural: string; hint: string; needs: "match" | "player" | "sponsor" | null }[] = [
  { key: "cronica", label: "Crónica", plural: "Crónicas", hint: "Lo que pasó en el partido. La ficha técnica sale sola del acta.", needs: "match" },
  { key: "previa", label: "Previa", plural: "Previas", hint: "Cómo llegamos al próximo partido: rival, clasificación y convocatoria.", needs: "match" },
  { key: "entrevista", label: "Entrevista", plural: "Entrevistas", hint: "Preguntas y respuestas con un jugador de la plantilla.", needs: "player" },
  { key: "comunicado", label: "Comunicado oficial", plural: "Comunicados", hint: "Un anuncio oficial del club, firmado por la directiva.", needs: null },
  { key: "promocion", label: "Promoción", plural: "Promociones", hint: "Para dar a conocer a un patrocinador: su negocio, una oferta o un evento.", needs: "sponsor" },
];
export const KIND_LABEL = Object.fromEntries(KINDS.map((k) => [k.key, k.label])) as Record<NewsKind, string>;
export const kindOf = (s?: string | null): NewsKind | null => KINDS.find((k) => k.key === s)?.key ?? null;
/** Firma por defecto de cada tipo. */
export const DEFAULT_BYLINE: Record<NewsKind, string> = {
  cronica: "Redacción",
  previa: "Redacción",
  entrevista: "Redacción",
  comunicado: "La directiva",
  promocion: "Redacción",
};

// ------------------------------------------------------------------ Texto
/**
 * El cuerpo se escribe como texto normal:
 * · Una línea en blanco separa párrafos.
 * · «## Ladillo» pone un subtítulo.
 * · «> Frase» la destaca como cita grande; con « — Iván» detrás, dice de quién es (5.41.0).
 * · «⚡ Titular: detalle» es una clave de «El partido en 20 segundos» (5.41.0).
 * · «P: …» y «R: …» son pregunta y respuesta (entrevistas).
 * · **así** va en negrita.
 * · «![Pie de foto](https://…)» en su propia línea mete una foto.
 */
export type Block =
  | { t: "p"; text: string }
  | { t: "h"; text: string }
  | { t: "quote"; text: string; by?: string }
  | { t: "key"; text: string }
  | { t: "q"; text: string }
  | { t: "a"; text: string }
  | { t: "img"; url: string; text: string };

/**
 * 5.41.0 · «La frase — Iván, dorsal 14» → la frase y quién la dice. Solo cuenta como nombre algo corto, que empiece por
 * mayúscula o número y sin punto final: así una frase con una raya en medio se queda entera.
 */
export function splitQuote(raw: string): { text: string; by?: string } {
  const bare = (s: string) => s.trim().replace(/^[«"“]|[»"”]$/g, "").trim();
  const m = raw.trim().match(/^(.+?)\s+—\s+([\p{Lu}\p{N}][^—.!?»”"]{0,39})$/u);
  return m && bare(m[1]) && m[2].trim().split(/\s+/).length <= 6 ? { text: bare(m[1]), by: m[2].trim() } : { text: bare(raw) };
}

export function parseBody(body: string): Block[] {
  const out: Block[] = [];
  const chunks = body.replace(/\r\n?/g, "\n").split(/\n\s*\n/);
  for (const chunk of chunks) {
    const lines = chunk.split("\n").map((l) => l.trim()).filter(Boolean);
    let para: string[] = [];
    const flush = () => {
      if (para.length) out.push({ t: "p", text: para.join(" ") });
      para = [];
    };
    for (const line of lines) {
      let m: RegExpMatchArray | null;
      if ((m = line.match(/^!\[([^\]]*)\]\((https?:\/\/[^\s)]+)\)$/))) { flush(); out.push({ t: "img", url: m[2], text: m[1].trim() }); }
      else if ((m = line.match(/^#{1,3}\s+(.+)$/))) { flush(); out.push({ t: "h", text: m[1] }); }
      else if ((m = line.match(/^>\s*(.+)$/))) { flush(); out.push({ t: "quote", ...splitQuote(m[1]) }); }
      else if ((m = line.match(/^⚡\uFE0F?\s*(.+)$/))) { flush(); out.push({ t: "key", text: m[1] }); }
      else if ((m = line.match(/^(?:\*\*)?P(?:regunta)?\s*[:.\-–](?:\*\*)?\s*(.+)$/i))) { flush(); out.push({ t: "q", text: m[1] }); }
      else if ((m = line.match(/^(?:\*\*)?R(?:espuesta)?\s*[:.\-–](?:\*\*)?\s*(.+)$/i))) { flush(); out.push({ t: "a", text: m[1] }); }
      else para.push(line);
    }
    flush();
  }
  return out;
}

/** Trozos de una línea con su negrita (**así**). */
export function inline(text: string): { text: string; bold: boolean }[] {
  return text.split(/(\*\*[^*]+\*\*)/).filter(Boolean).map((s) => (s.startsWith("**") && s.endsWith("**") && s.length > 4 ? { text: s.slice(2, -2), bold: true } : { text: s, bold: false }));
}

/** Texto sin marcas (para avisos, resúmenes y tiempo de lectura). */
export const plainText = (body: string) =>
  parseBody(body).filter((b) => b.t !== "img" && b.t !== "key").map((b) => b.text.replace(/\*\*/g, "")).join(" ").trim();

/** Fotos metidas en el texto. */
export const bodyImages = (body: string) => parseBody(body).flatMap((b) => (b.t === "img" ? [b.url] : []));

/** Línea que mete una foto en el texto. */
export const imageLine = (url: string, caption = "") => `![${caption.replace(/[[\]\n]/g, " ").trim()}](${url})`;

/** Minutos de lectura (200 palabras por minuto, como mínimo 1). */
export function readingMinutes(...texts: (string | null | undefined)[]) {
  const words = texts.filter(Boolean).join(" ").split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / 200));
}

/** Entradilla o, si no hay, el principio del texto. */
export function teaser(a: Pick<Article, "summary" | "body">, max = 160) {
  const t = (a.summary?.trim() || plainText(a.body)).replace(/\s+/g, " ");
  return t.length > max ? t.slice(0, max - 1).replace(/\s+\S*$/, "") + "…" : t;
}

// ------------------------------------------------------------------ IA
/** Lo que sabe la app del partido. Los jugadores, siempre por su apodo (nombre de la camiseta). */
export type MatchFacts = {
  rival: string;
  home: boolean;
  date: string;            // «domingo, 15 de noviembre»
  competition: string;     // «Liga», «Copa»…
  round: string | null;
  venue: string | null;
  kickoff: string | null;
  played: boolean;
  goalsFor: number | null;
  goalsAgainst: number | null;
  scorers: { name: string; goals: number }[];
  ownGoals: number;        // goles en propia puerta del rival
  assists: { name: string; count: number }[];
  starters: string[];
  subs: string[];
  goalkeeper: string | null;
  cards: { name: string; yellows: number; red: boolean }[];
  mvp: string | null;
  usRank: { pos: number; points: number; total: number } | null;
  rivalRank: { pos: number; points: number; total: number } | null;
  callup: string[];        // convocados que van (previa)
  form: string | null;     // «VVEDV», del más antiguo al más reciente
  /** 4.35.0 · Jugadores de la plantilla que cumplen años el día del partido (apodos). */
  birthdays?: string[];
};

export type PlayerFacts = {
  name: string;
  position: string;
  number: number | null;
  season: string;
  stats: { apps: number; goals: number; assists: number; mvps: number };
};

export type PromptInput = {
  kind: NewsKind;
  match?: MatchFacts | null;
  player?: PlayerFacts | null;
  /** Promoción: solo el nombre comercial, si es principal o colaborador y su web. */
  sponsor?: SponsorFacts | null;
  notes?: string | null;
  club?: string;
  /** 5.3.0 · Enfoque de la pieza, para que no salgan todas iguales (ver `pickAngle`). */
  angle?: string | null;
};
export type SponsorFacts = { name: string; main: boolean; website: string | null };

const list = (xs: string[]) => (xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} y ${xs[xs.length - 1]}`);

/** Marcador escrito como en la prensa: local primero. */
export function scoreLine(m: Pick<MatchFacts, "home" | "rival" | "goalsFor" | "goalsAgainst">, club = "Rayo Vallecañas") {
  if (m.goalsFor == null || m.goalsAgainst == null) return m.home ? `${club} - ${m.rival}` : `${m.rival} - ${club}`;
  return m.home ? `${club} ${m.goalsFor}-${m.goalsAgainst} ${m.rival}` : `${m.rival} ${m.goalsAgainst}-${m.goalsFor} ${club}`;
}

export function matchLines(m: MatchFacts, club: string): string[] {
  const l: string[] = [];
  l.push(`- Partido: ${m.home ? `${club} (local) contra ${m.rival}` : `${m.rival} (local) contra ${club} (visitante)`}.`);
  l.push(`- Competición: ${m.competition}${m.round ? `, ${m.round}` : ""}. Fútbol 7 amateur.`);
  l.push(`- Fecha: ${m.date}${m.kickoff ? ` a las ${m.kickoff}` : ""}${m.venue ? `, en ${m.venue}` : ""}.`);
  if (m.played && m.goalsFor != null && m.goalsAgainst != null) {
    const res = m.goalsFor > m.goalsAgainst ? "victoria" : m.goalsFor < m.goalsAgainst ? "derrota" : "empate";
    l.push(`- Resultado final: ${scoreLine(m, club)} (${res} del ${club}).`);
    const goals = m.scorers.map((s) => (s.goals > 1 ? `${s.name} (${s.goals})` : s.name));
    if (m.ownGoals) goals.push(m.ownGoals > 1 ? `${m.ownGoals} en propia puerta del rival` : "uno en propia puerta del rival");
    if (goals.length) l.push(`- Goles del ${club}: ${list(goals)}.`);
    else if (m.goalsFor > 0) l.push(`- Goleadores del ${club}: sin apuntar.`);
    if (m.assists.length) l.push(`- Asistencias: ${list(m.assists.map((a) => (a.count > 1 ? `${a.name} (${a.count})` : a.name)))}.`);
    const cards = m.cards.map((c) => `${c.name} (${c.red ? "roja" : c.yellows > 1 ? `${c.yellows} amarillas` : "amarilla"})`);
    if (cards.length) l.push(`- Tarjetas: ${list(cards)}.`);
    if (m.mvp) l.push(`- MVP del partido (votado por el propio equipo): ${m.mvp}.`);
  } else {
    if (m.callup.length) l.push(`- Convocados que han confirmado: ${list(m.callup)}.`);
  }
  if (m.birthdays?.length) l.push(`- Cumple${m.birthdays.length > 1 ? "n" : ""} años el día del partido: ${list(m.birthdays)}. Es un partido de cumpleaños.`);
  if (m.usRank) l.push(`- Clasificación del ${club}: ${m.usRank.pos}º de ${m.usRank.total} equipos, con ${m.usRank.points} puntos.`);
  if (m.rivalRank) l.push(`- Clasificación del ${m.rival}: ${m.rivalRank.pos}º con ${m.rivalRank.points} puntos.`);
  if (m.form) l.push(`- Últimos resultados del ${club} (del más antiguo al más reciente, V=victoria, E=empate, D=derrota): ${m.form}.`);
  return l;
}

const TASK: Record<NewsKind, string> = {
  cronica: "Escribe la crónica del partido para el periódico del club.",
  previa: "Escribe la previa del próximo partido para el periódico del club.",
  entrevista: "Prepara una entrevista con un jugador para el periódico del club. Si en mis notas hay respuestas del jugador, úsalas tal cual (puedes pulir la redacción, sin cambiar el sentido). Si no las hay, propón entre 6 y 8 preguntas y deja cada respuesta como «R: (respuesta del jugador)».",
  comunicado: "Redacta un comunicado oficial del club a partir de mis notas.",
  promocion: "Escribe una pieza promocional sobre un patrocinador del club para el periódico del club.",
};
const TONE: Record<NewsKind, string> = {
  cronica: "Tono de prensa deportiva local: cercano, con emoción y algo de épica de barrio, pero creíble. Entre 250 y 450 palabras.",
  previa: "Tono de prensa deportiva local, con ganas de partido. Entre 180 y 320 palabras.",
  entrevista: "Tono cercano y con humor sano. Una introducción corta de 2 o 3 frases y después las preguntas y respuestas.",
  comunicado: "Tono institucional, claro y breve (entre 80 y 200 palabras). Sin adornos ni emojis.",
  promocion: "Tono cercano y agradecido, de barrio, que invite a conocer el negocio sin sonar a anuncio exagerado. Entre 120 y 250 palabras. No inventes precios, horarios, ofertas ni direcciones que no estén en mis notas.",
};

/**
 * 5.3.0 · Enfoques para la crónica y la previa (Alvaro: «que no todas parezcan lo mismo»).
 * Cada borrador se pide con uno distinto al azar; la IA lo adapta a lo que de verdad pasó.
 */
export const ANGLES: Partial<Record<NewsKind, string[]>> = {
  cronica: [
    "Empieza por el final: el pitido del árbitro y cómo quedó el marcador (o el momento decisivo, si está en mis notas), y luego cuenta cómo se llegó ahí.",
    "Cuéntala desde la grada: como si la escribiera un aficionado de toda la vida del barrio, con su forma de ver el partido.",
    "Ponle un protagonista: el goleador, el MVP o el portero. Gira la crónica alrededor de él sin olvidar al resto del equipo.",
    "Escríbela como un pequeño relato en tres actos (planteamiento, nudo y desenlace), con un subtítulo para cada acto.",
    "Empieza por lo que el resultado significa en la tabla y la racha, y después baja al partido.",
    "Arranca con una imagen o metáfora futbolera potente (una tormenta, una batalla, una fiesta, un trámite…) que encaje con el resultado y sosténla con gracia en todo el texto.",
    "Tono de radio de los domingos: frases cortas, ritmo, emoción, como si se narrara en directo.",
    "Escríbela con humor y algo de ironía (sin burlarse del rival ni de nadie del equipo), sobre todo si el partido tuvo algo curioso.",
  ],
  previa: [
    "Empieza por lo que nos jugamos en la tabla y por qué este partido importa.",
    "Ponle cara al rival: qué tal le va, cómo llega y por qué hay que tomárselo en serio.",
    "Escríbela como la cuenta atrás de un día de partido, desde que suena el despertador hasta el pitido inicial.",
    "Tono de arenga: que entren ganas de ir a jugar o a ver el partido.",
    "Empieza por la racha del equipo y lo que dice de cómo llegamos.",
  ],
};

/** Un enfoque al azar para la pieza (null si el tipo no tiene). */
export function pickAngle(kind: NewsKind, rnd: () => number = Math.random): string | null {
  const list = ANGLES[kind];
  return list?.length ? list[Math.floor(rnd() * list.length) % list.length] : null;
}

/** Prompt listo para pegar en ChatGPT, Gemini o Claude. Solo lleva apodos, nunca nombres completos ni datos personales. */
export function buildPrompt({ kind, match, player, sponsor, notes, club = "Rayo Vallecañas", angle }: PromptInput): string {
  const l: string[] = [];
  l.push(`Eres el redactor de «${NEWS_NAME}», el periódico del ${club}, un equipo amateur de fútbol 7 de Salamanca (colores rojo, negro y dorado).`);
  l.push(TASK[kind]);
  l.push("");
  if (match) {
    l.push("DATOS DEL PARTIDO (son los únicos datos reales: no inventes otros):");
    l.push(...matchLines(match, club));
    l.push("");
  }
  if (player) {
    l.push("EL ENTREVISTADO:");
    l.push(`- ${player.name}${player.number != null ? `, dorsal ${player.number}` : ""}, ${player.position.toLowerCase()}.`);
    const s = player.stats;
    l.push(`- Temporada ${player.season}: ${s.apps} partidos, ${s.goals} goles, ${s.assists} asistencias, ${s.mvps} veces MVP.`);
    l.push("");
  }
  if (sponsor) {
    l.push("EL PATROCINADOR:");
    l.push(`- ${sponsor.name}, ${sponsor.main ? "patrocinador principal" : "colaborador"} del ${club}.`);
    if (sponsor.website) l.push(`- Web: ${sponsor.website}`);
    l.push("");
  }
  const n = notes?.trim();
  if (n) {
    l.push("MIS NOTAS (lo que vimos y lo que quiero contar; tienen prioridad):");
    l.push(n);
    l.push("");
  } else if (kind === "comunicado") {
    l.push("MIS NOTAS: (escribe aquí qué quiere comunicar el club)");
    l.push("");
  } else if (kind === "promocion") {
    l.push("MIS NOTAS: (escribe aquí qué quieres contar del patrocinador: qué hace, alguna oferta, un evento…)");
    l.push("");
  }
  l.push("REGLAS:");
  l.push(`- ${TONE[kind]}`);
  if (kind === "cronica" || kind === "previa") {
    if (angle) l.push(`- Enfoque de esta ${kind === "cronica" ? "crónica" : "previa"}: ${angle}`);
    l.push("- Sé creativo y que no parezca escrita con plantilla: titular con gancho (un juego de palabras, una imagen, un guiño al barrio), un arranque que no sea el resultado tal cual y un cierre con chispa. Varía la estructura y el vocabulario.");
    l.push("- Evita frases hechas gastadas como «en un partido vibrante», «se llevó los tres puntos», «con un ambiente inmejorable», «los pupilos» o empezar con «En la jornada de…».");
  }
  if (kind === "cronica" || kind === "previa") l.push("- Es fútbol 7: siete contra siete y partes más cortas. No hables de noventa minutos ni de once jugadores.");
  l.push("- No inventes minutos, jugadas, lesiones, declaraciones ni nombres que no estén arriba. Si falta algo, no lo cuentes. Si usas una cita destacada (> ), que sea una frase de mis notas, nunca una declaración inventada. Si mis notas dicen quién la dijo, ponlo detrás con una raya: «> La frase — Nombre».");
  l.push("- Nombra a los jugadores solo por el nombre que aparece arriba (es su apodo).");
  l.push("- En español de España. Sin emojis ni hashtags.");
  l.push("");
  l.push("DEVUELVE EXACTAMENTE ESTE FORMATO, sin nada antes ni después:");
  l.push("ANTETÍTULO: (2 a 5 palabras)");
  l.push(kind === "cronica" || kind === "previa" ? `TITULAR: (como mucho 7 palabras y sin el nombre del ${club}: ya se sabe de quién hablamos)` : "TITULAR: (como mucho 12 palabras)");
  l.push("ENTRADILLA: (una o dos frases que resuman la noticia)");
  l.push("CUERPO:");
  l.push(kind === "entrevista"
    ? "(introducción y después cada pregunta en una línea que empiece por «P: » y su respuesta en otra que empiece por «R: »)"
    : `${kind === "cronica" || kind === "previa" ? `(empieza por tres claves ${kind === "cronica" ? "del partido" : "de la previa"}, cada una en su línea y con este formato: «⚡ Titular de 2 a 5 palabras: una frase corta que lo explica». Después, el texto)\n` : ""}(párrafos separados por una línea en blanco; si quieres un subtítulo, una línea que empiece por «## »; para destacar una frase, una línea que empiece por «> »)`);
  return l.join("\n");
}

/** Lee la respuesta de la IA (con o sin negritas, mayúsculas o tildes) y la reparte por los campos. */
export function parseAiReply(raw: string): { kicker?: string; title?: string; summary?: string; body?: string } | null {
  const text = raw.replace(/\r\n?/g, "\n").replace(/^```\w*\n?|```\s*$/g, "").trim();
  if (!text) return null;
  const label = (k: string) => new RegExp(`^\\s*(?:[*_#>\\s]*)${k}(?:[*_\\s]*)[:：](?:[*_]*)\\s*(.*)$`, "i");
  const KEYS: [keyof NonNullable<ReturnType<typeof parseAiReply>>, string][] = [
    ["kicker", "ANTET[IÍ]TULO"], ["title", "TITULAR"], ["summary", "ENTRADILLA"], ["body", "CUERPO"],
  ];
  const out: Record<string, string[]> = {};
  let cur: string | null = null;
  for (const line of text.split("\n")) {
    const hit = KEYS.find(([, k]) => label(k).test(line));
    if (hit) {
      cur = hit[0];
      out[cur] = [line.match(label(hit[1]))![1]];
    } else if (cur) out[cur].push(line);
  }
  const clean = (s?: string[]) => s?.join("\n").replace(/^\s*\(|\)\s*$/g, "").trim().replace(/^\*\*([\s\S]+)\*\*$/, "$1").trim() || undefined;
  const res = { kicker: clean(out.kicker), title: clean(out.title), summary: clean(out.summary), body: out.body ? out.body.join("\n").trim() || undefined : undefined };
  // Sin el formato pedido: todo el texto va al cuerpo
  if (!res.title && !res.body) return { body: text };
  if (res.title) res.title = res.title.replace(/\.$/, "").replace(/^[«"“]|[»"”]$/g, "").trim();
  return res;
}

/** Horas que una pieza destacada abre Inicio como la portada del periódico. */
export const FEATURED_HOURS = 48;
export const isFeaturedNow = (a: Pick<Article, "featured" | "status" | "published_at">, now = new Date()) =>
  a.featured && a.status === "published" && !!a.published_at && now.getTime() - new Date(a.published_at).getTime() < FEATURED_HOURS * 3_600_000;

// ------------------------------------------------------------------ Validación
export type ArticleDraft = {
  kind: NewsKind;
  title: string;
  kicker: string | null;
  summary: string | null;
  body: string;
  match_id: string | null;
  player_id: string | null;
  sponsor_id: string | null;
  cover_caption: string | null;
  byline: string;
  ai_notes: string | null;
  featured: boolean;
};

const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const uuidOrNull = (v: unknown) => (typeof v === "string" && /^[0-9a-f-]{36}$/i.test(v) ? v : null);

/** Comprueba lo que llega del formulario. `publish`: además exige lo necesario para publicar. */
export function readDraft(f: { get: (k: string) => unknown }, publish: boolean): { draft?: ArticleDraft; error?: string } {
  const kind = kindOf(str(f.get("kind"), 20));
  if (!kind) return { error: "Elige el tipo de pieza" };
  const title = str(f.get("title"), 140);
  if (title.length < 3) return { error: "Escribe el titular" };
  const meta = KINDS.find((k) => k.key === kind)!;
  const match_id = meta.needs === "match" ? uuidOrNull(f.get("match_id")) : null;
  const player_id = meta.needs === "player" ? uuidOrNull(f.get("player_id")) : null;
  const sponsor_id = meta.needs === "sponsor" ? uuidOrNull(f.get("sponsor_id")) : null;
  const body = str(f.get("body"), 30000);
  if (publish) {
    if (meta.needs === "match" && !match_id) return { error: `Elige el partido de la ${meta.label.toLowerCase()}` };
    if (meta.needs === "player" && !player_id) return { error: "Elige al jugador entrevistado" };
    if (meta.needs === "sponsor" && !sponsor_id) return { error: "Elige el patrocinador de la promoción" };
    if (body.length < 40) return { error: "El texto es demasiado corto para publicarlo" };
  }
  return {
    draft: {
      kind,
      title,
      kicker: str(f.get("kicker"), 60) || null,
      summary: str(f.get("summary"), 500) || null,
      body,
      match_id,
      player_id,
      sponsor_id,
      cover_caption: str(f.get("cover_caption"), 140) || null,
      byline: str(f.get("byline"), 60).length >= 2 ? str(f.get("byline"), 60) : DEFAULT_BYLINE[kind],
      ai_notes: str(f.get("ai_notes"), 3000) || null,
      featured: f.get("featured") === "on",
    },
  };
}


// ------------------------------------------------------------------ Noticias públicas (4.1.0)
/** Enlace público a partir del titular: «El Rayo remonta» → «el-rayo-remonta-x7k2». El final evita choques. */
export function newsSlug(title: string, suffix: string) {
  const base = title.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/ñ/g, "n").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60).replace(/-+$/, "");
  const tail = suffix.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 8) || "rayo";
  return base.length >= 3 ? `${base}-${tail}` : `noticia-${tail}`;
}
export const isNewsSlug = (s: string) => /^[a-z0-9]+(-[a-z0-9]+)*$/.test(s) && s.length >= 4 && s.length <= 80;

// ------------------------------------------------------------------ Entrevistas en la app (4.2.0)
/** Una pregunta de la entrevista y lo que ha contestado el jugador (null si aún nada). */
export type InterviewQA = { q: string; a: string | null };
export type InterviewStatus = "pending" | "answered";
export const MAX_QUESTIONS = 12;
export const MAX_QUESTION = 300;
export const MAX_ANSWER = 2000;

/** Prompt para que la IA proponga preguntas. Solo lleva el apodo y los números de la temporada. */
export function buildQuestionsPrompt({ player, notes, club = "Rayo Vallecañas" }: { player: PlayerFacts; notes?: string | null; club?: string }): string {
  const l: string[] = [];
  l.push(`Eres el redactor de «${NEWS_NAME}», el periódico del ${club}, un equipo amateur de fútbol 7 de Salamanca.`);
  l.push("Vas a entrevistar a un jugador de la plantilla. Él mismo contestará las preguntas por escrito desde el móvil.");
  l.push("");
  l.push("EL ENTREVISTADO:");
  l.push(`- ${player.name}${player.number != null ? `, dorsal ${player.number}` : ""}, ${player.position.toLowerCase()}.`);
  const s = player.stats;
  l.push(`- Temporada ${player.season}: ${s.apps} partidos, ${s.goals} goles, ${s.assists} asistencias, ${s.mvps} veces MVP.`);
  const n = notes?.trim();
  if (n) {
    l.push("");
    l.push("MIS NOTAS (temas que me interesan; tienen prioridad):");
    l.push(n);
  }
  l.push("");
  l.push("REGLAS:");
  l.push("- Entre 6 y 8 preguntas cortas (como mucho 25 palabras cada una), de la más sencilla a la más personal.");
  l.push("- Tono cercano y con humor sano, de vestuario de barrio. Mezcla fútbol, el equipo y alguna pregunta divertida.");
  l.push("- No preguntes por datos personales (trabajo, familia, dirección, salud) ni des por hechas cosas que no estén arriba.");
  l.push("- Trátale de tú. En español de España. Sin emojis.");
  l.push("");
  l.push("DEVUELVE SOLO LAS PREGUNTAS, una por línea y empezando cada una por «P: », sin nada antes ni después.");
  return l.join("\n");
}

/** Saca las preguntas de lo que devuelve la IA (o de lo que se pegue): «P: …», «1. …», «- …» o una por línea. */
export function parseQuestions(raw: string): string[] {
  const lines = raw.replace(/\r\n?/g, "\n").replace(/^```\w*\n?|```\s*$/g, "").split("\n").map((x) => x.trim()).filter(Boolean);
  const marked = lines.filter((x) => /^(?:\*\*)?(?:P(?:regunta)?\s*\d*\s*[:.\-–]|\d+\s*[.)\-–]|[-*•]\s)/i.test(x));
  const pick = marked.length ? marked : lines;
  return pick
    .map((x) => x.replace(/^(?:\*\*)?(?:P(?:regunta)?\s*\d*\s*[:.\-–]|\d+\s*[.)\-–]|[-*•]\s)(?:\*\*)?\s*/i, "").replace(/\*\*/g, "").trim())
    .filter((x) => x.length >= 3 && !/^R(?:espuesta)?\s*[:.]/i.test(x))
    .map((x) => x.slice(0, MAX_QUESTION))
    .slice(0, MAX_QUESTIONS);
}

/** Comprueba las preguntas que llegan del editor (JSON con una lista de textos). */
export function readQuestions(raw: unknown): { questions?: string[]; error?: string } {
  let list: unknown;
  try {
    list = typeof raw === "string" ? JSON.parse(raw) : raw;
  } catch {
    return { error: "No se han podido leer las preguntas" };
  }
  if (!Array.isArray(list)) return { error: "No se han podido leer las preguntas" };
  const questions = list.map((q) => (typeof q === "string" ? q.replace(/\s+/g, " ").trim().slice(0, MAX_QUESTION) : "")).filter((q) => q.length >= 3);
  if (!questions.length) return { error: "Escribe al menos una pregunta" };
  if (questions.length > MAX_QUESTIONS) return { error: `Como mucho ${MAX_QUESTIONS} preguntas` };
  return { questions };
}

/** Al volver a mandar la entrevista, conserva lo ya contestado en las preguntas que no cambian. */
export function mergeAnswers(questions: string[], old: InterviewQA[] | null | undefined): InterviewQA[] {
  const prev = new Map((old ?? []).map((x) => [x.q.trim().toLowerCase(), x.a]));
  return questions.map((q) => ({ q, a: prev.get(q.trim().toLowerCase()) ?? null }));
}

/** Las preguntas y respuestas en el formato del texto de la noticia («P: …» / «R: …»). Las sin contestar no salen. */
export function interviewToBody(qas: InterviewQA[]): string {
  const one = (s: string) => s.replace(/\s*\n+\s*/g, " ").trim();
  return qas.filter((x) => x.a?.trim()).map((x) => `P: ${one(x.q)}\n\nR: ${one(x.a!)}`).join("\n\n");
}

/** Lo que se le pasa a la IA para pulir la entrevista: las respuestas del jugador tal cual. */
export function interviewNotes(qas: InterviewQA[]): string {
  const done = qas.filter((x) => x.a?.trim());
  if (!done.length) return "";
  return ["RESPUESTAS DEL JUGADOR (escritas por él mismo; respeta lo que dice):", interviewToBody(done)].join("\n");
}
