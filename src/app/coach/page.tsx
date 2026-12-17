import Link from "next/link";
import { Suspense } from "react";
import { coachContext, recentSessions } from "../../features/academy/coach/access";
import { openAndMark } from "../../features/academy/coach/actions";
import { pendingSessions, rosterProgress, sessionAction, sessionStatusLabels, shiftDay, todaySessions, type CoachSession } from "../../features/academy/coach/rules";
import { CoachNotice, CoachShell, CoachTitle, Empty, NoCoachCard, Panel } from "../../features/academy/coach/ui";

type Props = { searchParams: Promise<{ notice?: string }> };
const time = (value: string | null) => value ? new Intl.DateTimeFormat("fr-TN", { timeZone: "Africa/Tunis", hour: "2-digit", minute: "2-digit" }).format(new Date(value)) : "Horaire non renseigné";
const day = (value: string) => new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(value + "T12:00:00Z"));

function SessionCard({ session, today }: { session: CoachSession; today: string }) {
  const progress = rosterProgress(session.roster), action = sessionAction(session, today);
  return <article className="cw-card">
    <header><div><h3>{session.group_name_snapshot}</h3><p>{session.session_date === today ? time(session.starts_at) : day(session.session_date)} · {progress.total} nageur{progress.total > 1 ? "s" : ""}</p></div>
      <span className={`cw-pill is-${session.status}`}>{sessionStatusLabels[session.status] ?? session.status}</span></header>
    <p className="cw-card-meta">{progress.marked} / {progress.total} renseignés</p>
    {action && <form action={openAndMark}>
      <input type="hidden" name="session" value={session.id}/><input type="hidden" name="status" value={session.status}/><input type="hidden" name="version" value={session.row_version}/>
      <button className="cw-button is-wide">{action === "open_and_mark" ? "Faire l’appel" : session.status === "closed" ? "Voir l’appel" : "Continuer l’appel"}</button>
    </form>}
  </article>;
}

async function Today({ searchParams }: Props) {
  const context = await coachContext();
  if (!context.coach) return <NoCoachCard academy={context.academy.name}/>;
  const { notice } = await searchParams;
  const sessions = await recentSessions(context, shiftDay(context.today, -7));
  const today = todaySessions(sessions, context.today), pending = pendingSessions(sessions, context.today);
  return <CoachShell section="today" academy={context.academy.name} coach={context.coach.display_name}>
    <CoachTitle title="Aujourd’hui" description={day(context.today)}/>
    <CoachNotice code={notice}/>
    <Panel title="Mes séances du jour">
      {today.length ? <div className="cw-cards">{today.map(session => <SessionCard key={session.id} session={session} today={context.today}/>)}</div>
        : <Empty>Aucune séance prévue pour vous aujourd’hui. Les séances sont créées par l’administration.</Empty>}
    </Panel>
    {pending.length > 0 && <Panel title="Séances non renseignées (7 derniers jours)">
      <ul className="cw-list">{pending.map(session => { const progress = rosterProgress(session.roster); return <li key={session.id}>
        <Link href={`/coach/sessions/${session.id}`}><strong>{session.group_name_snapshot}</strong><span>{day(session.session_date)} · {progress.total - progress.marked} sans marque</span></Link></li>; })}</ul>
    </Panel>}
    <p className="cw-quick"><Link href="/coach/times">Saisir des chronos</Link><Link href="/coach/notes">Écrire une note</Link></p>
  </CoachShell>;
}
export default function Page(props: Props) {
  return <Suspense fallback={<p className="cw-loading" role="status">Chargement…</p>}><Today {...props}/></Suspense>;
}
