import Link from "next/link";
import { Suspense } from "react";
import { coachContext, myNotes, mySwimmers } from "../../../features/academy/coach/access";
import { NoteForm, PublishNoteForm } from "../../../features/academy/coach/note-forms";
import { canPublishNote, filterSwimmers, noteFilter, noteFilterLabels, noteFilters } from "../../../features/academy/coach/rules";
import { CoachShell, CoachTitle, Empty, NoCoachCard, Panel } from "../../../features/academy/coach/ui";

type Props = { searchParams: Promise<{ filter?: string | string[] }> };
async function Notes({ searchParams }: Props) {
  const context = await coachContext();
  if (!context.coach) return <NoCoachCard academy={context.academy.name}/>;
  const query = await searchParams;
  const filter = noteFilter(Array.isArray(query.filter) ? query.filter[0] : query.filter);
  const [notes, swimmers] = await Promise.all([myNotes(context), mySwimmers(context)]);
  const shown = notes.filter(note => filter === "all" || note.visibility === filter);
  return <CoachShell section="notes" academy={context.academy.name} coach={context.coach.display_name}>
    <CoachTitle title="Notes" description="Interne : équipe uniquement. Publiée : visible par la famille."/>
    <Panel title="Nouvelle note"><NoteForm swimmers={filterSwimmers(swimmers, { q: "", level: "" })}/></Panel>
    <Panel title="Mes notes récentes">
      <nav className="cw-tabs" aria-label="Filtrer les notes">{noteFilters.map(value => <Link key={value} href={value === "all" ? "/coach/notes" : `/coach/notes?filter=${value}`}
        aria-current={filter === value ? "page" : undefined}>{noteFilterLabels[value]}</Link>)}</nav>
      {shown.length ? <ul className="cw-notes">{shown.slice(0, 50).map(note => <li key={note.id}>
        <span className={`cw-pill ${note.visibility === "parent_visible" ? "is-open" : "is-scheduled"}`}>{note.visibility === "parent_visible" ? "Publiée" : "Interne"}</span>
        <p><Link href={`/coach/swimmers/${note.swimmer_id}#notes`}><strong>{note.swimmers?.display_name ?? "Nageur"}</strong></Link> — {note.body}</p>
        <small>{note.created_at.slice(0, 10)}{note.published_at ? ` · publiée le ${note.published_at.slice(0, 10)}` : ""}</small>
        {canPublishNote(note, context.membership) && <PublishNoteForm note={note.id} version={note.row_version} swimmerName={note.swimmers?.display_name ?? "ce nageur"}/>}
      </li>)}</ul> : <Empty>Aucune note dans cette liste.</Empty>}
    </Panel>
  </CoachShell>;
}
export default function Page(props: Props) {
  return <Suspense fallback={<p className="cw-loading" role="status">Chargement des notes…</p>}><Notes {...props}/></Suspense>;
}
