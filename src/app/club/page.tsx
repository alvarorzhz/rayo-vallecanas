import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AtSign, CalendarClock, CalendarPlus, ChevronRight, Handshake, MapPin, MessageCircle, Newspaper, Shirt as ShirtIcon, Swords, Thermometer } from "lucide-react";
import { Countdown } from "@/components/matches/countdown";
import { Crest } from "@/components/matches/crest";
import { MatchSky } from "@/components/matches/match-sky";
import { MastheadTitle } from "@/components/news/masthead";
import { StoryThumb } from "@/components/news/story";
import { JsonLd } from "@/components/seo/json-ld";
import { NEXT_TITLE, matchLd, matchMeta, nextMoment, type ClubMatch, type ClubScorer, type ClubWeb } from "@/lib/partidos/club-web";
import { skyScene } from "@/lib/partidos/match-sky";
import { fetchWeatherNow, skyOf, type MatchWeather } from "@/lib/partidos/weather";
import { OUTCOME_LABEL, hhmm, kickoffDate, longDay, mapsLink, outcomeOf, shortDay, sides } from "@/lib/partidos/matches";
import { loadPublicList } from "@/lib/noticias/news-public";
import { NEWS_NAME } from "@/lib/noticias/news";
import { CLUB } from "@/lib/comun/club";
import { CLUB_LD, HOME_GROUND, SITE_LD } from "@/lib/noticias/seo";
import type { ArticleCard } from "@/lib/noticias/news-queries";
import { getPublicStatus } from "@/lib/sistema/app-settings-server";
import { createPublicClient } from "@/lib/supabase/public";
import { ClubShell } from "./club-shell";
import "./club.css";

// Se prepara en cada visita: guardada hecha, el primero que entrara tras unos días vería un resultado ya caducado.
export const dynamic = "force-dynamic";

const DESCRIPTION = "Web oficial del Rayo Vallecañas, equipo de fútbol 7 de Salamanca: próximo partido, calendario, resultados, clasificación, dónde jugamos y las noticias de La Voz del Rayo.";
export const metadata: Metadata = {
  title: { absolute: "Rayo Vallecañas · Equipo de fútbol 7 de Salamanca" },
  description: DESCRIPTION,
  // 5.24.1 · Su dirección es la portada, «/»: /club enseña lo mismo a quien usa la app (src/proxy.ts)
  // 5.16.0 · Es la página del club en Google (además de aquí: next.config.ts, robots.ts y sitemap.ts)
  robots: { index: true, follow: true },
  alternates: { canonical: "/" },
  openGraph: { type: "website", url: "/", title: "Rayo Vallecañas", description: DESCRIPTION, siteName: "Rayo Vallecañas", locale: "es_ES" },
  twitter: { card: "summary_large_image", title: "Rayo Vallecañas", description: DESCRIPTION },
};

/** 5.17.0 · Quien abre la app instalada sin haber entrado cae aquí en la portada (src/proxy.ts): quiere el login, no la web. */
const INSTALLED = `if(location.pathname==="/"&&(navigator.standalone||matchMedia("(display-mode: standalone)").matches))location.replace("/login")`;

/**
 * 5.15.0 · Web pública del club. 5.16.0 · Y el acceso a La Voz. 5.18.0 · Calendario, resultados y clasificación van en sus páginas.
 * 5.40.0 · Con más vida: la foto del equipo con el cielo de ahora en Salamanca, el próximo partido (o, durante un día, el
 * resultado del último), los cinco últimos resultados, el goleador y «Juega con nosotros».
 */
export default async function ClubPage() {
  if ((await getPublicStatus()).public_closed) redirect("/mantenimiento");
  // Se pide ya, pero no se espera: si Open-Meteo tarda, la portada sale igual y el cielo entra después
  const weather = fetchWeatherNow();
  const [{ data, error }, news] = await Promise.all([
    createPublicClient().rpc("club_public"),
    // El periódico es un extra: si falla, la web sale igual
    loadPublicList(3).catch(() => [] as ArticleCard[]),
  ]);
  if (error) throw new Error(`Web del club: ${error.message}`);
  const { next, last, recent, scorers } = data as ClubWeb;

  return (
    <ClubShell path="/" backdrop={<TeamPhoto weather={weather} />}>
      <script dangerouslySetInnerHTML={{ __html: INSTALLED }} />
      <JsonLd data={[SITE_LD, CLUB_LD, ...[next && matchLd(next)].filter((x) => !!x)]} />

      <main className="relative">
        <div className="web-hero">
          <div className="web-ahora"><Suspense><WeatherNow weather={weather} /></Suspense></div>
          <section className="web-panel">
            {last ? <><Result m={last} />{next && <NextLine m={next} />}</> : next ? <Next m={next} /> : (
              <>
                <h2 className="sport web-tit">Volvemos pronto</h2>
                <p className="mt-3 text-white/85">Todavía no hay próximo partido. En cuanto se sepa, lo verás aquí.</p>
              </>
            )}
          </section>
        </div>
        {(recent.length > 0 || scorers.length > 0) && (
          <div className="web-datos">
            {recent.length > 0 && <Recent matches={recent} />}
            {scorers.length > 0 && <Scorers list={scorers} />}
          </div>
        )}
        <Join />
        <div className="web-fin">
          {news.length > 0 && <Paper news={news} />}
          <About />
        </div>
      </main>
    </ClubShell>
  );
}

