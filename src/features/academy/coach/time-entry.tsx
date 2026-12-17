"use client";
import { useActionState, useState } from "react";
import { formatSwimTime, parseSwimTime, swimEvents, eventLabel } from "../performance/rules";
import { recordTimes, type ActionState } from "./actions";
import { timeModes, type SwimmerListRow, type TimeMode } from "./rules";

export function TimeEntry({ swimmers, today, preselected }: { swimmers: SwimmerListRow[]; today: string; preselected: string[] }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(recordTimes, {});
  const [mode, setMode] = useState<TimeMode>("session");
  const [event, setEvent] = useState("NL-50");
  const [pool, setPool] = useState("25");
  const [ticked, setTicked] = useState<string[]>(preselected.filter(id => swimmers.some(row => row.id === id)));
  const [texts, setTexts] = useState<Record<string, string>>({});
  const failed = new Set(state.failed ?? []);
  const toggle = (id: string) => setTicked(current => current.includes(id) ? current.filter(item => item !== id) : [...current, id]);
  const chosen = swimmers.filter(row => ticked.includes(row.id));

  return <form action={action} className="cw-times">
    <fieldset className="cw-segment"><legend>Mode</legend>
      {(Object.keys(timeModes) as TimeMode[]).map(key => <label key={key} className={mode === key ? "is-selected" : ""}>
        <input type="radio" name="mode" value={key} checked={mode === key} onChange={() => setMode(key)}/>{timeModes[key].label}</label>)}
    </fieldset>
    <div className="cw-fields">
      <label>Épreuve<select name="event" value={event} onChange={e => { setEvent(e.target.value); if (e.target.value === "4N-100") setPool("25"); }}>
        {swimEvents.map(item => <option key={item.code} value={item.code}>{eventLabel(item.code)}</option>)}
      </select></label>
      <label>Bassin<select name="pool" value={pool} onChange={e => setPool(e.target.value)}>
        <option value="25">25 m</option><option value="50" disabled={event === "4N-100"}>50 m</option>
      </select></label>
      <label>Date<input type="date" name="swumOn" defaultValue={today} max={today} required/></label>
    </div>

    <fieldset className="cw-pick"><legend>Nageurs ({ticked.length} sélectionné{ticked.length > 1 ? "s" : ""})</legend>
      {!swimmers.length && <p className="cw-empty">Aucun nageur dans vos groupes aujourd’hui.</p>}
      <div className="cw-chips">{swimmers.map(row => <label key={row.id} className={ticked.includes(row.id) ? "is-selected" : ""}>
        <input type="checkbox" checked={ticked.includes(row.id)} onChange={() => toggle(row.id)}/>{row.display_name}</label>)}</div>
    </fieldset>

    {chosen.length > 0 && <ol className="cw-time-rows">{chosen.map(row => {
      const text = texts[row.id] ?? "", parsed = text ? parseSwimTime(text) : null;
      return <li key={row.id} className={failed.has(row.id) ? "has-error" : ""}>
        <input type="hidden" name="swimmer" value={row.id}/>
        <label htmlFor={"time-" + row.id}>{row.display_name}</label>
        <input id={"time-" + row.id} name={"time-" + row.id} inputMode="decimal" autoComplete="off" placeholder="0:32.40" required value={text}
          onChange={e => setTexts(current => ({ ...current, [row.id]: e.target.value }))} aria-describedby={"parsed-" + row.id}/>
        <small id={"parsed-" + row.id}>{!text ? "Minutes:secondes,centièmes" : parsed === null ? "Temps illisible" : formatSwimTime(parsed)}</small>
      </li>;
    })}</ol>}

    {state.error && <p role="alert" className="cw-notice is-alert">{state.error}</p>}
    {state.ok && <p role="status" className="cw-notice">{state.ok}</p>}
    <button className="cw-button" disabled={pending || !chosen.length}>{pending ? "Enregistrement…" : "Enregistrer les temps"}</button>
    <p className="cw-hint">Les temps restent internes. Vous pourrez les publier un par un depuis la fiche du nageur.</p>
  </form>;
}
