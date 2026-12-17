import { randomUUID } from "node:crypto";
import Link from "next/link";
import { PageHeading } from "../../../../components/ui";
import type { AttendanceRevision, SessionRow, SessionRosterRow, SwimmerRow } from "../../backend/contracts";
import { allRecords } from "../management-rules";
import { mutate } from "../actions";
import { attendanceMark, attendanceOptions, attendancePeriod, attendanceSummary, attendanceHistoryLabel, filterSessions, missingRosterAssignments, paginate, rosterEligibility, sessionLabels, type AttendanceFilters, type AttendanceSession } from "./model";
import type { Query, Repo } from "../view-helpers";
import { Save } from "../ui";
import { queryId, queryValue } from "../view-helpers";

const sessionStatusOptions = [["", "Tous les états de séance"], ["scheduled", "Planifiées"], ["open", "Ouvertes"], ["closed", "Terminées"], ["cancelled", "Annulées"]] as const;
const attendanceStatusOptions = [["", "Tous les états de présence"], ["present", "Présent"], ["absent", "Absent"], ["excused", "Excusé"], ["unmarked", "Non renseigné"]] as const;
const statusText: Record<string, string> = { present: "Présent", absent: "Absent", excused: "Excusé" };
const levelText: Record<string, string> = { beginner: "Débutant", developing: "En progression", advanced: "Avancé" };

function dateLabel(day: string) { return new Intl.DateTimeFormat("fr-TN", { dateStyle: "full", timeZone: "Africa/Tunis" }).format(new Date(`${day}T12:00:00+01:00`)); }
function timeLabel(session: SessionRow) {
  if (!session.starts_at || !session.ends_at) return "Heure non renseignée";
  const format = (value: string) => new Intl.DateTimeFormat("fr-TN", { hour: "2-digit", minute: "2-digit", timeZone: session.timezone }).format(new Date(value));
  return `${format(session.starts_at)} – ${format(session.ends_at)} · ${session.timezone}`;
}
function markLabel(status: string | undefined) { return status ? statusText[status] ?? "Statut inconnu" : "Non renseigné"; }
function periodHref(query: Query, page: number) {
  const params = new URLSearchParams();
  for (const key of ["month", "year", "day", "rangeStart", "rangeEnd", "group", "coach", "sessionStatus", "attendanceStatus", "q", "swimmer"]) {
    const value = queryValue(query, key);
    if (value) params.set(key, value);
  }
  params.set("page", String(page));
  return `/admin/attendance?${params.toString()}`;
}
function sessionHref(session: string, query: Query, page: number) {
  const params = new URLSearchParams(periodHref(query, page).split("?")[1] ?? "");
  params.set("session", session);
  return `/admin/attendance?${params.toString()}`;
}
function swimmerHref(swimmer: string, query: Query, page: number) {
  const params = new URLSearchParams(periodHref(query, page).split("?")[1] ?? "");
  params.set("swimmer", swimmer);
  return `/admin/attendance?${params.toString()}`;
}

function FilterFields({ group, coach, month, year, day, rangeStart, rangeEnd, search, sessionStatus, attendanceStatus, swimmer, page }: { group: string; coach: string; month: number; year: number; day: string; rangeStart: string; rangeEnd: string; search: string; sessionStatus: string; attendanceStatus: string; swimmer: string; page: string }) {
  return <><input type="hidden" name="filterGroup" value={group} /><input type="hidden" name="filterCoach" value={coach} /><input type="hidden" name="filterMonth" value={month} /><input type="hidden" name="filterYear" value={year} /><input type="hidden" name="filterDay" value={day} /><input type="hidden" name="filterRangeStart" value={rangeStart} /><input type="hidden" name="filterRangeEnd" value={rangeEnd} /><input type="hidden" name="q" value={search} /><input type="hidden" name="filterSwimmer" value={swimmer} /><input type="hidden" name="sessionStatus" value={sessionStatus} /><input type="hidden" name="attendanceStatus" value={attendanceStatus} /><input type="hidden" name="page" value={page} /></>;
}

function SummaryCard({ label, value, note, tone = "neutral" }: { label: string; value: number | string; note: string; tone?: string }) {
  return <article className={`attendance-stat tone-${tone}`}><span>{label}</span><strong>{value}</strong><small>{note}</small></article>;
}