type Sky = Promise<MatchWeather | null>;

/** 5.40.0 · La foto del equipo, con el tiempo que hace ahora encima (el mismo cielo que la portada del partido en la app). */
function TeamPhoto({ weather }: { weather: Sky }) {
  return (
    <div aria-hidden className="web-foto">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/portada/equipo-1600.webp" srcSet="/portada/equipo-1000.webp 1000w, /portada/equipo-1600.webp 1600w" sizes="(min-width: 900px) 1280px, 330px"
        alt="" width={1600} height={1200} fetchPriority="high" />
      <Suspense><SkyNow weather={weather} /></Suspense>
    </div>
  );
}
async function SkyNow({ weather }: { weather: Sky }) {
  const w = await weather;
  return w && <MatchSky s={skyScene(w)} />;
}
async function WeatherNow({ weather }: { weather: Sky }) {
  const w = await weather;
  return w && <p><Thermometer size={17} aria-hidden /> Ahora en Salamanca: {w.temp}°, {skyOf(w).text.toLowerCase()}</p>;
}

function Next({ m }: { m: ClubMatch }) {
  const moment = nextMoment(m);
  const ahead = moment === "week" || moment === "eve" || moment === "day";
  return (
    <>
      <Heading m={m} title={NEXT_TITLE[moment]} />
      <Teams m={m} />
      <Where m={m} />
      {ahead && m.kickoff && <div className="mt-4 flex justify-start"><Countdown to={kickoffDate(m).toISOString()} /></div>}
      {moment === "live" && <p className="sport mt-4 flex items-center gap-2 text-2xl font-black"><span className="md-live-dot" aria-hidden /> ¡Vamos, Rayo!</p>}
      {moment === "over" && <p className="mt-4 text-white/85">El partido ha terminado. En un rato, el resultado.</p>}
      <Actions />
    </>
  );
}

function Actions() {
  return (
    <div className="web-acc">
      <Link href="/club/partidos?calendario=1#calendario" prefetch={false} className="btn-primary"><CalendarPlus size={17} aria-hidden /> Al calendario</Link>
      <Link href="/club/juega" prefetch={false} className="btn bg-white/10 text-white ring-1 ring-white/25 hover:bg-white/20"><MessageCircle size={17} aria-hidden /> Escríbenos</Link>
    </div>
  );
}

function Result({ m }: { m: ClubMatch }) {
  const [a, b] = sides(m, m.rival);
  const o = outcomeOf(m);
  return (
    <>
      <Heading m={m} title={o === "W" ? "¡Victoria del Rayo!" : o === "D" ? "Empate" : "Derrota"} />
      <div className="mt-5 space-y-2.5 border-y border-white/20 py-3.5">
        {[a, b].map((t) => (
          <p key={t.us ? "us" : "rival"} className="flex items-center gap-3">
            <Crest us={t.us} rival={t.us ? null : m.rival} size={42} className="shrink-0" />
            <span className="sport min-w-0 flex-1 break-words text-2xl font-black leading-none">{t.name}</span>
            <span className={`sport shrink-0 text-5xl font-black leading-none tabular-nums ${t.us && o === "W" ? "text-dorado" : ""}`}>{t.goals}</span>
          </p>
        ))}
      </div>
      <Where m={m} />
    </>
  );
}

/** Con el resultado en portada, el próximo partido en una línea debajo. */
function NextLine({ m }: { m: ClubMatch }) {
  return (
    <div className="mt-5 flex items-center gap-3 rounded-2xl bg-white/[0.12] px-4 py-3 ring-1 ring-white/15">
      <Crest rival={m.rival} size={38} />
      <div className="min-w-0">
        <h2 className="text-sm font-bold text-dorado">Próximo partido</h2>
        <p className="font-bold leading-tight">{m.is_home ? "Contra" : "En casa de"} {m.rival.name}</p>
        <p className="text-sm text-white/80"><span className="inline-block first-letter:uppercase">{shortDay(m.match_date)}</span>, {hhmm(m.kickoff) ?? "hora por confirmar"}</p>
      </div>
    </div>
  );
}

