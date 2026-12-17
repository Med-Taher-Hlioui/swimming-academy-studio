import Link from "next/link";
import { publicSiteConfig } from "../../../../config/public-site";
import {
  coachBreakdown, contactMessage, followupLabels, groupBreakdown, followupStatuses, followupViews, longDay, periodKinds, visibleFollowups,
  type Breakdown, type FollowupView, type PeriodKind, type Tally,
} from "../../radar/rules";
import { mutate } from "../actions";
import { academyDay, allRecords } from "../management-rules";
import { Hidden, Input, Save, Select } from "../ui";
import { queryValue, type Query, type Repo } from "../view-helpers";
import { CopyButton } from "./copy-button";
import { loadRadar } from "./load";

const periodNames: Record<PeriodKind, string> = { week: "Semaine", month: "Mois", season: "Saison" };
const viewNames: Record<FollowupView, string> = { open: "En cours", resolved: "Résolus", all: "Tous" };
const rate = (tally: Tally) => tally.rate === null ? "—" : `${tally.rate} %`;
const statusTone = { to_contact: "is-danger", contacted: "is-warning", resolved: "is-active" } as const;
const dateTime = (value: string) => new Intl.DateTimeFormat("fr-TN", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Tunis" }).format(new Date(value));

function filters(query: Query) {
  const period = queryValue(query, "period"), day = queryValue(query, "day"), view = queryValue(query, "view");
  return {
    period: (periodKinds as readonly string[]).includes(period) ? period as PeriodKind : "month" as PeriodKind,
    day: /^\d{4}-\d{2}-\d{2}$/.test(day) && !Number.isNaN(Date.parse(day + "T00:00:00Z")) ? day : academyDay(),
    view: (followupViews as readonly string[]).includes(view) ? view as FollowupView : "open" as FollowupView,
  };
}
type Filters = ReturnType<typeof filters>;
const href = (f: Filters, change: Partial<Filters> = {}) => "/admin/radar?" + new URLSearchParams({ ...f, ...change }).toString();
const Keep = ({ f }: { f: Filters }) => <><Hidden name="period" value={f.period} /><Hidden name="day" value={f.day} /><Hidden name="view" value={f.view} /></>;

function BreakdownList({ title, rows, empty }: { title: string; rows: Breakdown[]; empty: string }) {
  return <section className="radar-panel"><h2>{title}</h2>
    {rows.length ? <ul className="radar-breakdown">{rows.map(row => {
      const swimmers = [...row.swimmers.entries()].toSorted(([, a], [, b]) => (a.tally.rate ?? 101) - (b.tally.rate ?? 101) || a.name.localeCompare(b.name, "fr"));
      return <li key={row.id}><details><summary>
        <span className="radar-breakdown-name"><strong>{row.name}</strong><small>{row.sessions} séance{row.sessions > 1 ? "s" : ""} · {row.tally.present} présent · {row.tally.absent} absent · {row.tally.excused} excusé · {row.tally.unmarked} non renseigné</small></span>
        <span className={`swimmer-pill ${row.tally.rate === null ? "is-neutral" : row.tally.rate < 60 ? "is-danger" : row.tally.rate < 80 ? "is-warning" : "is-active"}`}>{rate(row.tally)}</span>
      </summary><ul className="radar-swimmers">{swimmers.map(([id, swimmer]) => <li key={id}><span>{swimmer.name}</span><span>{rate(swimmer.tally)} <small>({swimmer.tally.present}/{swimmer.tally.marked})</small></span></li>)}</ul></details></li>;
    })}</ul> : <p className="swimmer-empty-inline">{empty}</p>}
  </section>;
}

export async function Radar({ repo, query }: { repo: Repo; query: Query }) {
  const f = filters(query);
  const [radar, contacts, links] = await Promise.all([loadRadar(repo, f.period, f.day), allRecords(repo.listContacts), allRecords(repo.listAllContactLinks)]);
  const alerts = visibleFollowups(radar.alerts, f.view);
  const open = radar.alerts.filter(alert => alert.status !== "resolved");
  const guardiansOf = (swimmer: string) => links.filter(link => link.swimmer_id === swimmer)
    .map(link => contacts.find(contact => contact.id === link.contact_id)).filter(contact => contact && !contact.archived_at);
  const academy = publicSiteConfig.brand.name;
  return <div className="swimmer-directory radar-page">
    <header className="swimmer-page-heading"><div><p className="swimmer-eyebrow">ADMINISTRATION · ASSIDUITÉ</p><h1>Radar de présence</h1>
      <p>Repérez les nageurs qui décrochent, sous quel entraîneur, et les familles à appeler.</p></div></header>

    <form action="/admin/radar" className="radar-period">
      <Select label="Période" name="period" value={f.period} options={periodKinds.map(kind => [kind, periodNames[kind]] as const)} />
      <Input label="Date de référence" name="day" type="date" value={f.day} />
      <Hidden name="view" value={f.view} />
      <button className="swimmer-filter-submit" type="submit">Afficher</button>
      <p className="swimmer-muted">{radar.period.label} · du {longDay(radar.period.start)} au {longDay(radar.period.end)}</p>
    </form>

    <section className="documents-summary" aria-label="Synthèse">
      <a href="#a-contacter"><span>Familles à contacter</span><strong>{open.filter(alert => alert.status === "to_contact").length}</strong></a>
      <a href="#a-contacter"><span>Nageurs en alerte</span><strong>{new Set(open.map(alert => alert.swimmerId)).size}</strong></a>
      <a href="#seances-non-renseignees"><span>Séances non renseignées</span><strong>{radar.unmarked.length}</strong></a>
      <a href="#par-groupe"><span>Taux de présence</span><strong>{rate(radar.tally)}</strong></a>
      <a href="#seuils"><span>Seuils</span><strong className="radar-thresholds">{radar.settings.consecutiveAbsences} abs. · {radar.settings.minimumRate} %</strong></a>
    </section>

    <section className="radar-panel" id="a-contacter"><div className="radar-heading"><h2>Familles à contacter</h2>
      <nav aria-label="Filtrer le suivi" className="radar-tabs">{followupViews.map(view => <Link key={view} href={href(f, { view }) + "#a-contacter"} aria-current={view === f.view ? "page" : undefined}>{viewNames[view]}</Link>)}</nav></div>
      <p className="swimmer-muted">Alertes calculées à partir des présences : {radar.settings.consecutiveAbsences} absences consécutives (une absence excusée remet le compteur à zéro), ou moins de {radar.settings.minimumRate} % ce mois-ci après au moins 3 séances renseignées. Aucun message n’est envoyé par l’application.</p>
      {alerts.length ? <ul className="documents-list">{alerts.map(alert => {
        const guardians = guardiansOf(alert.swimmerId), message = contactMessage(alert, academy);
        return <li key={alert.kind + alert.key + alert.swimmerId} className="documents-card radar-alert">
          <div className="documents-card-head"><Link href={`/admin/swimmers?swimmer=${alert.swimmerId}`} prefetch={false} className="swimmer-person-link">
            <span className="swimmer-avatar" aria-hidden="true">{alert.swimmerName.trim().slice(0, 1).toLocaleUpperCase("fr-TN")}</span>
            <span>{alert.swimmerName}<small>{alert.groups.join(", ") || "Groupe non renseigné"}{alert.coaches.length ? " · " + alert.coaches.join(", ") : ""}</small></span></Link>
            <span className={`swimmer-pill ${statusTone[alert.status]}`}>{followupLabels[alert.status]}</span></div>
          <dl className="radar-facts">
            <div><dt>Motif</dt><dd>{alert.reason}{alert.absenceDates.length ? ` (${alert.absenceDates.map(longDay).join(", ")})` : ""}</dd></div>
            <div><dt>Dernière présence</dt><dd>{alert.lastPresent ? longDay(alert.lastPresent) : "Aucune présence enregistrée"}</dd></div>
            <div><dt>Responsable</dt><dd>{guardians.length ? guardians.map(contact => <span key={contact!.id} className="radar-contact">{contact!.display_name}
              {contact!.phone && <> · <a href={`tel:${contact!.phone}`}>{contact!.phone}</a></>}{contact!.email && <> · <a href={`mailto:${contact!.email}`}>{contact!.email}</a></>}</span>)
              : <>Aucun contact associé · <Link href={`/admin/swimmers?swimmer=${alert.swimmerId}`}>Ajouter un responsable</Link></>}</dd></div>
          </dl>
          <label className="radar-message">Message à copier<textarea readOnly rows={4} defaultValue={message} /></label>
          <CopyButton text={message} />
          <form action={mutate.bind(null, "followup")} className="radar-followup">
            <Keep f={f} /><Hidden name="swimmer" value={alert.swimmerId} /><Hidden name="kind" value={alert.kind} /><Hidden name="key" value={alert.key} />
            <Hidden name="version" value={alert.followup?.row_version} />
            <Select label="Suivi" name="status" value={alert.status === "to_contact" ? "contacted" : alert.status} options={followupStatuses.map(status => [status, followupLabels[status]] as const)} />
            <Input label="Note (facultative)" name="note" value={alert.followup?.note} maxLength={500} />
            <Save pendingText="Enregistrement…">Enregistrer le suivi</Save>
          </form>
          {alert.followup && <p className="swimmer-muted">Mis à jour {alert.followup.updated_by_name ? `par ${alert.followup.updated_by_name} ` : ""}le {dateTime(alert.followup.updated_at)}.</p>}
        </li>;
      })}</ul> : <div className="swimmer-empty"><span aria-hidden="true">✓</span><h3>{f.view === "open" ? "Aucune famille à contacter" : "Aucun suivi dans cette vue"}</h3><p>Les alertes apparaissent ici dès qu’un nageur dépasse un seuil.</p></div>}
    </section>

    <div className="radar-columns" id="par-groupe">
      <BreakdownList title="Par entraîneur" rows={coachBreakdown(radar.inPeriod)} empty="Aucune séance avec entraîneur sur cette période." />
      <BreakdownList title="Par groupe" rows={groupBreakdown(radar.inPeriod)} empty="Aucune séance sur cette période." />
    </div>

    <section className="radar-panel" id="seances-non-renseignees"><h2>Séances non renseignées</h2>
      <p className="swimmer-muted">Séances déjà passées avec au moins un nageur sans marque. À voir avec l’entraîneur concerné.</p>
      {radar.unmarked.length ? <ul className="radar-unmarked">{radar.unmarked.map(session => <li key={session.id}>
        <span><strong>{longDay(session.date)} · {session.group}</strong><small>{session.coaches.join(", ") || "Entraîneur non renseigné"} · {session.unmarked} sur {session.roster} sans marque</small></span>
        <Link href={`/admin/attendance?${new URLSearchParams({ session: session.id, group: session.groupId, month: String(Number(session.date.slice(5, 7))), year: session.date.slice(0, 4) })}`} prefetch={false} className="swimmer-secondary">Saisir ↗</Link>
      </li>)}</ul> : <p className="swimmer-empty-inline">Toutes les séances passées de la période sont renseignées.</p>}
    </section>

    <section className="radar-panel" id="seuils"><h2>Seuils d’alerte</h2>
      <form action={mutate.bind(null, "radarSettings")} className="radar-settings">
        <Keep f={f} /><Hidden name="version" value={radar.settingsRow?.row_version} />
        <Input label="Absences consécutives (2 à 10)" name="consecutive" type="number" value={radar.settings.consecutiveAbsences} required />
        <Input label="Taux minimum du mois en % (10 à 100)" name="minimumRate" type="number" value={radar.settings.minimumRate} required />
        <Save pendingText="Enregistrement…">Enregistrer les seuils</Save>
      </form>
      <p className="swimmer-muted">{radar.settingsRow ? `Modifiés ${radar.settingsRow.updated_by_name ? "par " + radar.settingsRow.updated_by_name + " " : ""}le ${dateTime(radar.settingsRow.updated_at)}.` : "Valeurs par défaut de l’académie."}</p>
    </section>
  </div>;
}