export async function Attendance({ repo, query }: { repo: Repo; query: Query }) {
  const period = attendancePeriod(query);
  const [groups, coaches, assignments, swimmers] = await Promise.all([
    allRecords(repo.listGroups), allRecords(repo.listCoaches), allRecords(repo.listSwimmerAssignments), allRecords(repo.listSwimmers),
  ]);
  const monthCalendar = await repo.attendanceSessions(period.start, period.end) as AttendanceSession[];
  const calendar = period.rangeStart === period.start && period.rangeEndExclusive === period.end
    ? monthCalendar : await repo.attendanceSessions(period.rangeStart, period.rangeEndExclusive) as AttendanceSession[];
  const selectedSwimmerId = queryId(query, "swimmer");
  const selectedSwimmer = swimmers.find((swimmer: SwimmerRow) => swimmer.id === selectedSwimmerId);
  const individualPeriodHistory = selectedSwimmer ? await repo.individualAttendanceHistory(selectedSwimmer.id, period.rangeStart, period.rangeEndExclusive) : [];
  const selectedId = queryId(query, "session");
  let selected = calendar.find(session => session.id === selectedId);
  if (selectedId && !selected) {
    const [session] = await repo.sessionById(selectedId);
    if (session) {
      const [roster, assignedCoaches] = await Promise.all([repo.roster(session.id), repo.sessionCoaches(session.id)]);
      selected = { ...session, roster, coaches: assignedCoaches } as AttendanceSession;
    }
  }
  const sessionFilters: AttendanceFilters = {
    group: queryId(query, "group"), coach: queryId(query, "coach"),
    sessionStatus: queryValue(query, "sessionStatus"), attendanceStatus: queryValue(query, "attendanceStatus"),
    search: queryValue(query, "q").slice(0, 80),
  };
  const activeGroups = groups.filter(group => !group.archived_at);
  const scopedActiveGroup = activeGroups.find(group => group.id === sessionFilters.group);
  const groupScoped = monthCalendar.filter(session => !sessionFilters.group || session.group_id === sessionFilters.group)
    .filter(session => !sessionFilters.coach || session.coaches.some(coach => coach.coach_id === sessionFilters.coach));
  const daily = attendanceSummary(groupScoped.filter(session => session.session_date === period.day));
  const monthly = attendanceSummary(groupScoped);
  const individualSessions = selectedSwimmer ? groupScoped.filter(session => session.roster.some(row => row.swimmer_id === selectedSwimmer.id && !row.withdrawn_at)) : monthCalendar;
  const individualMonthly = attendanceSummary(individualSessions);
  const matched = filterSessions(calendar, sessionFilters).filter(session => !selectedSwimmer || session.roster.some(row => row.swimmer_id === selectedSwimmer.id)).sort((a, b) => b.session_date.localeCompare(a.session_date) || b.id.localeCompare(a.id));
  const page = paginate(matched, Number(queryValue(query, "page")) || 1);
  const eligibleRules = selected ? [] : await (async () => {
    const groupId = sessionFilters.group;
    if (!groupId || !scopedActiveGroup) return [];
    const rules = await allRecords(p => repo.listScheduleRules(groupId, p));
    const weekday = new Date(`${period.day}T12:00:00Z`).getUTCDay() || 7;
    return rules.filter(rule => !rule.cancelled_at && rule.weekday === weekday && rule.valid_from <= period.day && (!rule.valid_until || period.day < rule.valid_until));
  })();
  const groupName = (id: string) => groups.find(group => group.id === id)?.name ?? selected?.group_name_snapshot ?? "Groupe archivé";
  const missing = selected ? missingRosterAssignments(selected, assignments) : [];
  const history = selected ? await allRecords<AttendanceRevision>(p => repo.sessionHistory(selected!.id, p)) : [];
  const roster = selected?.roster ?? [];
  const activeRoster = roster.filter(row => !row.withdrawn_at);
  const transitionOptions: readonly (readonly [string, string])[] = !selected ? []
    : selected.status === "scheduled" ? selected.session_date <= period.today
      ? [["open", "Ouvrir la séance"], ["cancelled", "Annuler la séance"]]
      : [["cancelled", "Annuler la séance"]]
      : selected.status === "open" ? selected.session_date <= period.today
        ? [["closed", "Terminer la séance"], ["cancelled", "Annuler la séance"]]
        : [["cancelled", "Annuler la séance"]]
        : [];

  return <div className="attendance-workspace">
    <PageHeading title="Présences" description="Séances datées, feuilles de présence et corrections conservées dans l’historique." />
    <div className="attendance-heading-note"><span className="attendance-dot" aria-hidden="true" /> Registre administrateur · données limitées à l’académie autorisée</div>

    <section className="attendance-panel" aria-labelledby="attendance-filter-title">
      <div className="attendance-panel-heading"><div><h2 id="attendance-filter-title">Période et filtres</h2><p>Les totaux suivent les séances réellement enregistrées.</p></div></div>
      <form className="attendance-filters" method="get">
        <label>Mois<select name="month" defaultValue={period.month}>{Array.from({ length: 12 }, (_, i) => <option key={i + 1} value={i + 1}>{new Intl.DateTimeFormat("fr-TN", { month: "long" }).format(new Date(2026, i, 1))}</option>)}</select></label>
        <label>Année<input name="year" type="number" min="1000" max="9998" defaultValue={period.year} required /></label>
        <label>Journée à résumer<input type="date" name="day" defaultValue={period.day} min={period.start} max={new Date(Date.parse(`${period.end}T00:00:00Z`) - 86400000).toISOString().slice(0, 10)} /></label>
        <label>Historique du<input type="date" name="rangeStart" defaultValue={period.rangeStart} /></label>
        <label>Historique au<input type="date" name="rangeEnd" defaultValue={period.rangeEnd} /></label>
        <label>Groupe<select name="group" defaultValue={sessionFilters.group}><option value="">Tous les groupes</option>{groups.map(group => <option key={group.id} value={group.id}>{group.name}{group.archived_at ? " · archivé" : ""}</option>)}</select></label>
        <label>Entraîneur<select name="coach" defaultValue={sessionFilters.coach}><option value="">Tous les entraîneurs</option>{coaches.map(coach => <option key={coach.id} value={coach.id}>{coach.display_name}{coach.archived_at ? " · archivé" : ""}</option>)}</select></label>
        <label>État de séance<select name="sessionStatus" defaultValue={sessionFilters.sessionStatus}>{sessionStatusOptions.map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
        <label>État de présence<select name="attendanceStatus" defaultValue={sessionFilters.attendanceStatus}>{attendanceStatusOptions.map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
        <label>Rechercher un nageur<input name="q" type="search" maxLength={80} defaultValue={sessionFilters.search} placeholder="Nom dans le roster" /></label>
        <button className="attendance-primary" type="submit">Afficher les séances</button>
        <Link className="attendance-reset" href="/admin/attendance" prefetch={false}>Effacer les filtres</Link>
      </form>
    </section>

    <section className="attendance-summary" aria-label="Synthèse des présences">
      <div className="attendance-summary-heading"><div><p className="attendance-eyebrow">SYNTHÈSE QUOTIDIENNE</p><h2>{dateLabel(period.day)}</h2></div><span>{daily.sessions} séance(s) non annulée(s)</span></div>
      <div className="attendance-stats">
        <SummaryCard label="Roster actif" value={daily.eligible} note="Entrées non retirées" />
        <SummaryCard label="Présents" value={daily.present} note="Marques enregistrées" tone="success" />
        <SummaryCard label="Absents" value={daily.absent} note="Marques enregistrées" tone="danger" />
        <SummaryCard label="Excusés" value={daily.excused} note="Marques enregistrées" tone="warning" />
        <SummaryCard label="Non renseignés" value={daily.unmarked} note="Roster actif sans marque" />
        <SummaryCard label="Taux parmi les marques" value={daily.rate === null ? "—" : `${daily.rate} %`} note="Présents ÷ statuts renseignés" tone="aqua" />
      </div>
      <div className="attendance-session-totals" aria-label="États des séances du jour"><span>Planifiées <strong>{daily.scheduled}</strong></span><span>Ouvertes <strong>{daily.open}</strong></span><span>Terminées <strong>{daily.closed}</strong></span><span>Annulées <strong>{daily.cancelled}</strong></span></div>
      <div className="attendance-summary-heading attendance-month-heading"><div><p className="attendance-eyebrow">SYNTHÈSE MENSUELLE</p><h2>{period.label}</h2></div><span>{monthly.sessions} séance(s) non annulée(s)</span></div>
      <div className="attendance-stats attendance-month-stats">
        <SummaryCard label="Roster actif" value={monthly.eligible} note="Entrées non retirées" />
        <SummaryCard label="Présents" value={monthly.present} note="Marques enregistrées" tone="success" />
        <SummaryCard label="Absents" value={monthly.absent} note="Marques enregistrées" tone="danger" />
        <SummaryCard label="Excusés" value={monthly.excused} note="Marques enregistrées" tone="warning" />
        <SummaryCard label="Non renseignés" value={monthly.unmarked} note="Roster actif sans marque" />
        <SummaryCard label="Taux parmi les marques" value={monthly.rate === null ? "—" : `${monthly.rate} %`} note="Présents ÷ statuts renseignés" tone="aqua" />
      </div>
      <div className="attendance-session-totals" aria-label="États des séances sur le mois">
        <span>Planifiées <strong>{monthly.scheduled}</strong></span><span>Ouvertes <strong>{monthly.open}</strong></span><span>Terminées <strong>{monthly.closed}</strong></span><span>Annulées <strong>{monthly.cancelled}</strong></span>
      </div>
      <p className="attendance-footnote">Les synthèses quotidiennes et mensuelles restent liées au mois sélectionné et aux filtres groupe/entraîneur. L’intervalle « Historique » filtre le registre, les séances listées et l’historique individuel. Les marques sont comptées dans les séances non annulées, y compris les séances planifiées. Les retraits sont exclus. Le taux utilise uniquement les statuts renseignés : présent, absent ou excusé. Une absence de marque n’est jamais convertie en absence.</p>
    </section>

    {!selected && selectedSwimmer && <section className="attendance-panel attendance-individual" aria-labelledby="attendance-individual-title">
      <div className="attendance-panel-heading"><div><p className="attendance-eyebrow">SUIVI INDIVIDUEL</p><h2 id="attendance-individual-title">{selectedSwimmer.display_name}</h2><p>Historique du {dateLabel(period.rangeStart)} au {dateLabel(period.rangeEnd)} · les filtres de période restent disponibles en haut de page.</p></div><Link href={periodHref(query, page.page)} className="attendance-reset">Effacer le nageur sélectionné</Link></div>
      <div className="attendance-stats attendance-individual-stats"><SummaryCard label="Roster actif" value={individualMonthly.eligible} note="Séances non annulées" /><SummaryCard label="Présent" value={individualMonthly.present} note="Marques enregistrées" tone="success" /><SummaryCard label="Absent" value={individualMonthly.absent} note="Marques enregistrées" tone="danger" /><SummaryCard label="Excusé" value={individualMonthly.excused} note="Marques enregistrées" tone="warning" /><SummaryCard label="Non renseigné" value={individualMonthly.unmarked} note="Sans marque d’assiduité" /><SummaryCard label="Taux parmi les marques" value={individualMonthly.rate === null ? "—" : `${individualMonthly.rate} %`} note="Présents ÷ marques renseignées" tone="aqua" /></div>
      {individualPeriodHistory.length ? <div className="attendance-history-table-wrap"><table><thead><tr><th scope="col">Séance</th><th scope="col">État de séance</th><th scope="col">Révision</th><th scope="col">Changement</th><th scope="col">Motif</th><th scope="col">Compte</th></tr></thead><tbody>{individualPeriodHistory.map(revision => <tr key={revision.id}><td>{dateLabel(revision.sessions.session_date)} · {revision.sessions.group_name_snapshot}</td><td>{sessionLabels[revision.sessions.status as keyof typeof sessionLabels] ?? revision.sessions.status}</td><td>{revision.revision}</td><td>{attendanceHistoryLabel(revision)}</td><td>{revision.reason || "Aucun motif fourni"}</td><td title={revision.actor_membership_id}>Compte {revision.actor_membership_id.slice(0, 8)}</td></tr>)}</tbody></table></div> : <div className="attendance-empty"><h3>Aucune révision sur cette période</h3><p>Les présences sans correction restent visibles dans le registre de leur séance.</p></div>}
    </section>}

    {!selected && <div className="attendance-columns">
      <section className="attendance-panel" aria-labelledby="attendance-sessions-title">
        <div className="attendance-panel-heading"><div><h2 id="attendance-sessions-title">Séances de l’intervalle</h2><p>Du {dateLabel(period.rangeStart)} au {dateLabel(period.rangeEnd)} · {matched.length} résultat(s) après filtres · page {page.page} sur {page.pages}</p></div></div>
        {page.rows.length ? <div className="attendance-session-list">{page.rows.map(session => <article key={session.id} className="attendance-session-card">
          <div className="attendance-session-card-top"><span className={`attendance-badge state-${session.status}`}>{sessionLabels[session.status]}</span><time dateTime={session.session_date}>{dateLabel(session.session_date)}</time></div>
          <h3>{session.group_name_snapshot || groupName(session.group_id)}</h3><p>{timeLabel(session)}</p>
          <p className="attendance-session-coaches">{session.coaches.map(coach => `${coach.coach_name_snapshot}${coach.is_primary ? " · principal" : ""}`).join(" · ") || "Entraîneur non renseigné"}</p>
          <p className="attendance-session-meta">{session.roster.filter(row => !row.withdrawn_at).length} nageur(s) au roster · {session.roster.filter(row => !row.withdrawn_at && attendanceMark(row.attendance)).length} marque(s)</p>
          <Link href={sessionHref(session.id, query, page.page)} className="attendance-link" prefetch={false}>Ouvrir le registre <span aria-hidden="true">↗</span></Link>
        </article>)}</div> : <div className="attendance-empty"><span aria-hidden="true">◷</span><h3>{calendar.length ? "Aucune séance ne correspond aux filtres" : "Aucune séance enregistrée pour cette période"}</h3><p>Les totaux restent à zéro tant qu’aucune séance datée n’existe.</p></div>}
        {page.pages > 1 && <nav className="attendance-pagination" aria-label="Pagination des séances"><span>Page {page.page} / {page.pages}</span><div>{page.page > 1 && <Link href={periodHref(query, page.page - 1)} prefetch={false}>Précédent</Link>}{page.page < page.pages && <Link href={periodHref(query, page.page + 1)} prefetch={false}>Suivant</Link>}</div></nav>}
      </section>
      <section className="attendance-panel attendance-create-panel" aria-labelledby="attendance-create-title">
        <div className="attendance-panel-heading"><div><h2 id="attendance-create-title">Créer une séance datée</h2><p>Le roster et les entraîneurs sont figés à partir des affectations effectives à cette date.</p></div></div>
        {groups.filter(group => !group.archived_at).length ? <form action={mutate.bind(null, "session")} className="attendance-create-form">
          <label>Groupe<select name="createGroup" defaultValue={scopedActiveGroup?.id ?? ""} required><option value="" disabled>Sélectionner un groupe</option>{(scopedActiveGroup ? [scopedActiveGroup] : activeGroups).map(group => <option key={group.id} value={group.id}>{group.name}</option>)}</select></label>
          <label>Date de séance<input type="date" name="day" defaultValue={period.day} min={period.start} max={new Date(Date.parse(`${period.end}T00:00:00Z`) - 86400000).toISOString().slice(0, 10)} required /></label>
          <label>Règle horaire effective<select name="scheduleRule"><option value="">Sans horaire défini</option>{eligibleRules.map(rule => <option key={rule.id} value={rule.id}>{rule.starts_local.slice(0, 5)} – {rule.ends_local.slice(0, 5)} · {rule.timezone}</option>)}</select></label>
          <FilterFields group={sessionFilters.group} coach={sessionFilters.coach} month={period.month} year={period.year} day={period.day} rangeStart={period.rangeStart} rangeEnd={period.rangeEnd} search={sessionFilters.search} sessionStatus={sessionFilters.sessionStatus} attendanceStatus={sessionFilters.attendanceStatus} swimmer={selectedSwimmerId} page={String(page.page)} />
          <Save>Créer la séance</Save>
          <p className="attendance-inline-note">Le serveur exige un groupe actif, un roster de nageurs et un seul entraîneur principal effectif. Pour un autre groupe avec sa règle horaire, choisissez d’abord ce groupe dans les filtres. La création échoue si les règles métier ne sont pas satisfaites.</p>
        </form> : <div className="attendance-empty"><h3>Aucun groupe disponible</h3><p>Créez ou restaurez un groupe avant de planifier une séance.</p><Link href="/admin/groups" className="attendance-link">Ouvrir les groupes ↗</Link></div>}
      </section>
    </div>}

    {selected && <section className="attendance-panel attendance-detail" aria-labelledby="attendance-detail-title">
      <div className="attendance-detail-heading"><div><p className="attendance-eyebrow">REGISTRE DE SÉANCE</p><h2 id="attendance-detail-title">{selected.group_name_snapshot}</h2><p>{dateLabel(selected.session_date)} · {timeLabel(selected)}</p></div><div className="attendance-detail-actions"><span className={`attendance-badge state-${selected.status}`}>{sessionLabels[selected.status]}</span><Link href={periodHref(query, page.page)} className="attendance-reset">Retour aux séances</Link></div></div>
      <div className="attendance-detail-meta"><span><strong>Groupe :</strong> {groupName(selected.group_id)} · {levelText[selected.level_snapshot] ?? "Niveau à vérifier"}</span><span><strong>Capacité au jour de la séance :</strong> {selected.capacity_snapshot}</span><span><strong>Entraîneur(s) :</strong> {selected.coaches.map(coach => `${coach.coach_name_snapshot}${coach.is_primary ? " · principal" : ""}`).join(" · ") || "Non renseigné"}</span><span><strong>Roster figé :</strong> {activeRoster.length} nageur(s)</span></div>
      {selected.status === "cancelled" && <p className="attendance-warning" role="status">Séance annulée. Les inscriptions historiques restent consultables et ne sont pas comptées comme des absences.</p>}
      {transitionOptions.length > 0 && <form action={mutate.bind(null, "sessionStatus")} className="attendance-status-form"><input type="hidden" name="session" value={selected.id} /><input type="hidden" name="group" value={selected.group_id} /><input type="hidden" name="version" value={selected.row_version} /><FilterFields group={sessionFilters.group} coach={sessionFilters.coach} month={period.month} year={period.year} day={period.day} rangeStart={period.rangeStart} rangeEnd={period.rangeEnd} search={sessionFilters.search} sessionStatus={sessionFilters.sessionStatus} attendanceStatus={sessionFilters.attendanceStatus} swimmer={selectedSwimmerId} page={String(page.page)} /><label>État suivant<select name="status" defaultValue={transitionOptions[0]?.[0]}>{transitionOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label><Save>Mettre à jour la séance</Save><p>Les transitions sont contrôlées par les règles métier existantes.</p></form>}

      {missing.length > 0 && <aside className="attendance-warning"><h3>Affectations effectives absentes du roster figé</h3><p>{missing.length} nageur(s) étaient affectés à ce groupe à la date de séance, mais ne figurent pas dans son roster. Aucune absence n’est créée automatiquement.</p><ul>{missing.map(row => <li key={row.id}>{swimmers.find((swimmer: SwimmerRow) => swimmer.id === row.swimmer_id)?.display_name ?? "Nageur non disponible"}</li>)}</ul></aside>}

      <div className="attendance-roster-heading"><div><h3>Roster attendu</h3><p>Le registre s’appuie sur l’instantané créé avec la séance.</p></div><span>{activeRoster.length} actif(s) · {roster.length - activeRoster.length} retiré(s)</span></div>
      {roster.length ? <div className="attendance-roster">{roster.map((row: SessionRosterRow) => {
        const mark = attendanceMark(row.attendance);
        const eligibility = rosterEligibility(row, selected!.session_date, assignments);
        const canMark = (selected!.status === "open" || selected!.status === "closed") && selected!.session_date <= period.today && !row.withdrawn_at;
        return <article key={row.id} className={`attendance-roster-row ${row.withdrawn_at ? "is-withdrawn" : ""}`}>
          <div className="attendance-swimmer-info"><Link href={swimmerHref(row.swimmer_id, query, page.page)} className="attendance-swimmer-link" prefetch={false}>{row.swimmer_name_snapshot} · historique</Link><Link href={`/admin/swimmers?swimmer=${row.swimmer_id}`} className="attendance-swimmer-profile" prefetch={false}>Ouvrir la fiche nageur ↗</Link><span>{levelText[row.level_snapshot] ?? "Niveau à vérifier"} · {row.roster_source === "group" ? "Affectation de groupe" : row.roster_source === "manual" ? "Ajout manuel" : "Import"}</span>
            {!eligibility.assigned && <span className="attendance-assignment-warning">{eligibility.reason}</span>}{row.withdrawn_at && <span className="attendance-assignment-warning">Retiré du roster · {row.withdrawal_reason}</span>}{row.added_reason && row.roster_source !== "group" && <span>Motif d’ajout : {row.added_reason}</span>}
          </div>
          <span className={`attendance-badge mark-${mark?.status ?? "blank"}`}>{markLabel(mark?.status)}</span>
          {canMark ? <form action={mutate.bind(null, "attendance")} className="attendance-mark-form">
            <input type="hidden" name="swimmer" value={row.swimmer_id} /><input type="hidden" name="session" value={selected!.id} /><input type="hidden" name="group" value={selected!.group_id} /><input type="hidden" name="request" value={randomUUID()} /><input type="hidden" name="version" value={row.attendance_version} />
            <FilterFields group={sessionFilters.group} coach={sessionFilters.coach} month={period.month} year={period.year} day={period.day} rangeStart={period.rangeStart} rangeEnd={period.rangeEnd} search={sessionFilters.search} sessionStatus={sessionFilters.sessionStatus} attendanceStatus={sessionFilters.attendanceStatus} swimmer={selectedSwimmerId} page={String(page.page)} />
            <label>Présence<select name="status" defaultValue={mark?.status ?? "blank"} aria-label={`Présence de ${row.swimmer_name_snapshot}`}>{attendanceOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
            <label>Motif {selected!.status === "closed" ? "(requis pour correction)" : "(facultatif)"}<input name="reason" type="text" maxLength={160} required={selected!.status === "closed"} aria-label={`Motif de correction pour ${row.swimmer_name_snapshot}`} /></label><Save>Enregistrer</Save>
          </form> : <span className="attendance-readonly">{row.withdrawn_at ? "Retiré" : selected.status === "scheduled" ? "Séance non ouverte" : selected.session_date > period.today ? "Date future" : "Consultation"}</span>}
        </article>;
      })}</div> : <div className="attendance-empty"><h3>Aucun nageur dans le roster</h3><p>La séance conserve son roster figé. Une absence de roster n’ajoute aucune marque.</p></div>}

      <section className="attendance-history" aria-labelledby="attendance-history-title"><div className="attendance-roster-heading"><div><h3 id="attendance-history-title">Historique des corrections</h3><p>Historique append-only fourni par la base. Les marques courantes sont distinctes des révisions.</p></div><span>{history.length} révision(s)</span></div>
        {history.length ? <div className="attendance-history-table-wrap"><table><thead><tr><th scope="col">Date de modification</th><th scope="col">Nageur</th><th scope="col">Révision</th><th scope="col">Changement</th><th scope="col">Motif</th><th scope="col">Compte</th></tr></thead><tbody>{history.map((revision: AttendanceRevision) => <tr key={revision.id}><td><time dateTime={revision.created_at}>{new Intl.DateTimeFormat("fr-TN", { dateStyle: "short", timeStyle: "short", timeZone: "Africa/Tunis" }).format(new Date(revision.created_at))}</time></td><td>{roster.find((row: SessionRosterRow) => row.swimmer_id === revision.swimmer_id)?.swimmer_name_snapshot ?? <Link href={`/admin/swimmers?swimmer=${revision.swimmer_id}`} className="attendance-link">Ouvrir le nageur</Link>}</td><td>{revision.revision}</td><td>{attendanceHistoryLabel(revision)}</td><td>{revision.reason || "Aucun motif fourni"}</td><td title={revision.actor_membership_id}>Compte {revision.actor_membership_id.slice(0, 8)}</td></tr>)}</tbody></table></div> : <p className="attendance-empty-inline">Aucune correction enregistrée pour cette séance.</p>}
      </section>
    </section>}

    {!calendar.length && !groups.length && <p className="attendance-empty-inline">Aucune donnée de séance n’est disponible pour cette académie.</p>}
  </div>;
}
