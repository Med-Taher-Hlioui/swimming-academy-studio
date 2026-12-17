import Link from "next/link";
import type { ExtensionAudit, GroupRow, Month, Plan, Subscription, SwimmerAssignment, SwimmerRow } from "../../backend/contracts";
import { allRecords, assignedOn } from "../management-rules";
import { Publish } from "../management";
import { mutate } from "../actions";
import { Check, Hidden, Input, Save, Select } from "../ui";
import { queryId, queryValue, type Query, type Repo } from "../view-helpers";
import { reportingPeriod } from "../overview/model";
import { correctedSubscriptionPage, matchesSubscriptionFilters, paymentObservation, sourceMarker, subscriptionFinancialSummary, subscriptionFilters, subscriptionPageSize, subscriptionPeriodState } from "./model";

const paymentLabels: Record<string, string> = { paid: "Payé · P", pending: "En attente · A", unpaid: "Impayé · NP", unknown: "Inconnu · -", blank: "Valeur vide enregistrée", missing: "Aucune observation" };
const lifecycleLabels: Record<string, string> = { active: "En cours sur la période", upcoming: "À venir", expired: "Terminé avant la période", review: "À vérifier", ended: "Terminé" };
const months = ["Janvier", "Février", "Mars", "Avril", "Mai", "Juin", "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre"];
const statusOptions = [["paid", "Payé · P"], ["pending", "En attente · A"], ["unpaid", "Impayé · NP"], ["unknown", "Inconnu · -"], ["blank", "Valeur vide enregistrée"]] as const;
const money = (value: number) => `${value.toLocaleString("fr-TN", { minimumFractionDigits: 3, maximumFractionDigits: 3 })} TND`;

function FilterFields({ query, subscription }: { query: Query; subscription?: string }) {
  return <>
    <Hidden name="subscription" value={subscription}/>
    <Hidden name="month" value={queryValue(query, "month") || undefined}/><Hidden name="year" value={queryValue(query, "year") || undefined}/>
    <Hidden name="q" value={queryValue(query, "q") || undefined}/><Hidden name="payment" value={queryValue(query, "payment") || undefined}/>
    <Hidden name="status" value={queryValue(query, "status") || undefined}/><Hidden name="planFilter" value={queryValue(query, "planFilter") || undefined}/>
    <Hidden name="page" value={queryValue(query, "page") || undefined}/>
  </>;
}

function SubscriptionForm({ record, swimmerId, plan, query }: { record?: Subscription; swimmerId: string; plan: Plan; query: Query }) {
  return <form action={mutate.bind(null, record ? "term" : "subscription")} className="subscription-form">
    {record ? <><Hidden name="id" value={record.id}/><Hidden name="version" value={record.row_version}/></> : null}
    <Hidden name="swimmer" value={swimmerId}/><Hidden name="plan" value={plan.id}/>
    <FilterFields query={query} subscription={record?.id}/>
    <div className="subscription-form-grid">
      <Input label="Début de l’abonnement" name="start" type="date" value={record?.starts_on} required/>
      <Input label="Fin exclusive (facultative)" name="end" type="date" value={record?.ends_before}/>
      {record ? <Select label="État du terme" name="lifecycle" value={record.lifecycle} options={[["review", "À vérifier"], ["confirmed", "Confirmé"], ["ended", "Terminé"]]}/> : null}
    </div>
    {!record && <p className="subscription-hint">Formule sélectionnée : {plan.label} · {money(Number(plan.monthly_price_tnd))} par mois. Le prix est enregistré comme instantané sur ce terme. Une reconduction crée un nouveau terme et respecte les conflits de dates.</p>}
    <Save>{record ? "Enregistrer le terme" : "Créer l’abonnement"}</Save>
  </form>;
}

