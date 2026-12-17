import Link from "next/link";
import { Suspense } from "react";
import { coachContext, swimmerProfile } from "../../../../features/academy/coach/access";
import { publishTime, setSkill } from "../../../../features/academy/coach/actions";
import { NoteForm, PublishNoteForm } from "../../../../features/academy/coach/note-forms";
import { ProgressChart } from "../../../../features/academy/coach/progress-chart";
import { canPublishNote, levelLabels, seasonAttendance } from "../../../../features/academy/coach/rules";
import { CoachNotice, CoachShell, CoachTitle, Empty, NoCoachCard, Panel } from "../../../../features/academy/coach/ui";
import { contextLabels, eventLabel, formatSwimTime, skillStatusLabels, skillStatuses, strokes, strongestStroke } from "../../../../features/academy/performance/rules";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ notice?: string; event?: string }> };
async function Profile({ params, searchParams }: Props) {
  const context = await coachContext();
  if (!context.coach) return <NoCoachCard academy={context.academy.name}/>;
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const data = await swimmerProfile(context, id);
  const swimmer = data.swimmer as { id: string; display_name: string; level: string };
  const stroke = strongestStroke(data.bestTimes), rate = seasonAttendance(data.marks, context.today);
  const events = [...new Set(data.results.map(row => `${row.event_code}|${row.pool_length}`))];
  const selected = query.event && events.includes(query.event) ? query.event : events[0];
  const [selectedEvent, selectedPool] = selected ? selected.split("|") : ["", ""];
  const series = data.results.filter(row => row.event_code === selectedEvent && String(row.pool_length) === selectedPool);
  const skills = data.catalogue.filter(item => item.level === swimmer.level);
  return <CoachShell section="swimmers" academy={context.academy.name} coach={context.coach.display_name}>
    <CoachTitle title={swimmer.display_name} back={{ href: "/coach/swimmers", label: "Mes nageurs" }} description={levelLabels[swimmer.level] ?? swimmer.level}/>
    <CoachNotice code={query.notice}/>
    <p><Link className="cw-button is-wide" href={`/coach/times?swimmer=${swimmer.id}`}>Ajouter un chrono</Link></p>
    <div className="cw-stats">
      <div><span>Nage forte</span><strong>{stroke.strongest ? strokes[stroke.strongest.stroke] : "—"}</strong><small>{stroke.strongest ? `${stroke.strongest.points} points` : stroke.message}</small></div>
      <div><span>Assiduité (saison, mes séances)</span><strong>{rate.rate === null ? "—" : `${rate.rate} %`}</strong><small>{rate.marked} séance{rate.marked > 1 ? "s" : ""} renseignée{rate.marked > 1 ? "s" : ""}</small></div>
    </div>

    <Panel title="Meilleurs temps" id="temps">
      {data.bestTimes.length ? <ul className="cw-list is-plain">{data.bestTimes.map(best => {
        const row = data.results.find(result => result.id === best.result_id);
        return <li key={best.event_code + best.pool_length}><div><strong>{eventLabel(best.event_code)} · {best.pool_length} m</strong>
          <span>{formatSwimTime(best.time_hundredths)} · {contextLabels[best.context]} · {best.swum_on}{best.points !== null ? ` · ${best.points} pts` : ""}</span></div>
          {row && <form action={publishTime}><input type="hidden" name="swimmer" value={swimmer.id}/><input type="hidden" name="result" value={row.id}/>
            <input type="hidden" name="version" value={row.row_version}/><input type="hidden" name="visible" value={row.visibility === "parent_visible" ? "false" : "true"}/>
            <button className={row.visibility === "parent_visible" ? "cw-link-button" : "cw-button is-small is-publish-outline"}>{row.visibility === "parent_visible" ? "Publié · retirer" : "Publier aux parents"}</button></form>}
        </li>; })}</ul> : <Empty>Aucun temps enregistré pour l’instant.</Empty>}
    </Panel>

    <Panel title="Progression" id="progression">
      {events.length > 1 && <form className="cw-filters"><label>Épreuve<select name="event" defaultValue={selected}>
        {events.map(value => { const [code, pool] = value.split("|"); return <option key={value} value={value}>{eventLabel(code)} · {pool} m</option>; })}
      </select></label><button className="cw-button is-secondary">Afficher</button></form>}
      {selected ? <ProgressChart results={series} label={`${eventLabel(selectedEvent)} ${selectedPool} m`}/> : <Empty>La progression apparaîtra après les premiers temps.</Empty>}
    </Panel>

    <Panel title="Compétences" id="competences">
      <ul className="cw-skills">{skills.map(item => {
        const row = data.skills.find(skill => skill.skill_code === item.code), status = row?.status ?? "not_started";
        return <li key={item.code}><div><strong>{item.label}</strong><span>{skillStatusLabels[status]}{row?.achieved_on ? ` · ${row.achieved_on}` : ""}</span></div>
          <form action={setSkill} className="cw-skill-form"><input type="hidden" name="swimmer" value={swimmer.id}/><input type="hidden" name="skill" value={item.code}/>
            {row && <input type="hidden" name="version" value={row.row_version}/>}
            <select name="status" defaultValue={status} aria-label={`Statut : ${item.label}`}>{skillStatuses.map(value => <option key={value} value={value}>{skillStatusLabels[value]}</option>)}</select>
            <input type="date" name="achievedOn" defaultValue={row?.achieved_on ?? context.today} max={context.today} aria-label="Date d’acquisition"/>
            <button className="cw-button is-small is-secondary">Mettre à jour</button></form></li>; })}</ul>
      <p className="cw-hint">Les compétences acquises sont visibles par la famille ; « En cours » reste interne.</p>
    </Panel>

    <Panel title="Notes" id="notes">
      <NoteForm swimmers={[{ id: swimmer.id, display_name: swimmer.display_name }]} fixed={swimmer.id}/>
      {data.notes.length ? <ul className="cw-notes">{data.notes.map(note => <li key={note.id}>
        <span className={`cw-pill ${note.visibility === "parent_visible" ? "is-open" : "is-scheduled"}`}>{note.visibility === "parent_visible" ? "Publiée" : "Interne"}</span>
        <p>{note.body}</p><small>{note.created_at.slice(0, 10)}{note.author_membership_id === context.membership ? " · vous" : ""}</small>
        {canPublishNote(note, context.membership) && <PublishNoteForm note={note.id} version={note.row_version} swimmerName={swimmer.display_name}/>}
      </li>)}</ul> : <Empty>Aucune note pour ce nageur.</Empty>}
    </Panel>
  </CoachShell>;
}
export default function Page(props: Props) {
  return <Suspense fallback={<p className="cw-loading" role="status">Chargement de la fiche…</p>}><Profile {...props}/></Suspense>;
}