function Heading({ m, title }: { m: ClubMatch; title: string }) {
  return (
    <>
      <h2 className="sport web-tit text-balance">{title}</h2>
      <p className="mt-2 text-[15px] font-bold text-white/85">{matchMeta(m)}</p>
    </>
  );
}

/** Los dos equipos con su nombre entero, el de casa primero: quien viene de fuera no conoce las siglas. */
function Teams({ m }: { m: ClubMatch }) {
  const [a, b] = sides(m, m.rival);
  const crest = (t: typeof a) => <Crest us={t.us} rival={t.us ? null : m.rival} size={t.us ? 66 : 62} />;
  return (
    <div className="web-duelo">
      <div className="web-escudos">{crest(a)}{crest(b)}</div>
      <p className="sport min-w-0 break-words text-[25px] font-black leading-none">{a.name}<span className="my-1 block text-[17px] text-white/75">contra</span>{b.name}</p>
    </div>
  );
}

function Where({ m }: { m: ClubMatch }) {
  const link = m.status === "scheduled" ? mapsLink(m) : null;
  const time = hhmm(m.kickoff);
  return (
    <div className="mt-4 space-y-1.5 text-[16.5px]">
      <p className="flex items-center gap-2.5"><CalendarClock size={18} aria-hidden className="shrink-0 text-dorado" />
        <span><span className="inline-block first-letter:uppercase">{longDay(m.match_date)}</span>{m.status === "scheduled" && (time ? <>, <b>{time}</b></> : ", hora por confirmar")}</span></p>
      {m.venue && <p className="flex items-center gap-2.5"><MapPin size={18} aria-hidden className="shrink-0 text-dorado" />
        {link ? <a href={link} target="_blank" rel="noopener" className="py-0.5 underline underline-offset-4 hover:text-dorado">{m.venue}<span className="sr-only"> (cómo llegar)</span></a> : m.venue}</p>}
    </div>
  );
}

/** 5.40.0 · Los cinco últimos, siempre a la vista, con las victorias en dorado. */
function Recent({ matches }: { matches: ClubMatch[] }) {
  return (
    <section>
      <h2 className="sport web-h2">Últimos resultados</h2>
      <ul className="web-res">
        {matches.map((m) => {
          const o = outcomeOf(m);
          return (
            <li key={`${m.match_date}-${m.kickoff}-${m.rival.name}`} className={o === "W" ? "web-gana" : undefined}>
              <Crest rival={m.rival} size={38} className="mx-auto" />
              <b><span aria-hidden>{m.goals_for}-{m.goals_against}</span><span className="sr-only">{o ? OUTCOME_LABEL[o].long : ""}, {m.goals_for} a {m.goals_against} contra</span></b>
              <small>{m.rival.name}</small>
            </li>
          );
        })}
      </ul>
      <p className="mt-3 flex items-baseline justify-between gap-3">
        <Link href="/club/partidos" prefetch={false} className="py-1 font-bold text-dorado underline underline-offset-4">Todos los partidos</Link>
        <span className="text-sm text-white/75">Goles del Rayo, primero</span>
      </p>
    </section>
  );
}

/** 5.40.0 · Quien más goles lleva, solo con mote, dorsal y goles. Si empatan, todos. */
function Scorers({ list }: { list: ClubScorer[] }) {
  return (
    <section>
      <h2 className="sport web-h2">{list.length > 1 ? "Los goleadores" : "El goleador"}</h2>
      {list.map((p) => (
        <div key={`${p.number}-${p.nickname}`} className="web-gol">
          <Shirt number={p.number} />
          <div className="min-w-0">
            <p className="web-mote">{p.nickname}</p>
            <p className="mt-2 text-[17px] text-white/85"><b className="text-[19px] text-dorado">{p.goals} goles</b> esta temporada</p>
          </div>
        </div>
      ))}
    </section>
  );
}

