import Link from "next/link";
import type { DocumentReceipt } from "../../backend/contracts";
import {
  adminStatusLabels, documentCatalogue, frenchDay, matchesDocumentFilter, needsAction, storedStatusLabels, swimmerChecklist,
  type DisplayStatus,
} from "../../documents/rules";
import { mutate } from "../actions";
import { allRecords, academyDay, assignedOn } from "../management-rules";
import { Hidden, Input, Save, Select } from "../ui";
import { queryId, type Query, type Repo } from "../view-helpers";
import { documentFilters, documentHref, normalizeName, pageWindow, type DocumentFilters } from "./model";

type ChecklistRow = ReturnType<typeof swimmerChecklist<DocumentReceipt>>[number];
interface BoardRow { id: string; name: string; groups: string[]; groupIds: string[]; checklist: ChecklistRow[] }

const tone = (status: DisplayStatus | null) =>
  status === "received" ? "is-active" : status === "expiring" ? "is-warning" : status === "unknown" ? "is-neutral" : status ? "is-danger" : "is-archived";
const initial = (name: string) => name.trim().slice(0, 1).toLocaleUpperCase("fr-TN");
const stateOptions = [["action", "À régulariser"], ["review", "À vérifier"], ["all", "Tous les nageurs"]] as const;
const statusOptions = (["received", "missing", "rejected", "unknown"] as const).map(key => [key, storedStatusLabels[key]] as const);

function StatusPill({ row }: { row: ChecklistRow }) {
  const date = row.expires && row.record?.status === "received" && row.record.valid_until ? ` · ${frenchDay(row.record.valid_until)}` : "";
  return <span className={`swimmer-pill ${tone(row.status)}`}>{row.status ? adminStatusLabels[row.status] + date : "Facultatif"}</span>;
}

function ReturnFields({ filters, swimmer }: { filters: DocumentFilters; swimmer: string }) {
  return <>
    <Hidden name="return" value="documents" /><Hidden name="swimmer" value={swimmer} />
    <Hidden name="q" value={filters.search || null} /><Hidden name="state" value={filters.state} />
    <Hidden name="docType" value={filters.type || null} /><Hidden name="group" value={filters.group || null} />
    <Hidden name="page" value={filters.page} />
  </>;
}

function FilterForm({ filters, groups }: { filters: DocumentFilters; groups: { id: string; name: string }[] }) {
  const changed = filters.search || filters.state !== "action" || filters.type || filters.group;
  return <form action="/admin/documents" className="swimmer-filters documents-filters">
    <Input label="Rechercher un nageur" name="q" value={filters.search} maxLength={80} />
    <Select label="État" name="state" value={filters.state} options={stateOptions} />
    <Select label="Document" name="type" value={filters.type} options={[["", "Tous les documents"], ...documentCatalogue.map(entry => [entry.code, entry.label] as const)]} />
    <Select label="Groupe" name="group" value={filters.group} options={[["", "Tous les groupes"], ...groups.map(group => [group.id, group.name] as const)]} />
    <button className="swimmer-filter-submit" type="submit">Appliquer les filtres</button>
    {changed && <Link className="swimmer-reset" href="/admin/documents">Réinitialiser</Link>}
  </form>;
}

function SwimmerCard({ row, filters }: { row: BoardRow; filters: DocumentFilters }) {
  const open = row.checklist.filter(item => needsAction(item.status)).length;
  const shown = filters.type ? row.checklist.filter(item => item.code === filters.type) : row.checklist.filter(item => item.status);
  return <li className="documents-card">
    <div className="documents-card-head">
      <Link href={documentHref(filters, { swimmer: row.id }) + "#document-editor"} prefetch={false} className="swimmer-person-link">
        <span className="swimmer-avatar" aria-hidden="true">{initial(row.name)}</span>
        <span>{row.name}<small>{row.groups.length ? row.groups.join(", ") : "Sans groupe actuel"}</small></span>
      </Link>
      <span className={`swimmer-pill ${open ? "is-danger" : "is-active"}`}>{open ? `${open} à régulariser` : "À jour"}</span>
    </div>
    <ul className="documents-chips">{shown.map(item => <li key={item.code}><span>{item.short}</span><StatusPill row={item} /></li>)}</ul>
  </li>;
}

