import { Suspense } from "react";
import { coachContext, sessionById } from "../../../../features/academy/coach/access";
import { AttendanceBoard } from "../../../../features/academy/coach/attendance-board";
import { openAndMark } from "../../../../features/academy/coach/actions";
import { sessionStatusLabels } from "../../../../features/academy/coach/rules";
import { CoachNotice, CoachShell, CoachTitle, NoCoachCard } from "../../../../features/academy/coach/ui";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ notice?: string }> };
async function Session({ params, searchParams }: Props) {
  const context = await coachContext();
  if (!context.coach) return <NoCoachCard academy={context.academy.name}/>;
  const [{ id }, { notice }] = await Promise.all([params, searchParams]);
  const session = await sessionById(context, id);
  const editable = session.status === "open";
  return <CoachShell section="today" academy={context.academy.name} coach={context.coach.display_name}>
    <CoachTitle title={`Appel · ${session.group_name_snapshot}`} back={{ href: "/coach", label: "Aujourd’hui" }}
      description={`${session.session_date} · ${sessionStatusLabels[session.status] ?? session.status}`}/>
    <CoachNotice code={notice}/>
    {session.status === "scheduled" && (session.session_date === context.today
      ? <form action={openAndMark} className="cw-panel"><p>La séance n’est pas encore ouverte.</p>
          <input type="hidden" name="session" value={session.id}/><input type="hidden" name="status" value="scheduled"/><input type="hidden" name="version" value={session.row_version}/>
          <button className="cw-button is-wide">Ouvrir et faire l’appel</button></form>
      : <p className="cw-notice">Cette séance n’a pas lieu aujourd’hui : l’appel s’ouvre le jour de la séance.</p>)}
    {session.status === "closed" && <p className="cw-notice">Séance clôturée : l’appel est en lecture seule. Contactez l’administration pour une correction.</p>}
    {session.status === "cancelled" && <p className="cw-notice is-alert">Séance annulée.</p>}
    {session.status !== "cancelled" && <AttendanceBoard sessionId={session.id} sessionVersion={session.row_version} initial={session.roster} editable={editable}
      canClose={session.session_date === context.today}/>}
  </CoachShell>;
}
export default function Page(props: Props) {
  return <Suspense fallback={<p className="cw-loading" role="status">Chargement de l’appel…</p>}><Session {...props}/></Suspense>;
}
