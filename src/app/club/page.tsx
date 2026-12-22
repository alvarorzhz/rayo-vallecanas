import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AtSign, CalendarClock, MapPin, Newspaper } from "lucide-react";
import { Countdown } from "@/components/matches/countdown";
import { Crest } from "@/components/matches/crest";
import { StoryThumb } from "@/components/news/story";
import { JsonLd } from "@/components/seo/json-ld";
import { NEXT_TITLE, matchLd, nextMoment, type ClubMatch, type ClubWeb } from "@/lib/partidos/club-web";
import { COMPETITION_LABEL, hhmm, kickoffDate, longDay, mapsLink, outcomeOf, shortDay, sides } from "@/lib/partidos/matches";
import { loadPublicList } from "@/lib/noticias/news-public";
import { NEWS_NAME } from "@/lib/noticias/news";
import { CLUB } from "@/lib/comun/club";
import { CLUB_LD, HOME_GROUND, SITE_LD } from "@/lib/noticias/seo";
import type { ArticleCard } from "@/lib/noticias/news-queries";
import { getPublicStatus } from "@/lib/sistema/app-settings-server";
import { createPublicClient } from "@/lib/supabase/public";

// Se prepara en cada visita: guardada hecha, el primero que entrara tras unos días vería un resultado ya caducado.
export const dynamic = "force-dynamic";

const DESCRIPTION = "Web oficial del Rayo Vallecañas, equipo de fútbol 7 de Salamanca: próximo partido, resultado, dónde jugamos y las noticias de La Voz del Rayo.";
export const metadata: Metadata = {
  title: { absolute: "Rayo Vallecañas · Equipo de fútbol 7 de Salamanca" },
  description: DESCRIPTION,
  // 5.16.0 · Es la página del club en Google (además de aquí: next.config.ts, robots.ts y sitemap.ts)
  robots: { index: true, follow: true },
  alternates: { canonical: "/club" },
  openGraph: { type: "website", url: "/club", title: "Rayo Vallecañas", description: DESCRIPTION, siteName: "Rayo Vallecañas", locale: "es_ES" },
  twitter: { card: "summary_large_image", title: "Rayo Vallecañas", description: DESCRIPTION },
};

/** 5.17.0 · Quien abre la app instalada sin haber entrado cae aquí desde la portada («rv-portada», src/proxy.ts): quiere el login, no la web. */
const INSTALLED = `if(/(^|; )rv-portada=1/.test(document.cookie)&&(navigator.standalone||matchMedia("(display-mode: standalone)").matches))location.replace("/login")`;

/** 5.15.0 · Web pública del club, mínima: el próximo partido y, durante un día, el resultado del último. 5.16.0 · Y el acceso a La Voz. */
export default async function ClubPage() {
  if ((await getPublicStatus()).public_closed) redirect("/mantenimiento");
  const [{ data, error }, news] = await Promise.all([
    createPublicClient().rpc("club_public"),
    // El periódico es un extra: si falla, la web sale igual
    loadPublicList(3).catch(() => [] as ArticleCard[]),
  ]);
  if (error) throw new Error(`Web del club: ${error.message}`);
  const { next, last } = data as ClubWeb;

  return (
    <div className="relative flex min-h-dvh flex-col overflow-hidden bg-negro text-white">
      <script dangerouslySetInnerHTML={{ __html: INSTALLED }} />
      <JsonLd data={[SITE_LD, CLUB_LD, ...(next ? [matchLd(next)] : [])]} />
      <div aria-hidden className="pointer-events-none absolute inset-0">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(210,13,23,0.4),transparent_62%)]" />
        <span className="md-light md-light-l" /><span className="md-light md-light-r" />
        <svg className="absolute inset-x-0 bottom-0 h-1/3 w-full opacity-[0.06]" viewBox="0 0 400 200" preserveAspectRatio="none">
          <g fill="none" stroke="#fff" strokeWidth="2"><line x1="0" y1="2" x2="400" y2="2" /><circle cx="200" cy="2" r="60" /><rect x="120" y="140" width="160" height="60" /><rect x="165" y="178" width="70" height="22" /></g>
        </svg>
      </div>

      <header className="relative mx-auto flex w-full max-w-5xl items-center justify-between gap-3 px-4 pb-3 pt-[calc(env(safe-area-inset-top)+0.9rem)] sm:px-6">
        <div className="flex min-w-0 items-center gap-2.5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/escudo.png" alt="Escudo del Rayo Vallecañas" width={34} height={40} className="shrink-0 drop-shadow-lg" />
          <div className="min-w-0">
            <h1 className="sport truncate text-xl font-black leading-none">Rayo <span className="text-dorado">Vallecañas</span></h1>
            <span className="block text-xs text-white/70">Fútbol 7 · Salamanca</span>
          </div>
        </div>
        <Link href="/login" prefetch={false} className="shrink-0 rounded-lg bg-white/10 px-3 py-2 text-xs font-bold text-white/90 ring-1 ring-white/15 hover:text-dorado">Soy del equipo</Link>
      </header>

      <main className="relative mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center px-5 py-8">
        {last ? (
          <>
            <Result m={last} />
            {next && <NextLine m={next} />}
          </>
        ) : next ? (
          <Next m={next} />
        ) : (
          <div className="text-center">
            <h2 className="sport text-5xl font-black leading-[0.9] text-dorado sm:text-7xl">Volvemos pronto</h2>
            <p className="mt-4 text-white/80">Todavía no hay próximo partido. En cuanto se sepa, lo verás aquí.</p>
          </div>
        )}
      </main>

      {news.length > 0 && <Paper news={news} />}
      <About />

      <footer className="relative px-4 pb-[calc(env(safe-area-inset-bottom)+1.25rem)] text-center text-xs text-white/60">
        <p>Rayo Vallecañas, equipo de fútbol 7 de Salamanca</p>
        <Link href="/privacidad" prefetch={false} className="inline-block py-2 hover:text-dorado">Protección de datos</Link>
      </footer>
    </div>
  );
}

