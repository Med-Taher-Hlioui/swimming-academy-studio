"use client";
import { useState, useTransition } from "react";
import { closeSession, markAllPresent, markAttendance } from "./actions";
import { allPresentPlan, attendanceMarks, markLabels, rosterProgress, type AttendanceMark, type RosterEntry } from "./rules";

type RowState = { saving?: boolean; saved?: boolean; error?: string };

export function AttendanceBoard({ sessionId, sessionVersion, initial, editable, canClose }: { sessionId: string; sessionVersion: number; initial: RosterEntry[]; editable: boolean; canClose: boolean }) {
  const [roster, setRoster] = useState(initial);
  const [rows, setRows] = useState<Record<string, RowState>>({});
  const [message, setMessage] = useState<string>("");
  const [pending, startTransition] = useTransition();
  const active = roster.filter(entry => entry.withdrawn_at === null);
  const progress = rosterProgress(roster);

  function update(swimmerId: string, change: Partial<RosterEntry>, state: RowState) {
    setRoster(current => current.map(entry => entry.swimmer_id === swimmerId ? { ...entry, ...change } : entry));
    setRows(current => ({ ...current, [swimmerId]: state }));
  }
  function mark(entry: RosterEntry, status: AttendanceMark) {
    const next = entry.mark === status ? null : status, previous = entry.mark;
    update(entry.swimmer_id, { mark: next }, { saving: true });
    startTransition(async () => {
      const result = await markAttendance({ sessionId, swimmerId: entry.swimmer_id, status: next, version: entry.attendance_version, requestId: crypto.randomUUID() });
      if (result.ok) update(entry.swimmer_id, { mark: result.status as AttendanceMark | null, attendance_version: result.version }, { saved: true });
      else update(entry.swimmer_id, { mark: previous }, { error: result.error });
    });
  }
  function allPresent() {
    const plan = allPresentPlan(roster);
    if (!plan.length) return;
    setMessage("");
    for (const row of plan) setRows(current => ({ ...current, [row.swimmerId]: { saving: true } }));
    startTransition(async () => {
      const result = await markAllPresent(sessionId, roster);
      setRoster(current => current.map(entry => {
        const saved = result.saved.find(row => row.swimmerId === entry.swimmer_id);
        return saved ? { ...entry, mark: "present", attendance_version: saved.version } : entry;
      }));
      setRows(current => {
        const next = { ...current };
        for (const row of result.saved) next[row.swimmerId] = { saved: true };
        for (const id of result.failed) next[id] = { error: "Non enregistré. Touchez à nouveau." };
        return next;
      });
      setMessage(result.failed.length ? `${result.failed.length} nageur(s) non enregistré(s).` : `${result.saved.length} nageur(s) marqué(s) présent(s).`);
    });
  }

  return <div className="cw-board">
    <div className="cw-board-bar">
      <p className="cw-counter" aria-live="polite"><strong>{progress.marked} / {progress.total}</strong> renseignés</p>
      {editable && progress.marked < progress.total && <button type="button" className="cw-button is-secondary" onClick={allPresent} disabled={pending}>Tous présents</button>}
    </div>
    {message && <p role="status" className="cw-notice">{message}</p>}
    {!active.length && <p className="cw-empty">Aucun nageur sur cette séance.</p>}
    <ul className="cw-roster">
      {active.map(entry => {
        const state = rows[entry.swimmer_id] ?? {};
        return <li key={entry.id} className="cw-roster-row">
          <div className="cw-roster-name"><span>{entry.swimmer_name_snapshot}</span>
            <small aria-live="polite">{state.saving ? "Enregistrement…" : state.error ? <span className="cw-error">{state.error}</span> : state.saved ? "✓ Enregistré" : entry.mark ? markLabels[entry.mark] : "Non renseigné"}</small>
          </div>
          <div className="cw-marks" role="group" aria-label={`Présence de ${entry.swimmer_name_snapshot}`}>
            {attendanceMarks.map(status => <button key={status} type="button" className={`cw-mark is-${status}`} aria-pressed={entry.mark === status}
              disabled={!editable || state.saving} onClick={() => mark(entry, status)}>{markLabels[status]}</button>)}
          </div>
        </li>;
      })}
    </ul>
    {editable && canClose && progress.total > 0 && progress.marked === progress.total && <form action={closeSession} className="cw-close">
      <input type="hidden" name="session" value={sessionId}/><input type="hidden" name="version" value={sessionVersion}/>
      <button className="cw-button">Clôturer la séance</button>
    </form>}
  </div>;
}
