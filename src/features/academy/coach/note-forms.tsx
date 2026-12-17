"use client";
import { useActionState, useState } from "react";
import { publishNote, saveNote, type ActionState } from "./actions";
import { publishConfirmation } from "./rules";

/** Write a note: two clearly different buttons; publishing needs an explicit confirmation naming the swimmer. */
export function NoteForm({ swimmers, fixed }: { swimmers: { id: string; display_name: string }[]; fixed?: string }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(saveNote, {});
  const [swimmer, setSwimmer] = useState(fixed ?? swimmers[0]?.id ?? "");
  // The confirmation step belongs to the current draft: a successful save (new state.ok) closes it.
  const [publishingFor, setPublishingFor] = useState<string | null>(null);
  const publishing = publishingFor !== null && publishingFor === (state.ok ?? "");
  const name = swimmers.find(row => row.id === swimmer)?.display_name ?? "ce nageur";
  if (!swimmers.length) return <p className="cw-empty">Aucun nageur dans vos groupes aujourd’hui.</p>;
  return <form action={action} className="cw-note-form" key={state.ok}>
    {fixed ? <input type="hidden" name="swimmer" value={fixed}/> : <label>Nageur<select name="swimmer" value={swimmer} onChange={e => setSwimmer(e.target.value)}>
      {swimmers.map(row => <option key={row.id} value={row.id}>{row.display_name}</option>)}</select></label>}
    <label>Note<textarea name="body" rows={4} maxLength={4000} required placeholder="Observation, conseil, progrès…"/></label>
    {publishing && <label className="cw-confirm"><input type="checkbox" name="confirm" required/>{publishConfirmation(name)}</label>}
    {state.error && <p role="alert" className="cw-notice is-alert">{state.error}</p>}
    {state.ok && <p role="status" className="cw-notice">{state.ok}</p>}
    <div className="cw-actions">
      <button className="cw-button is-secondary" name="intent" value="internal" formNoValidate disabled={pending}>Enregistrer (interne)</button>
      {publishing ? <button className="cw-button is-publish" name="intent" value="publish" disabled={pending}>Publier aux parents</button>
        : <button type="button" className="cw-button is-publish-outline" onClick={() => setPublishingFor(state.ok ?? "")}>Publier aux parents…</button>}
    </div>
  </form>;
}

/** Publish an existing internal note: confirmation box first. */
export function PublishNoteForm({ note, version, swimmerName }: { note: string; version: number; swimmerName: string }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(publishNote, {});
  const [open, setOpen] = useState(false);
  if (state.ok) return <p role="status" className="cw-notice">{state.ok}</p>;
  if (!open) return <button type="button" className="cw-link-button" onClick={() => setOpen(true)}>Publier aux parents…</button>;
  return <form action={action} className="cw-inline-publish">
    <input type="hidden" name="note" value={note}/><input type="hidden" name="version" value={version}/>
    <label className="cw-confirm"><input type="checkbox" name="confirm" required/>{publishConfirmation(swimmerName)}</label>
    {state.error && <p role="alert" className="cw-notice is-alert">{state.error}</p>}
    <div className="cw-actions"><button className="cw-button is-publish" disabled={pending}>Publier</button>
      <button type="button" className="cw-link-button" onClick={() => setOpen(false)}>Annuler</button></div>
  </form>;
}