function Editor({ row, filters }: { row: BoardRow; filters: DocumentFilters }) {
  return <section className="swimmer-profile documents-editor" aria-labelledby="document-editor-title">
    <header className="swimmer-profile-header">
      <div className="swimmer-profile-avatar" aria-hidden="true">{initial(row.name)}</div>
      <div className="swimmer-profile-title"><p className="swimmer-eyebrow">DOSSIER D’INSCRIPTION</p><h2 id="document-editor-title">{row.name}</h2>
        <div><span className="swimmer-pill is-level">{row.groups.length ? row.groups.join(", ") : "Sans groupe actuel"}</span></div></div>
      <Link href={documentHref(filters)} className="swimmer-back-link">← Retour à la liste</Link>
    </header>
    <p className="swimmer-muted">Statut de réception uniquement : aucun fichier n’est téléversé ici. Toute modification retire la publication jusqu’à ce que vous publiiez à nouveau.</p>
    <ul className="documents-editor-list">{row.checklist.map(item => <li key={item.code}>
      <div className="documents-editor-title"><strong>{item.label}</strong><StatusPill row={item} /></div>
      {item.code === "guardian_authorization" && <p className="swimmer-muted">Demandée pour les nageurs mineurs ou sans date de naissance enregistrée.</p>}
      {!item.required && item.code !== "guardian_authorization" && <p className="swimmer-muted">Document facultatif.</p>}
      <form action={mutate.bind(null, "document")} className="documents-inline-form">
        <ReturnFields filters={filters} swimmer={row.id} /><Hidden name="type" value={item.code} /><Hidden name="version" value={item.record?.row_version} />
        <Select label="Statut" name="status" value={item.record?.status ?? "missing"} options={statusOptions} />
        <Save pendingText="Enregistrement…">Enregistrer le statut</Save>
      </form>
      {item.expires && (item.record
        ? <form action={mutate.bind(null, "documentExpiry")} className="documents-inline-form">
          <ReturnFields filters={filters} swimmer={row.id} /><Hidden name="type" value={item.code} /><Hidden name="version" value={item.record.row_version} />
          <Input label="Valable jusqu’au" name="validUntil" type="date" value={item.record.valid_until} />
          <Save pendingText="Enregistrement…">Enregistrer la date</Save>
        </form>
        : <p className="swimmer-muted">Enregistrez d’abord un statut pour ajouter une date de validité.</p>)}
      {item.record && <form action={mutate.bind(null, "publish")} className="documents-inline-form documents-publish">
        <ReturnFields filters={filters} swimmer={row.id} /><Hidden name="kind" value="document" /><Hidden name="id" value={item.record.id} />
        <Hidden name="version" value={item.record.row_version} /><Hidden name="visible" value={item.record.parent_visible ? "no" : "yes"} />
        <span className={`swimmer-pill ${item.record.parent_visible ? "is-active" : "is-neutral"}`}>{item.record.parent_visible ? "Visible par le parent" : "Non publié"}</span>
        <Save pendingText="Mise à jour…">{item.record.parent_visible ? "Retirer de l’espace parent" : "Publier pour le parent"}</Save>
      </form>}
    </li>)}</ul>
  </section>;
}