function PaymentForm({ subscription, observation, year, month, query }: { subscription: Subscription; observation: Month | undefined; year: number; month: number; query: Query }) {
  return <form action={mutate.bind(null, "month")} className="subscription-form">
    <Hidden name="subscription" value={subscription.id}/><Hidden name="swimmer" value={subscription.swimmer_id}/>
    <Hidden name="id" value={observation?.id}/><Hidden name="version" value={observation?.row_version}/><Hidden name="year" value={year}/><Hidden name="month" value={month}/>
    <FilterFields query={query} subscription={subscription.id}/>
    <Select label={observation ? "Corriger le statut mensuel" : "Enregistrer un statut mensuel"} name="status" value={observation ? observation.normalized_status ?? "blank" : undefined}
      required options={[["", "Choisir un statut"], ...statusOptions]}/>
    <p className="subscription-hint">P = payé · A = en attente · NP = impayé · – = inconnu · vide = valeur vide. L’absence d’observation reste distincte. Aucune de ces valeurs ne crée un encaissement ou une dette.</p>
    <Save>{observation ? "Enregistrer la correction" : "Enregistrer le statut"}</Save>
  </form>;
}

function AuditTimeline({ rows }: { rows: ExtensionAudit[] }) {
  if (!rows.length) return <p className="subscription-empty-inline">Aucun événement d’audit disponible pour cet abonnement.</p>;
  return <ol className="subscription-history">{rows.map((row) => <li key={row.id}>
    <strong>{new Intl.DateTimeFormat("fr-TN", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Tunis" }).format(new Date(row.created_at))}</strong>
    <span>{row.entity === "subscription_monthly_statuses" ? "Observation mensuelle" : "Abonnement"} · {row.operation === "INSERT" ? "créé" : row.operation === "UPDATE" ? "modifié" : "supprimé"}</span>
    {(row.previous_status !== null || row.new_status !== null) && <span>{row.previous_status ?? "∅"} → {row.new_status ?? "∅"}</span>}
    {row.reason_code && <span>Motif : {row.reason_code}</span>}
  </li>)}</ol>;
}

export async function Subscriptions({ repo, query }: { repo: Repo; query: Query }) {
  const filters = subscriptionFilters(query);
  const defaultPeriod = reportingPeriod(query);
  const month = defaultPeriod.month, year = defaultPeriod.year, selectedId = queryId(query, "subscription"), planId = queryId(query, "plan");
  const [plans, subscriptions, swimmers, groups, swimmerAssignments, monthsForPeriod] = await Promise.all([
    allRecords((page) => repo.listPlans(page)), allRecords((page) => repo.listAllSubscriptions(page)),
    allRecords((page) => repo.listSwimmers(page)), allRecords((page) => repo.listGroups(page)),
    allRecords((page) => repo.listSwimmerAssignments(page)), allRecords((page) => repo.listPeriodMonths(year, month, page)),
  ]);
  const swimmerMap = new Map(swimmers.map((row: SwimmerRow) => [row.id, row]));
  const groupMap = new Map(groups.map((row: GroupRow) => [row.id, row]));
  const planMap = new Map(plans.map((row: Plan) => [row.id, row]));
  const monthMap = new Map(monthsForPeriod.map((row: Month) => [row.subscription_id, row]));
  const assignmentAtStart = new Map<string, SwimmerAssignment>();
  for (const assignment of swimmerAssignments as SwimmerAssignment[]) if (assignedOn(assignment, `${year}-${String(month).padStart(2, "0")}-01`)) assignmentAtStart.set(assignment.swimmer_id, assignment);
  const ordered = subscriptions.filter((row: Subscription) => matchesSubscriptionFilters(row, swimmerMap.get(row.swimmer_id)?.display_name ?? "Nageur inconnu", paymentObservation(monthMap.get(row.id)), filters, year, month))
    .sort((a: Subscription, b: Subscription) => (swimmerMap.get(a.swimmer_id)?.display_name ?? "").localeCompare(swimmerMap.get(b.swimmer_id)?.display_name ?? "", "fr") || (a.starts_on ?? "").localeCompare(b.starts_on ?? ""));
  const page = correctedSubscriptionPage(filters.page, ordered.length), visibleRows = ordered.slice(page * subscriptionPageSize, (page + 1) * subscriptionPageSize);
  const selected = subscriptions.find((row: Subscription) => row.id === selectedId);
  const selectedSwimmer = selected ? swimmerMap.get(selected.swimmer_id) : undefined;
  const selectedPlan = selected ? planMap.get(selected.plan_id) : plans.find((row: Plan) => row.id === planId);
  const selectedMonths = selected ? await allRecords((pageState) => repo.listMonths(selected.id, pageState)) : [];
  const selectedAuditIds = selected ? [selected.id, ...selectedMonths.map((row: Month) => row.id)] : [];
  const auditPages = selectedAuditIds.length ? await Promise.all(selectedAuditIds.map((id) => allRecords((pageState) => repo.listSubscriptionAudit(id, pageState)))) : [];
  const selectedAudit = auditPages.flat().sort((a, b) => b.created_at.localeCompare(a.created_at));
  const selectedObservation = selected ? monthMap.get(selected.id) : undefined;
  const summary = subscriptionFinancialSummary(subscriptions, monthsForPeriod, year, month);
  const selectedMonthLabel = `${months[month - 1]} ${year}`;
  const queryFor = (next: Record<string, string | number>) => {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries({ q: filters.search, payment: filters.payment, status: filters.lifecycle, planFilter: filters.plan, month, year, ...next })) if (value !== "" && value !== "all") params.set(key, String(value));
    return `/admin/subscriptions?${params.toString()}`;
  };
  const editPlanHref = (id: string) => queryFor({ plan: id });

  return <div className="subscription-workspace">
    <header className="subscription-heading"><div><p className="subscription-eyebrow">GESTION DES ABONNEMENTS</p><h1>Abonnements & paiements</h1><p>Termes, formules et observations mensuelles autorisés par l’académie.</p></div><span className="subscription-period-chip">{selectedMonthLabel}</span></header>
    <section className="subscription-finance" aria-label={`Indicateurs d’abonnement pour ${selectedMonthLabel}`}>
      <article><span>Valeur mensuelle indicative</span><strong>{money(summary.expectedMonthlyTnd)}</strong><small>{summary.eligibleCount} terme(s) confirmé(s) couvrant le mois, sans prorata</small></article>
      <article><span>Statuts « payé »</span><strong>{money(summary.paidIndicationTnd)}</strong><small>Valeur tarifaire associée, pas une preuve d’encaissement</small></article>
      <article><span>Valeur des statuts en attente</span><strong>{money(summary.pendingIndicationTnd)}</strong><small>Statuts déclarés, sans preuve d’encaissement</small></article>
      <article><span>Valeur du statut impayé</span><strong>{money(summary.unpaidIndicationTnd)}</strong><small>Statut déclaré, pas un solde ou une dette</small></article>
      <article><span>À clarifier</span><strong>{summary.unknown + summary.blank + summary.missing}</strong><small>{summary.unknown} inconnu(s) · {summary.blank} vide(s) · {summary.missing} sans observation</small></article>
    </section>
    <dl className="subscription-status-counts" aria-label={`Nombre d’observations mensuelles pour ${selectedMonthLabel}`}>
      <div><dt>Payé</dt><dd>{summary.monthlyStatusCounts.paid}</dd></div><div><dt>En attente</dt><dd>{summary.monthlyStatusCounts.pending}</dd></div>
      <div><dt>Impayé</dt><dd>{summary.monthlyStatusCounts.unpaid}</dd></div><div><dt>Inconnu</dt><dd>{summary.monthlyStatusCounts.unknown}</dd></div>
      <div><dt>Vide enregistré</dt><dd>{summary.monthlyStatusCounts.blank}</dd></div><div><dt>Sans observation</dt><dd>{summary.missing}</dd></div>
    </dl>
    <p className="subscription-disclaimer">Les données disponibles ne contiennent pas de transactions, de reçus ni de montants réellement encaissés. Les montants « payé », « en attente » et « impayé » multiplient le statut observé par le prix mensuel enregistré et ne constituent ni une preuve de paiement ni un solde dû. Inconnu, vide et absence d’observation sont exclus.</p>
    {summary.noStartDate > 0 && <p className="subscription-warning" role="status">{summary.noStartDate} abonnement(s) confirmé(s) sans date de début sont exclus des estimations mensuelles.</p>}

    <div className="subscription-main-grid">
      <section className="subscription-panel subscription-directory">
        <div className="subscription-panel-heading"><div><h2>Répertoire</h2><p>{ordered.length} abonnement(s) correspondant aux filtres</p></div></div>
        <form method="get" action="/admin/subscriptions" className="subscription-filters">
          <label>Rechercher un nageur<input name="q" defaultValue={filters.search} placeholder="Nom du nageur" maxLength={80}/></label>
          <label>État du terme<select name="status" defaultValue={filters.lifecycle}><option value="all">Tous</option><option value="active">En cours sur la période</option><option value="upcoming">À venir</option><option value="expired">Terminé avant la période</option><option value="review">À vérifier</option><option value="ended">Terminé</option></select></label>
          <label>Statut mensuel<select name="payment" defaultValue={filters.payment}><option value="all">Tous les statuts</option><option value="paid">Payé · P</option><option value="pending">En attente · A</option><option value="unpaid">Impayé · NP</option><option value="unknown">Inconnu · -</option><option value="blank">Valeur vide enregistrée</option><option value="missing">Aucune observation</option></select></label>
          <label>Formule<select name="planFilter" defaultValue={filters.plan}><option value="">Toutes les formules</option>{plans.map((plan: Plan) => <option key={plan.id} value={plan.id}>{plan.label}</option>)}</select></label>
          <label>Mois<select name="month" defaultValue={month}>{months.map((name, index) => <option key={name} value={index + 1}>{name}</option>)}</select></label>
          <label>Année<input type="number" name="year" defaultValue={year} min={1000} max={9998}/></label>
          <button type="submit" className="subscription-primary">Filtrer</button>
          <Link href="/admin/subscriptions" className="subscription-reset">Effacer</Link>
        </form>
        {!visibleRows.length ? <div className="subscription-empty"><span aria-hidden="true">▤</span><h3>Aucun abonnement correspondant</h3><p>Modifiez les filtres ou créez un abonnement depuis une formule active.</p></div> : <div className="subscription-table-wrap"><table className="subscription-table"><thead><tr><th>Nageur</th><th>Groupe</th><th>Formule</th><th>Début / fin exclusive</th><th>État du terme</th><th>Statut · {selectedMonthLabel}</th></tr></thead><tbody>{visibleRows.map((row: Subscription) => {
          const swimmer = swimmerMap.get(row.swimmer_id), groupAssignment = swimmer && assignmentAtStart.get(swimmer.id), payment = paymentObservation(monthMap.get(row.id));
          return <tr key={row.id} className={row.id === selectedId ? "is-selected" : undefined}><td><Link href={queryFor({ subscription: row.id, page })} className="subscription-link">{swimmer?.display_name ?? "Nageur indisponible"}</Link></td><td>{groupAssignment ? groupMap.get(groupAssignment.group_id)?.name ?? "Groupe indisponible" : "—"}</td><td>{planMap.get(row.plan_id)?.label ?? "Formule indisponible"}<small>{money(Number(row.monthly_price_tnd))}/mois</small></td><td>{row.starts_on ?? "Date inconnue"}<small>{row.ends_before ? `jusqu’au ${row.ends_before} (exclus)` : "Sans date de fin"}</small></td><td><span className={`subscription-badge state-${subscriptionPeriodState(row, year, month)}`}>{lifecycleLabels[subscriptionPeriodState(row, year, month)]}</span></td><td><span className={`subscription-badge pay-${payment}`}>{paymentLabels[payment]}</span></td></tr>;
        })}</tbody></table></div>}
        {ordered.length > subscriptionPageSize && <nav className="subscription-pagination" aria-label="Pagination des abonnements"><span>Page {page + 1} / {Math.ceil(ordered.length / subscriptionPageSize)}</span><div>{page > 0 && <Link href={queryFor({ page: page - 1 })}>Précédent</Link>}{page + 1 < Math.ceil(ordered.length / subscriptionPageSize) && <Link href={queryFor({ page: page + 1 })}>Suivant</Link>}</div></nav>}
      </section>

      <aside className="subscription-panel subscription-plan-panel"><div className="subscription-panel-heading"><div><h2>Formules</h2><p>Prix mensuels en TND · gérer le catalogue</p></div></div>
        {plans.length ? <ul className="subscription-plan-list">{plans.map((plan: Plan) => <li key={plan.id}><span><strong>{plan.label}</strong><small>{plan.code} · {money(Number(plan.monthly_price_tnd))}/mois · {plan.active ? "Active" : "Inactive"}</small></span><Link className="subscription-link" href={editPlanHref(plan.id)}>Modifier</Link></li>)}</ul> : <p className="subscription-empty-inline">Aucune formule créée.</p>}
        <details className="subscription-details" open={!plans.length || !!planId}><summary>{selectedPlan && planId ? "Modifier la formule sélectionnée" : "Créer une formule"}</summary><form action={mutate.bind(null, "plan")} className="subscription-form">
          {selectedPlan && planId && <><Hidden name="id" value={selectedPlan.id}/><Hidden name="version" value={selectedPlan.row_version}/></>}
          <FilterFields query={query} subscription={selectedId}/>
          <Input label="Code de formule" name="code" value={selectedPlan?.code} required maxLength={32}/><Input label="Nom de formule" name="label" value={selectedPlan?.label} required maxLength={120}/>
          <Input label="Prix mensuel (TND)" name="price" value={selectedPlan?.monthly_price_tnd} required/>
          <Check label="Formule disponible pour les nouveaux abonnements" name="active" checked={selectedPlan?.active ?? true}/><Save>{selectedPlan && planId ? "Enregistrer la formule" : "Créer la formule"}</Save>
        </form></details>
      </aside>
    </div>

    <section className="subscription-panel subscription-create"><div className="subscription-panel-heading"><div><h2>Créer un abonnement</h2><p>Un terme confirmé est enregistré par l’opération Admin existante. Les chevauchements sont refusés par la règle métier en base.</p></div></div>
      {!swimmers.length ? <p className="subscription-empty-inline">Aucun nageur disponible pour créer un abonnement.</p> : <form action={mutate.bind(null, "subscription")} className="subscription-form"><FilterFields query={query}/>
        <div className="subscription-form-grid"><label>Nageur<select name="swimmer" required defaultValue=""><option value="">Choisir un nageur</option>{swimmers.filter((row: SwimmerRow) => !row.archived_at).map((row: SwimmerRow) => <option key={row.id} value={row.id}>{row.display_name}</option>)}</select></label>
          <label>Formule<select name="plan" required defaultValue=""><option value="">Choisir une formule active</option>{plans.filter((row: Plan) => row.active).map((row: Plan) => <option key={row.id} value={row.id}>{row.label} · {money(Number(row.monthly_price_tnd))}</option>)}</select></label>
          <Input label="Début" name="start" type="date" required/><Input label="Fin exclusive (facultative)" name="end" type="date"/></div><Save>Créer l’abonnement</Save>
      </form>}
    </section>

    {selected && <section className="subscription-profile" aria-labelledby="subscription-profile-title">
      <header className="subscription-panel subscription-profile-head"><div><p className="subscription-eyebrow">FICHE ABONNEMENT</p><h2 id="subscription-profile-title">{selectedSwimmer?.display_name ?? "Nageur indisponible"}</h2><p>{selectedPlan?.label ?? "Formule indisponible"} · {money(Number(selected.monthly_price_tnd))}/mois · terme {selected.id.slice(0, 8)}</p></div><Link href={selectedSwimmer ? `/admin/swimmers?swimmer=${selected.swimmer_id}` : "/admin/swimmers"} className="subscription-link">Voir la fiche nageur ↗</Link></header>
      <div className="subscription-profile-grid">
        <article className="subscription-panel"><h3>Détails et dates</h3><p>Formule : {selectedPlan?.label ?? "Indisponible"}</p><p>Prix mensuel enregistré sur le terme : {money(Number(selected.monthly_price_tnd))}.</p><p>Début : {selected.starts_on ?? "Non renseigné"} · Fin exclusive : {selected.ends_before ?? "Aucune"}.</p><p>État pour {selectedMonthLabel} : {lifecycleLabels[subscriptionPeriodState(selected, year, month)]}.</p><p>Groupe observé au premier jour du mois : {selectedSwimmer && assignmentAtStart.get(selectedSwimmer.id) ? groupMap.get(assignmentAtStart.get(selectedSwimmer.id)!.group_id)?.name ?? "Indisponible" : "Aucune affectation"}.</p>
          {selectedPlan && <SubscriptionForm record={selected} swimmerId={selected.swimmer_id} plan={selectedPlan} query={query}/>}
          {selectedPlan?.active ? <details className="subscription-details"><summary>Créer un nouveau terme / renouveler</summary><p className="subscription-hint">Crée un autre abonnement avec le même nageur et la même formule. Les dates qui chevauchent un terme confirmé sont rejetées par le service existant.</p><SubscriptionForm swimmerId={selected.swimmer_id} plan={selectedPlan} query={query}/></details> : selectedPlan && <p className="subscription-hint">Cette formule est inactive. Choisissez une formule active pour créer un nouveau terme.</p>}
          <div className="subscription-publish"><span>Visible dans le Parent Portal : {selected.parent_visible ? "Oui" : "Non"}</span><Publish kind="subscription" id={selected.id} version={selected.row_version} visible={selected.parent_visible} swimmer={selected.swimmer_id} year={year} month={month} filters={{q:filters.search,payment:filters.payment,status:filters.lifecycle,planFilter:filters.plan,page,subscription:selected.id}}/></div>
        </article>
        <article className="subscription-panel"><h3>Observation mensuelle · {selectedMonthLabel}</h3><p className="subscription-status-line"><span className={`subscription-badge pay-${paymentObservation(selectedObservation)}`}>{paymentLabels[paymentObservation(selectedObservation)]}</span></p><p>{sourceMarker(selectedObservation)}{selectedObservation?.correction_reason ? ` · correction : ${selectedObservation.correction_reason}` : ""}</p>
          {selectedObservation && <div className="subscription-publish"><span>Visible pour ce parent : {selectedObservation.parent_visible ? "Oui" : "Non"}</span><Publish kind="month" id={selectedObservation.id} version={selectedObservation.row_version} visible={selectedObservation.parent_visible} swimmer={selected.swimmer_id} year={year} month={month} filters={{q:filters.search,payment:filters.payment,status:filters.lifecycle,planFilter:filters.plan,page,subscription:selected.id}}/></div>}
          {selected.lifecycle === "confirmed" && selected.starts_on && selectedMonthLabel && subscriptionPeriodState(selected, year, month) === "active" ? <PaymentForm subscription={selected} observation={selectedObservation} year={year} month={month} query={query}/> : <p className="subscription-hint">Un statut peut être saisi uniquement pour un terme confirmé couvrant cette période.</p>}
        </article>
        <article className="subscription-panel"><h3>Historique des observations</h3>{selectedMonths.length ? <div className="subscription-history-table-wrap"><table className="subscription-table"><thead><tr><th>Période</th><th>Statut</th><th>Source</th><th>Correction</th></tr></thead><tbody>{(selectedMonths as Month[]).map((row) => <tr key={row.id}><td>{months[row.billing_month - 1]} {row.billing_year}</td><td>{paymentLabels[row.normalized_status ?? "blank"]}</td><td>{sourceMarker(row)}</td><td>{row.correction_reason ?? "—"}</td></tr>)}</tbody></table></div> : <p className="subscription-empty-inline">Aucune observation mensuelle enregistrée. Un mois absent ne devient pas impayé.</p>}</article>
        <article className="subscription-panel"><h3>Historique d’audit</h3><p className="subscription-hint">Événements issus de la vue d’audit Admin en base, filtrée par cette fiche et ses observations mensuelles.</p><AuditTimeline rows={selectedAudit}/></article>
      </div>
    </section>}
  </div>;
}
