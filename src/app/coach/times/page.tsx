import { Suspense } from "react";
import { coachContext, mySwimmers } from "../../../features/academy/coach/access";
import { filterSwimmers } from "../../../features/academy/coach/rules";
import { TimeEntry } from "../../../features/academy/coach/time-entry";
import { CoachShell, CoachTitle, NoCoachCard } from "../../../features/academy/coach/ui";

type Props = { searchParams: Promise<{ swimmer?: string | string[] }> };
async function Times({ searchParams }: Props) {
  const context = await coachContext();
  if (!context.coach) return <NoCoachCard academy={context.academy.name}/>;
  const query = await searchParams;
  const swimmers = filterSwimmers(await mySwimmers(context), { q: "", level: "" });
  const preselected = (Array.isArray(query.swimmer) ? query.swimmer : query.swimmer ? [query.swimmer] : []).map(value => value.toLowerCase());
  return <CoachShell section="times" academy={context.academy.name} coach={context.coach.display_name}>
    <CoachTitle title="Chronos" description="Une épreuve, plusieurs nageurs : saisissez les temps à la suite."/>
    <TimeEntry swimmers={swimmers} today={context.today} preselected={preselected}/>
  </CoachShell>;
}
export default function Page(props: Props) {
  return <Suspense fallback={<p className="cw-loading" role="status">Chargement…</p>}><Times {...props}/></Suspense>;
}