function Next({ m }: { m: ClubMatch }) {
  const moment = nextMoment(m);
  const time = hhmm(m.kickoff);
  const link = mapsLink(m);
  const ahead = moment === "week" || moment === "eve" || moment === "day";
  return (
    <section>
      <Heading m={m} title={NEXT_TITLE[moment]} />
      <Teams m={m}>
        <span className="md-vs sport text-5xl font-black italic sm:text-7xl">VS</span>
        {time && ahead && <span className="md-vs sport mt-2 rounded-md bg-rojo px-2.5 py-1 text-2xl font-black leading-none">{time}</span>}
      </Teams>
      <div className="mt-8 flex flex-col items-center gap-4">
        {ahead && m.kickoff && <Countdown to={kickoffDate(m).toISOString()} />}
        {moment === "live" && <p className="sport flex items-center gap-2 text-2xl font-black"><span className="md-live-dot" aria-hidden /> ¡Vamos, Rayo!</p>}
        {moment === "over" && <p className="text-center text-white/85">El partido ha terminado. En un rato, el resultado.</p>}
        <Where m={m} pending={ahead && !time} />
        {link && moment !== "over" && <a href={link} target="_blank" rel="noopener" className="btn-primary"><MapPin size={17} /> Cómo llegar</a>}
      </div>
    </section>
  );
}

function Result({ m }: { m: ClubMatch }) {
  const [a, b] = sides(m, m.rival);
  const o = outcomeOf(m);
  const gold = (us: boolean) => (us && o === "W" ? "text-dorado" : "");
  return (
    <section>
      <Heading m={m} title="Resultado" />
      <Teams m={m}>
        <p className="md-vs sport flex items-center gap-2 rounded-2xl bg-black/70 px-4 py-3 text-6xl font-black leading-none tabular-nums ring-1 ring-dorado/40 sm:text-8xl">
          <span className={gold(a.us)}>{a.goals}</span><span className="text-3xl text-white/40 sm:text-5xl">-</span><span className={gold(b.us)}>{b.goals}</span>
        </p>
      </Teams>
      <div className="mt-8 flex flex-col items-center gap-3">
        <p className={`sport text-2xl font-black sm:text-3xl ${o === "W" ? "text-dorado" : ""}`}>{o === "W" ? "¡Victoria del Rayo!" : o === "D" ? "Empate" : "Derrota"}</p>
        <Where m={m} />
      </div>
    </section>
  );
}

