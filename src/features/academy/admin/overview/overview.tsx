import Link from "next/link";
import type { ReactNode } from "react";
import type { Query, Repo } from "../view-helpers";
import { billingStates, frenchMonths, reportingPeriod } from "./model";
import { radarSnapshot } from "../radar/load";

function Metric({ label, value, scope, href, icon }: { label: string; value: number; scope: string; href: string; icon: string }) {
  return <Link href={href} prefetch={false} className="overview-metric">
    <span className="overview-metric-top"><span>{label}</span><span aria-hidden="true" className="overview-metric-icon">{icon}</span></span>
    <strong>{value.toLocaleString("fr-TN")}</strong><span className="overview-metric-scope">{scope}</span>
    <span className="overview-metric-link">Consulter <span aria-hidden="true">↗</span></span>
  </Link>;
}
function Panel({ title, subtitle, href, children }: { title: string; subtitle: string; href: string; children: ReactNode }) {
  return <section className="overview-panel"><div className="overview-panel-heading"><div><h2>{title}</h2><p>{subtitle}</p></div><Link href={href} prefetch={false} aria-label={`Consulter ${title.toLowerCase()}`} className="overview-panel-link">Voir <span aria-hidden="true">↗</span></Link></div>{children}</section>;
}

export async function AdminOverview({ repo, query }: { repo: Repo; query: Query }) {
  const period = reportingPeriod(query);
  const [counts, summary, activity, radar] = await Promise.all([
    repo.dashboard(period.year, period.month), repo.summaries(), repo.overviewActivity(period.start, period.end), radarSnapshot(repo),
  ]);
  const total = billingStates.reduce((sum, state) => sum + counts.recordedMonthlyStatuses[state.key], 0);
  const asOf = new Intl.DateTimeFormat("fr-TN", { dateStyle: "long", timeZone: "Africa/Tunis" }).format(new Date(`${period.today}T12:00:00+01:00`));
  return <div className="admin-overview">
    <div className="overview-heading"><div><p className="overview-eyebrow">PILOTAGE DE L’ACADÉMIE</p><h1>Vue d’ensemble</h1><p>Votre activité, en un regard.</p></div><Link href="/admin/swimmers#register-swimmer" className="overview-primary" prefetch={false}><span aria-hidden="true">＋</span> Ajouter un nageur</Link></div>
    <div className="overview-context"><span><span className="overview-live-dot" aria-hidden="true" /> Situation au {asOf} · Tunis</span><span>Les indicateurs généraux reflètent les données actuelles.</span></div>
    <div className="overview-metrics">
      <Metric label="Nageurs" value={counts.swimmers} scope="Fiches non archivées · tous statuts" href="/admin/swimmers" icon="◎" />
      <Metric label="Groupes" value={counts.groups} scope="Groupes non archivés" href="/admin/groups" icon="▦" />
      <Metric label="Abonnements en cours" value={summary.total} scope="Confirmés et en cours à ce jour" href="/admin/subscriptions" icon="▤" />
      <Metric label="Séances du mois sélectionné" value={activity.sessions} scope={`${period.label} · hors annulations`} href="/admin/attendance" icon="◷" />
    </div>
    <form className="overview-period" action="/admin/dashboard">
      <div><h2>Période de suivi</h2><p>Présences et observations mensuelles</p></div>
      <label>Mois<select name="month" defaultValue={period.month}>{frenchMonths.map((month, index) => <option key={month} value={index + 1}>{month}</option>)}</select></label>
      <label>Année<input type="number" name="year" defaultValue={period.year} min="1000" max="9998" required /></label>
      <button className="overview-secondary" type="submit">Afficher</button>
    </form>
    <div className="overview-grid">
      <Panel title="Suivi des paiements" subtitle={period.label} href={`/admin/subscriptions?month=${period.month}&year=${period.year}`}>
        <div className="overview-panel-summary"><strong>{total}</strong><span>observations enregistrées</span></div>
        <dl className="overview-status-list">{billingStates.map(state => {
          const value = counts.recordedMonthlyStatuses[state.key];
          return <div key={state.key} className={`overview-status-row tone-${state.tone}`}><dt><span className="overview-status-dot" aria-hidden="true" />{state.label}</dt><dd>{value}<span className="overview-status-track" aria-hidden="true"><span style={{ width: `${total ? value / total * 100 : 0}%` }} /></span></dd></div>;
        })}</dl>
        {!total && <p className="overview-empty">Aucune observation enregistrée pour cette période.</p>}
        <p className="overview-footnote">Statuts déclarés uniquement. Ils ne mesurent ni les encaissements ni les soldes. Une observation absente reste distincte d’une valeur vide enregistrée.</p>
      </Panel>
      <Panel title="Présences" subtitle={`${period.label} · séances non annulées`} href="/admin/attendance">
        <div className="overview-panel-summary"><strong>{activity.roster}</strong><span>inscriptions aux séances · hors retraits</span></div>
        <dl className="overview-attendance">{[
          ["Présent", activity.present, "success"], ["Absent", activity.absent, "danger"],
          ["Excusé", activity.excused, "warning"], ["Non renseigné", activity.unmarked, "neutral"],
        ].map(([label, value, tone]) => <div key={label} className={`tone-${tone}`}><dt><span className="overview-status-dot" aria-hidden="true" />{label}</dt><dd>{value}</dd></div>)}</dl>
        {!activity.roster && <p className="overview-empty">Aucun nageur inscrit à une séance sur cette période.</p>}
        <Link href="/admin/attendance" prefetch={false} className="overview-secondary overview-wide">Ouvrir le registre des présences ↗</Link>
        <p className="overview-footnote">Un nageur peut figurer dans plusieurs séances. Les corrections sont conservées dans l’historique du registre.</p>
      </Panel>
      <Panel title="Abonnements par formule" subtitle="Abonnements confirmés en cours à ce jour · 5 premières formules par nom" href="/admin/subscriptions">
        {summary.plans.length ? <ul className="overview-list">{summary.plans.map(plan => <li key={plan.id}><Link href={`/admin/subscriptions?plan=${plan.id}`} prefetch={false}>{plan.label}</Link><strong>{plan.count}</strong></li>)}</ul> : <p className="overview-empty">Aucune formule enregistrée. Créez une formule depuis les abonnements.</p>}
      </Panel>
      <Panel title="Radar de présence" subtitle={`${radar.label} · alertes en cours`} href="/admin/radar">
        <div className="overview-documents"><div><h3>Assiduité</h3><dl>
          <div><dt>Familles à contacter</dt><dd>{radar.toContact}</dd></div>
          <div><dt>Nageurs en alerte</dt><dd>{radar.swimmers}</dd></div>
          <div><dt>Séances non renseignées</dt><dd>{radar.unmarked}</dd></div>
          <div><dt>Taux de présence du mois</dt><dd>{radar.rate === null ? "—" : `${radar.rate} %`}</dd></div>
        </dl></div></div>
        <Link href="/admin/radar" prefetch={false} className="overview-secondary overview-wide">Ouvrir le radar de présence ↗</Link>
        <p className="overview-footnote">Taux = présents ÷ présences renseignées. Aucun message n’est envoyé automatiquement.</p>
      </Panel>
      <Panel title="Documents d’inscription" subtitle="Nageurs actifs · situation au jour de l’académie" href="/admin/documents">
        <div className="overview-documents"><div><h3>À régulariser</h3><dl>
          <div><dt>Nageurs concernés</dt><dd>{summary.documents.swimmersToRegularize}</dd></div>
          <div><dt>Documents manquants</dt><dd>{summary.documents.missing}</dd></div>
          <div><dt>Expirés ou refusés</dt><dd>{summary.documents.expiredOrRejected}</dd></div>
          <div><dt>Expirent sous 30 jours</dt><dd>{summary.documents.expiring}</dd></div>
          <div><dt>À vérifier</dt><dd>{summary.documents.review}</dd></div>
        </dl></div></div>
        <Link href="/admin/documents" prefetch={false} className="overview-secondary overview-wide">Voir les documents à régulariser ↗</Link>
        <p className="overview-footnote">Un document obligatoire sans statut enregistré compte comme manquant.</p>
      </Panel>
    </div>
    <section className="overview-panel overview-groups"><div className="overview-panel-heading"><div><h2>Vos groupes</h2><p>5 premiers groupes non archivés par nom</p></div><Link href="/admin/groups" prefetch={false} className="overview-panel-link">Tous les groupes ↗</Link></div>
      {summary.groups.length ? <ul>{summary.groups.map(group => <li key={group.id}><Link href={`/admin/groups?group=${group.id}`} prefetch={false}><span><strong>{group.name}</strong><span>{({ beginner: "Débutant", developing: "En progression", advanced: "Avancé" } as Record<string, string>)[group.level] ?? "Niveau à vérifier"}</span></span><span>Capacité {group.capacity}<span aria-hidden="true"> ↗</span></span></Link></li>)}</ul> : <p className="overview-empty">Aucun groupe disponible. Créez votre premier groupe pour organiser les entraînements.</p>}
    </section>
    {counts.openImportExceptions > 0 && <aside className="overview-import" aria-labelledby="overview-import-title"><div><h2 id="overview-import-title">Imports à vérifier</h2><p>{counts.openImportExceptions} anomalie(s) ouverte(s) dans les données de l’application.</p></div><Link href="/admin/registrations" prefetch={false} className="overview-secondary">Examiner les anomalies ↗</Link></aside>}
    <nav className="overview-shortcuts" aria-label="Accès rapides"><h2>Accès rapides</h2>{[["swimmers", "Gérer les nageurs"], ["coaches", "Gérer les entraîneurs"], ["groups", "Organiser les groupes"], ["attendance", "Saisir les présences"]].map(([path, label]) => <Link href={`/admin/${path}`} prefetch={false} key={path}>{label} <span aria-hidden="true">↗</span></Link>)}</nav>
  </div>;
}