export async function Documents({ repo, query }: { repo: Repo; query: Query }) {
  const filters = documentFilters(query), selected = queryId(query, "swimmer"), today = academyDay();
  const [swimmers, documents, details, groups, assignments] = await Promise.all([
    allRecords(repo.listSwimmers), allRecords(repo.listAllDocuments), allRecords(repo.listPrivateDetails),
    allRecords(repo.listGroups), allRecords(repo.listSwimmerAssignments),
  ]);
  const activeGroups = groups.filter(group => !group.archived_at).toSorted((a, b) => a.name.localeCompare(b.name, "fr"));
  const board: BoardRow[] = swimmers.filter(swimmer => !swimmer.archived_at)
    .toSorted((a, b) => a.display_name.localeCompare(b.display_name, "fr"))
    .map(swimmer => {
      const groupIds = assignments.filter(item => item.swimmer_id === swimmer.id && assignedOn(item, today)).map(item => item.group_id);
      const birth = details.find(item => item.swimmer_id === swimmer.id)?.birth_date ?? null;
      return {
        id: swimmer.id, name: swimmer.display_name, groupIds,
        groups: groups.filter(group => groupIds.includes(group.id)).map(group => group.name),
        checklist: swimmerChecklist(documents.filter(item => item.swimmer_id === swimmer.id), birth, today),
      };
    });
  const search = normalizeName(filters.search);
  const filtered = board.filter(row => (!search || normalizeName(row.name).includes(search))
    && (!filters.group || row.groupIds.includes(filters.group))
    && matchesDocumentFilter(row.checklist, filters.state, filters.type));
  const { rows, page, pageCount } = pageWindow(filtered, filters.page);
  const items = board.flatMap(row => row.checklist);
  const count = (status: DisplayStatus) => items.filter(item => item.status === status).length;
  const summary = [
    { label: "Nageurs à régulariser", value: board.filter(row => row.checklist.some(item => needsAction(item.status))).length, href: "/admin/documents" },
    { label: "Documents manquants", value: count("missing"), href: "/admin/documents" },
    { label: "Expirés ou refusés", value: count("expired") + count("rejected"), href: "/admin/documents" },
    { label: "Expirent sous 30 jours", value: count("expiring"), href: "/admin/documents" },
    { label: "À vérifier", value: count("unknown"), href: "/admin/documents?state=review" },
  ];
  const selectedRow = board.find(row => row.id === selected);
  const pageFilters = { ...filters, page };
  return <div className="swimmer-directory documents-page">
    <header className="swimmer-page-heading"><div><p className="swimmer-eyebrow">ADMINISTRATION · DOSSIERS D’INSCRIPTION</p><h1>Documents</h1>
      <p>Voyez en une liste quels nageurs n’ont pas encore fourni, ou doivent renouveler, leurs documents.</p></div></header>
    <section className="documents-summary" aria-label="Synthèse des documents">{summary.map(item =>
      <Link key={item.label} href={item.href} prefetch={false}><span>{item.label}</span><strong>{item.value}</strong></Link>)}</section>
    <div className="swimmer-workspace">
      <div className="swimmer-list-column"><section className="swimmer-list-panel">
        <div className="swimmer-section-heading"><div><p className="swimmer-eyebrow">SUIVI PAR NAGEUR</p><h2>Documents d’inscription</h2>
          <p>{filtered.length} nageur{filtered.length > 1 ? "s" : ""} · page {page + 1} sur {pageCount}</p></div></div>
        <FilterForm filters={filters} groups={activeGroups} />
        {rows.length ? <>
          <ul className="documents-list">{rows.map(row => <SwimmerCard key={row.id} row={row} filters={pageFilters} />)}</ul>
          <div className="swimmer-pagination"><p>{page * 25 + 1}–{page * 25 + rows.length} sur {filtered.length}</p><div>
            {page > 0 && <Link href={documentHref({ ...filters, page: page - 1 })} className="swimmer-page-button">← Précédent</Link>}
            {page + 1 < pageCount && <Link href={documentHref({ ...filters, page: page + 1 })} className="swimmer-page-button">Suivant →</Link>}
          </div></div>
        </> : <div className="swimmer-empty"><span aria-hidden="true">▧</span>
          <h3>{filters.state === "action" && !filters.search && !filters.type && !filters.group ? "Tous les dossiers sont à jour" : "Aucun nageur correspondant"}</h3>
          <p>{board.length ? "Modifiez les filtres ou affichez tous les nageurs." : "Ajoutez des nageurs pour suivre leurs documents."}</p></div>}
      </section></div>
      <div className="swimmer-detail-column" id="document-editor">
        {selectedRow ? <Editor key={selectedRow.id} row={selectedRow} filters={pageFilters} />
          : selected ? <section className="swimmer-empty"><h2>Dossier inaccessible</h2><p>Ce nageur n’existe pas dans l’académie active ou il est archivé.</p><Link href="/admin/documents" className="swimmer-page-button">Retour à la liste</Link></section>
          : <section className="swimmer-create-card"><div className="swimmer-create-icon" aria-hidden="true">▧</div><p className="swimmer-eyebrow">MODE D’EMPLOI</p><h2>Mettre à jour un dossier</h2>
            <p>Ouvrez un nageur pour enregistrer un statut, une date de validité ou publier l’information pour sa famille.</p>
            <div className="swimmer-security-note"><span aria-hidden="true">⌑</span>Les parents voient uniquement les statuts que vous publiez, pour leurs propres enfants.</div></section>}
      </div>
    </div>
  </div>;
}
