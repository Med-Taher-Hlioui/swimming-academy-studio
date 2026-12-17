import Link from "next/link";
import { Suspense } from "react";
import { coachContext, mySwimmers } from "../../../features/academy/coach/access";
import { filterSwimmers, levelLabels, swimmerFilters } from "../../../features/academy/coach/rules";
import { CoachShell, CoachTitle, Empty, NoCoachCard } from "../../../features/academy/coach/ui";

type Props = { searchParams: Promise<{ q?: string | string[]; level?: string | string[] }> };
async function Swimmers({ searchParams }: Props) {
  const context = await coachContext();
  if (!context.coach) return <NoCoachCard academy={context.academy.name}/>;
  const query = await searchParams;
  const filters = swimmerFilters({ q: Array.isArray(query.q) ? query.q[0] : query.q, level: Array.isArray(query.level) ? query.level[0] : query.level });
  const all = await mySwimmers(context), rows = filterSwimmers(all, filters);
  return <CoachShell section="swimmers" academy={context.academy.name} coach={context.coach.display_name}>
    <CoachTitle title="Mes nageurs" description={`${all.length} nageur${all.length > 1 ? "s" : ""} dans vos groupes aujourd’hui`}/>
    <form className="cw-filters" role="search">
      <label>Rechercher<input type="search" name="q" defaultValue={filters.q} placeholder="Nom du nageur" maxLength={80}/></label>
      <label>Niveau<select name="level" defaultValue={filters.level}><option value="">Tous</option>
        {Object.entries(levelLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
      <button className="cw-button is-secondary">Filtrer</button>
    </form>
    {rows.length ? <ul className="cw-list">{rows.map(row => <li key={row.id}><Link href={`/coach/swimmers/${row.id}`}>
      <strong>{row.display_name}</strong><span>{row.group_name} · {levelLabels[row.level] ?? row.level}</span></Link></li>)}</ul>
      : <Empty>{all.length ? "Aucun nageur ne correspond à ces filtres." : "Aucun nageur dans vos groupes aujourd’hui."}</Empty>}
  </CoachShell>;
}
export default function Page(props: Props) {
  return <Suspense fallback={<p className="cw-loading" role="status">Chargement des nageurs…</p>}><Swimmers {...props}/></Suspense>;
}