/** Con el resultado en portada, el próximo partido en una línea debajo. */
function NextLine({ m }: { m: ClubMatch }) {
  return (
    <section className="mx-auto mt-9 flex w-full max-w-md items-center gap-3 rounded-2xl bg-white/[0.08] px-4 py-3 ring-1 ring-white/15">
      <Crest rival={m.rival} size={38} />
      <div className="min-w-0">
        <h2 className="text-xs font-bold text-dorado">Próximo partido</h2>
        <p className="font-bold leading-tight">{m.is_home ? "Contra" : "En casa de"} {m.rival.name}</p>
        <p className="text-sm text-white/80"><span className="inline-block first-letter:uppercase">{shortDay(m.match_date)}</span> · {hhmm(m.kickoff) ?? "hora por confirmar"}</p>
      </div>
    </section>
  );
}

function Heading({ m, title }: { m: ClubMatch; title: string }) {
  const [a, b] = sides(m, m.rival);
  return (
    <div className="text-center">
      <h2>
        <span className="md-title sport block text-5xl font-black leading-[0.9] sm:text-7xl">{title}</span>
        <span className="sr-only">: {a.name} contra {b.name}</span>
      </h2>
      <p className="mt-3 text-sm font-bold text-white/80">{[COMPETITION_LABEL[m.competition], m.round, m.is_home ? "En casa" : "Fuera"].filter(Boolean).join(" · ")}</p>
    </div>
  );
}

/** Los dos equipos con su nombre entero: quien viene de fuera no conoce las siglas. */
function Teams({ m, children }: { m: ClubMatch; children: React.ReactNode }) {
  const [a, b] = sides(m, m.rival);
  const team = (t: typeof a, side: string) => (
    <div className={`flex min-w-0 flex-1 flex-col items-center gap-3 text-center ${side}`}>
      <span className="md-crest !block h-[105px]"><Crest us={t.us} rival={t.us ? null : m.rival} size={88} /></span>
      <span className="sport block w-full text-balance break-words text-lg font-black leading-tight sm:text-3xl">{t.name}</span>
    </div>
  );
  return (
    <div className="mt-8 flex items-start gap-2 sm:gap-6">
      {team(a, "md-in-left")}
      <div className="flex min-h-[105px] shrink-0 flex-col items-center justify-center">{children}</div>
      {team(b, "md-in-right")}
    </div>
  );
}

function Where({ m, pending = false }: { m: ClubMatch; pending?: boolean }) {
  return (
    <div className="flex flex-col items-center gap-1.5 text-center text-white/90">
      <p className="inline-flex items-center gap-2"><CalendarClock size={17} className="shrink-0 text-dorado" /><span><span className="inline-block first-letter:uppercase">{longDay(m.match_date)}</span>{pending && " · Hora por confirmar"}</span></p>
      {m.venue && <p className="inline-flex items-center gap-2"><MapPin size={17} className="shrink-0 text-dorado" /> {m.venue}</p>}
    </div>
  );
}

/** 5.16.0 · Las últimas noticias públicas de La Voz, en papel de periódico, y la entrada a todas. */
function Paper({ news }: { news: ArticleCard[] }) {
  return (
    <section aria-labelledby="la-voz" className="relative mx-auto mb-8 w-full max-w-3xl px-4">
      <div className="paper rounded-sm px-4 pb-4 pt-5 text-[#141210] sm:px-7">
        <h2 id="la-voz" className="masthead-title text-center text-3xl sm:text-4xl">{NEWS_NAME}</h2>
        <div className="news-rule mt-3 divide-y divide-[#141210]/10 pt-1">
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
        El nombre se parece al del Rayo Vallecano, pero aquí el fútbol es entre amigos y a orillas del Tormes.
      </p>
      <p className="mt-3 text-pretty leading-relaxed text-white/85">
        En casa jugamos en el {HOME_GROUND.name}: {HOME_GROUND.address.streetAddress}, {HOME_GROUND.address.addressLocality} ({HOME_GROUND.address.addressRegion}).{" "}
        <a href={HOME_GROUND.hasMap} target="_blank" rel="noopener" className="inline-block py-1 font-bold text-dorado underline underline-offset-4">Ver en el mapa</a>
      </p>
      <a href={CLUB.instagram} target="_blank" rel="me noopener" className="mt-4 inline-flex items-center gap-2 rounded-lg bg-white/10 px-4 py-2.5 font-bold ring-1 ring-white/15 hover:text-dorado"><AtSign size={17} className="text-dorado" /> Síguenos en Instagram</a>
    </section>
  );
}