/** La camiseta del Rayo, blanca con el rayo rojo y el dorsal. */
function Shirt({ number }: { number: number | null }) {
  const id = `camiseta-${number ?? "x"}`;
  return (
    <svg viewBox="0 0 100 100" role="img" aria-label={number == null ? "Camiseta del Rayo" : `Dorsal ${number}`}>
      <defs><clipPath id={id}><path d="M32 6 6 20l9 24 11-5v55h48V39l11 5 9-24L68 6c-4 11-32 11-36 0z" /></clipPath></defs>
      <g clipPath={`url(#${id})`}><rect width="100" height="100" fill="#fff" /><path d="M78 0 48 46h13L22 100h38l22-52H69L100 0z" fill="#D20D17" /></g>
      <path d="M32 6c4 11 32 11 36 0" fill="none" stroke="#D5AF32" strokeWidth="4" />
      {number != null && <text x="50" y="74" textAnchor="middle" fill="#080808" stroke="#fff" strokeWidth="5" paintOrder="stroke" style={{ font: `italic 900 ${number > 9 ? 38 : 44}px var(--font-display)` }}>{number}</text>}
    </svg>
  );
}

const JOIN = [
  { to: "probar", icon: ShirtIcon, title: "Quiero probar", text: "Vente un día y nos conocemos" },
  { to: "amistoso", icon: Swords, title: "Pedir un amistoso", text: "Dinos equipo, día y campo" },
  { to: "patrocinar", icon: Handshake, title: "Patrocinar al Rayo", text: "Tu negocio, con el equipo" },
] as const;

/** 5.40.0 · La puerta para escribir al club: cada entrada abre el formulario ya puesto en lo suyo. */
function Join() {
  return (
    <section aria-labelledby="juega" className="web-juega">
      <h2 id="juega" className="sport">Juega con nosotros</h2>
      <p className="mt-2.5 max-w-[34em] text-[17px] leading-normal">¿Buscas equipo, rival o una camiseta donde poner tu negocio? Escríbenos y te contestamos.</p>
      <div className="web-ops">
        {JOIN.map((j) => (
          <Link key={j.to} href={`/club/juega?para=${j.to}`} prefetch={false}>
            <j.icon size={30} aria-hidden className="shrink-0 text-rojo" />
            <span className="min-w-0 flex-1"><b>{j.title}</b><small>{j.text}</small></span>
            <ChevronRight size={20} aria-hidden className="shrink-0 text-[#777]" />
          </Link>
        ))}
      </div>
    </section>
  );
}

/** 5.16.0 · Las últimas noticias públicas de La Voz, en papel de periódico, y la entrada a todas. */
function Paper({ news }: { news: ArticleCard[] }) {
  return (
    <section aria-labelledby="la-voz" className="relative mx-auto mb-8 w-full max-w-3xl px-4">
      <div className="paper px-[var(--paper-x)] pb-4 text-[#141210]">
        <h2 id="la-voz" aria-label={NEWS_NAME} className="masthead sm"><MastheadTitle /></h2>
        <div className="divide-y divide-[#141210]/15 pt-1">
          {news.map((a) => <StoryThumb key={a.id} a={a} href={`/noticias/${a.id}`} />)}
        </div>
        <Link href="/noticias" prefetch={false} className="btn-primary mt-3 w-full justify-center"><Newspaper size={17} /> Leer el periódico</Link>
      </div>
    </section>
  );
}

/** 5.17.0 · Quiénes somos, en texto: es lo que lee Google (y quien llega de fuera) para saber de qué equipo va esto. */
function About() {
  return (
    <section aria-labelledby="el-club" className="relative mx-auto mb-8 w-full max-w-3xl px-5">
      <h2 id="el-club" className="sport text-3xl font-black leading-none sm:text-4xl">Quiénes <span className="text-dorado">somos</span></h2>
      <p className="mt-3 text-pretty leading-relaxed text-white/85">
        El <strong>Rayo Vallecañas</strong> es un equipo aficionado de fútbol 7 de Salamanca y juega en la liga de Fut Tormes.
      </p>
      <p className="mt-3 text-pretty leading-relaxed text-white/85">
        En casa jugamos en el {HOME_GROUND.name}: {HOME_GROUND.address.streetAddress}, {HOME_GROUND.address.addressLocality} ({HOME_GROUND.address.addressRegion}).{" "}
        <a href={HOME_GROUND.hasMap} target="_blank" rel="noopener" className="inline-block py-1 font-bold text-dorado underline underline-offset-4">Ver en el mapa</a>
      </p>
      <a href={CLUB.instagram} target="_blank" rel="me noopener" className="mt-4 inline-flex items-center gap-2 rounded-lg bg-white/10 px-4 py-2.5 font-bold ring-1 ring-white/15 hover:text-dorado"><AtSign size={17} className="text-dorado" /> Síguenos en Instagram</a>
    </section>
  );
}
