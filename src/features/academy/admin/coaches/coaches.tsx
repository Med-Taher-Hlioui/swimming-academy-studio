import Link from "next/link";
import { CoachInvitationForm } from "../coach-invitation-form";
import type { CoachAssignment, CoachMembership, CoachRow, GroupRow, SwimmerAssignment, SwimmerRow } from "../../backend/contracts";
import { allRecords, academyDay, assignedOn } from "../management-rules";
import { AssignCoach, EndAssignment } from "../management";
import { mutate } from "../actions";
import { Check, Hidden, Input, Save } from "../ui";
import { queryId, type Query, type Repo } from "../view-helpers";
import {
  coachAccountLabel, coachFilters, coachOperationalCounts, correctedCoachPage, coachPageSize,
  duplicateCoachName, groupRoster,
} from "./model";

const coachStatuses = [["current", "Actifs"], ["archived", "Archivés"], ["all", "Tous les dossiers"]] as const;
const accountFilters = [["all", "Tous les comptes"], ["linked", "Compte associé"], ["unlinked", "Sans compte associé"]] as const;
const levelLabel: Record<string, string> = { beginner: "Débutant", developing: "En progression", advanced: "Avancé" };
type DirectoryRow = CoachRow & { membershipStatus?: "active" | "revoked" };

function CoachForm({coach, hasOpenAssignments, filters}:{
  coach?: CoachRow;
  hasOpenAssignments: boolean;
  filters: { search:string; status:string; account:string; page:number };
}) {
  return <div className="coach-form-card">
    <div className="coach-panel-heading"><span className="coach-icon" aria-hidden="true">＋</span><div><p className="coach-eyebrow">{coach ? "FICHE ENREGISTRÉE" : "NOUVELLE FICHE"}</p><h2>{coach ? "Modifier un entraîneur" : "Ajouter un entraîneur"}</h2></div></div>
    <form action={mutate.bind(null,"coach")} className="coach-form">
      <Hidden name="id" value={coach?.id}/><Hidden name="version" value={coach?.row_version}/>
      <Hidden name="q" value={filters.search}/><Hidden name="status" value={filters.status}/><Hidden name="account" value={filters.account}/><Hidden name="page" value={filters.page}/>
      <Input label="Nom complet" name="name" value={coach?.display_name} required maxLength={160}/>
      {coach?.archived_at ? <div className="coach-reversible"><Check label="Conserver la fiche archivée (décochez pour restaurer)" name="archive" checked/><p>La restauration conserve les mêmes identifiants et l’historique existant.</p></div>
        : coach && hasOpenAssignments ? <p className="coach-info" role="status">Cette fiche possède une affectation actuelle ou future. Terminez l’affectation dans son historique avant l’archivage.</p>
        : coach ? <div className="coach-reversible"><Check label="Archiver cette fiche (réversible)" name="archive"/><Check label="Je confirme l’archivage" name="confirmArchive" value="yes"/><p>L’archivage ne supprime pas la fiche, les groupes ni l’historique.</p></div> : null}
      <Save pendingText="Enregistrement…">{coach ? "Enregistrer les modifications" : "Créer la fiche entraîneur"}</Save>
    </form>
    <div className="coach-model-note"><p>Cette fiche enregistre le nom uniquement. Le schéma actuel ne stocke pas de téléphone ni d’e-mail pour un entraîneur.</p>
      <p>Créer une fiche n’ajoute pas de compte ni d’identifiants de connexion.</p></div>
  </div>;
}

function CoachFilters({search,status,account}:{search:string;status:string;account:string}) {
  return <form action="/admin/coaches" className="coach-filters">
    <label>Rechercher par nom<input name="q" defaultValue={search} maxLength={80} placeholder="Nom de l’entraîneur"/></label>
    <label>État de la fiche<select name="status" defaultValue={status}>{coachStatuses.map(([value,label])=><option value={value} key={value}>{label}</option>)}</select></label>
    <label>Association de compte<select name="account" defaultValue={account}>{accountFilters.map(([value,label])=><option value={value} key={value}>{label}</option>)}</select></label>
    <button className="coach-primary" type="submit">Appliquer les filtres</button>
    {(search||status!=="current"||account!=="all")&&<Link className="coach-reset" href="/admin/coaches">Réinitialiser</Link>}
  </form>;
}

function CoachDirectory({rows,search,status,account,page,total,assignments,swimmerAssignments,coaches}:{
  rows:DirectoryRow[];search:string;status:string;account:string;page:number;total:number;
  assignments:CoachAssignment[];swimmerAssignments:SwimmerAssignment[];
  coaches:CoachRow[];
}) {
  const pages=Math.max(1,Math.ceil(total/coachPageSize));
  const href=(next:number)=>"/admin/coaches?"+new URLSearchParams({q:search,status,account,page:String(next)});
  return <section className="coach-directory-card" aria-labelledby="coach-list-title">
    <div className="coach-section-heading"><div><p className="coach-eyebrow">ANNUAIRE · DONNÉES AUTORISÉES</p><h2 id="coach-list-title">Entraîneurs</h2><p>{total.toLocaleString("fr-TN")} résultat{total>1?"s":""} · page {page+1} sur {pages}</p></div><span className="coach-list-count">{total}</span></div>
    <CoachFilters search={search} status={status} account={account}/>
    {rows.length ? <div className="coach-table-wrap"><table className="coach-table"><thead><tr><th scope="col">Entraîneur</th><th scope="col">Groupes actuels</th><th scope="col">Nageurs</th><th scope="col">État</th><th scope="col">Compte</th><th scope="col"><span className="sr-only">Action</span></th></tr></thead><tbody>
      {rows.map(row=>{const counts=coachOperationalCounts(row.id,assignments,swimmerAssignments,academyDay());const accountLabel=coachAccountLabel(row,row.membershipStatus?[{id:row.membership_id!,status:row.membershipStatus}]:[]);const duplicate=duplicateCoachName(row.display_name,coaches,row.id);return <tr key={row.id}>
        <td><Link className="coach-person-link" href={coachHref(row.id,search,status,account,page)}><span className="coach-avatar" aria-hidden="true">{row.display_name.trim().slice(0,1).toLocaleUpperCase("fr-TN")}</span><span>{row.display_name}<small>{duplicate?"Nom répété · vérification conseillée":"Fiche entraîneur"}</small></span></Link></td>
        <td>{counts.groups}</td><td>{counts.swimmers}</td><td><span className={`coach-pill ${row.archived_at?"is-neutral":"is-active"}`}>{row.archived_at?"Archivé":"Actif"}</span></td>
        <td><span className={`coach-pill ${row.membership_id?row.membershipStatus==="active"?"is-active":row.membershipStatus==="revoked"?"is-danger":"is-warning":"is-neutral"}`}>{accountLabel}</span></td>
        <td><Link className="coach-open-link" href={coachHref(row.id,search,status,account,page)} aria-label={`Ouvrir la fiche de ${row.display_name}`}>Ouvrir ↗</Link></td>
      </tr>;})}
    </tbody></table></div> : <div className="coach-empty"><span aria-hidden="true">◎</span><h3>{total?"Aucun entraîneur sur cette page":"Aucun entraîneur correspondant"}</h3><p>{search||status!=="current"||account!=="all"?"Modifiez les filtres ou réinitialisez la recherche.":"Créez une fiche entraîneur pour commencer."}</p></div>}
    {rows.length>0&&<nav className="coach-pagination" aria-label="Pagination des entraîneurs"><span>{page*coachPageSize+1}–{page*coachPageSize+rows.length} sur {total}</span><div>{page>0&&<Link href={href(page-1)} className="coach-page-button">← Précédent</Link>}{page+1<pages&&<Link href={href(page+1)} className="coach-page-button">Suivant →</Link>}</div></nav>}
  </section>;
}

function coachHref(id:string,search:string,status:string,account:string,page:number) {
  return "/admin/coaches?"+new URLSearchParams({coach:id,q:search,status,account,page:String(page)});
}

async function CoachProfile({coach,assignments,groups,swimmerAssignments,swimmers,memberships,filters}:{
  coach:CoachRow;assignments:CoachAssignment[];groups:GroupRow[];swimmerAssignments:SwimmerAssignment[];
  swimmers:SwimmerRow[];memberships:CoachMembership[];filters:{search:string;status:string;account:string;page:number};
}) {
  const day=academyDay(),history=assignments.filter(row=>row.coach_id===coach.id).toSorted((a,b)=>b.valid_from.localeCompare(a.valid_from));
  const current=history.filter(row=>assignedOn(row,day));
  const future=history.filter(row=>!row.cancelled_at&&row.valid_from>day);
  const groupIds=[...new Set(current.map(row=>row.group_id))];
  const groupRows=groupIds.map(id=>groups.find(group=>group.id===id)).filter((group):group is GroupRow=>!!group);
  const openHistory=history.some(row=>!row.cancelled_at&&(!row.valid_until||row.valid_until>day));
  const status=coach.archived_at?"ARCHIVÉE":"ACTIVE";
  const association=coachAccountLabel(coach,memberships);
  const overallRoster=new Set(swimmerAssignments.filter(row=>groupIds.includes(row.group_id)&&assignedOn(row,day)).map(row=>row.swimmer_id));
  return <article className="coach-profile" aria-labelledby="coach-profile-title">
    <header className="coach-profile-header"><div className="coach-profile-avatar" aria-hidden="true">{coach.display_name.trim().slice(0,1).toLocaleUpperCase("fr-TN")}</div><div className="coach-profile-heading"><p className="coach-eyebrow">FICHE ENTRAÎNEUR · {status}</p><h2 id="coach-profile-title">{coach.display_name}</h2><div className="coach-profile-pills"><span className={`coach-pill ${coach.archived_at?"is-neutral":"is-active"}`}>{coach.archived_at?"Archivé":"Actif"}</span><span className="coach-pill is-info">{association}</span></div></div><Link className="coach-reset" href="/admin/coaches">← Retour à l’annuaire</Link></header>
    <div className="coach-profile-content">
      <section className="coach-info-panel"><div className="coach-section-heading"><div><p className="coach-eyebrow">IDENTITÉ ET ACCÈS</p><h3>Informations du dossier</h3></div></div><dl className="coach-facts"><div><dt>Nom</dt><dd>{coach.display_name}</dd></div><div><dt>Téléphone et e-mail</dt><dd>Non disponibles dans le modèle coach actuel</dd></div><div><dt>Adhésion au compte</dt><dd>{association}</dd></div><div><dt>Connexion</dt><dd>Non testée par cette interface</dd></div></dl><p className="coach-model-note">L’adhésion active indique un compte associé dans l’académie, mais ne confirme pas l’état de connexion.</p>
        {!coach.membership_id&&!coach.archived_at&&<div className="mt-4"><p className="coach-eyebrow">ACCÈS À L’ESPACE ENTRAÎNEUR</p><CoachInvitationForm coach={coach.id}/></div>}</section>

      <section className="coach-info-panel"><div className="coach-section-heading"><div><p className="coach-eyebrow">AFFECTATIONS ACTUELLES</p><h3>Groupes et nageurs</h3><p>{groupRows.length} groupe{groupRows.length!==1?"s":""} · {overallRoster.size} nageur{overallRoster.size!==1?"s":""} uniques · {day}</p></div></div>
        {groupRows.length?<div className="coach-group-grid">{groupRows.map(group=>{
          const assignment=current.find(row=>row.group_id===group.id)!;
          const roster=groupRoster(group,swimmerAssignments,day);
          return <article key={group.id} className="coach-group-card"><header><div><Link href={`/admin/groups?group=${group.id}`} className="coach-group-link">{group.name} ↗</Link><p>{levelLabel[group.level]??group.level} · {group.schedule_label??"Horaire non renseigné"}</p></div><span className="coach-pill is-active">{assignment.is_primary?"Principal":"En soutien"}</span></header>
            <p className="coach-group-meta">Affectation depuis le {assignment.valid_from} · {roster.length}/{group.capacity} nageurs</p>
            {roster.length?<ul className="coach-roster">{roster.map(row=><li key={row.id}><Link href={`/admin/swimmers?swimmer=${row.swimmer_id}`} className="coach-roster-link">{swimmers.find(swimmer=>swimmer.id===row.swimmer_id)?.display_name??"Fiche nageur"}</Link></li>)}</ul>:<p className="coach-empty-inline">Aucun nageur actuellement affecté.</p>}
          </article>;
        })}</div>:<p className="coach-empty-inline">Aucune affectation de groupe active aujourd’hui.</p>}
        {future.length>0&&<p className="coach-info">{future.length} affectation{future.length>1?"s":""} future{future.length>1?"s":""} à consulter dans l’historique.</p>}
      </section>

      <section className="coach-info-panel"><div className="coach-section-heading"><div><p className="coach-eyebrow">HISTORIQUE DATÉ</p><h3>Historique des affectations</h3></div></div>
        {history.length?<ol className="coach-history">{history.map(row=>{const group=groups.find(item=>item.id===row.group_id);const state=row.cancelled_at?"Annulée":assignedOn(row,day)?"Actuelle":row.valid_from>day?"À venir":"Terminée";return <li key={row.id}>
          <div><Link className="coach-group-link" href={`/admin/groups?group=${row.group_id}`}>{group?.name??"Groupe indisponible"} ↗</Link><p>{row.valid_from} → {row.valid_until??"Sans date de fin"} · {row.is_primary?"Principal":"En soutien"} · {state}</p></div>
          {!row.cancelled_at&&(!row.valid_until||row.valid_until>day)&&<EndAssignment row={row} kind="coach" coach={coach.id} back="coaches" french filters={filters}/>}
        </li>;})}</ol>:<p className="coach-empty-inline">Aucune affectation n’a été enregistrée.</p>}
        <details className="coach-assignment-details"><summary>Affecter à un groupe</summary><AssignCoach coaches={[coach]} groups={groups} coach={coach.id} back="coaches" french filters={filters}/></details>
      </section>

      <CoachForm coach={coach} hasOpenAssignments={openHistory} filters={filters}/>
    </div>
  </article>;
}

export async function Coaches({repo,query}:{repo:Repo;query:Query}) {
  const filters=coachFilters(query),selectedId=queryId(query,"coach"),requestedPage=filters.page;
  const [initial,groups,assignments,swimmerAssignments,swimmers,coaches]=await Promise.all([
    repo.searchCoaches(filters.search,filters.status,filters.account,requestedPage*coachPageSize),
    allRecords(repo.listGroups),allRecords(repo.listCoachAssignments),allRecords(repo.listSwimmerAssignments),allRecords(repo.listSwimmers),allRecords(repo.listCoaches),
  ]);
  const page=correctedCoachPage(requestedPage,initial.total);
  const result=page===requestedPage?initial:await repo.searchCoaches(filters.search,filters.status,filters.account,page*coachPageSize);
  const rows:DirectoryRow[]=result.rows.map(row=>({...row,membershipStatus:result.memberships.find(member=>member.id===row.membership_id)?.status}));
  const selected=selectedId?await repo.coachById(selectedId):null;
  const selectedMembership=selected?.membership_id?await repo.coachMembership(selected.membership_id):null;
  const filtersForForms={search:filters.search,status:filters.status,account:filters.account,page};
  return <div className="coach-workspace">
    <header className="coach-page-heading"><div><p className="coach-eyebrow">ADMINISTRATION · GESTION DE L’ACADÉMIE</p><h1>Entraîneurs</h1><p>Fiches, groupes d’entraînement, effectifs et historique des affectations datées.</p></div><a className="coach-primary" href="#coach-create">＋ Ajouter un entraîneur</a></header>
    <div className="coach-summary-row" aria-label="Synthèse de l’annuaire"><div><span>Fiches correspondantes</span><strong>{initial.total}</strong></div><div><span>Affectations actuelles</span><strong>{assignments.filter(row=>assignedOn(row,academyDay())).length}</strong></div><div><span>Groupes encadrés aujourd’hui</span><strong>{new Set(assignments.filter(row=>assignedOn(row,academyDay())).map(row=>row.group_id)).size}</strong></div></div>
    <div className="coach-workspace-grid"><div className="coach-list-column"><CoachDirectory rows={rows} search={filters.search} status={filters.status} account={filters.account} page={page} total={result.total} assignments={assignments} swimmerAssignments={swimmerAssignments} coaches={coaches}/></div>
      <div className="coach-detail-column" id={selected?"coach-profile":"coach-create"}>{selected?<CoachProfile key={selected.id} coach={selected} assignments={assignments} groups={groups} swimmerAssignments={swimmerAssignments} swimmers={swimmers} memberships={selectedMembership?[selectedMembership]:[]} filters={filtersForForms}/>:selectedId?<section className="coach-empty"><h2>Fiche inaccessible</h2><p>Cette fiche n’existe pas dans l’académie active ou n’est pas accessible.</p><Link href="/admin/coaches?status=all" className="coach-page-button">Afficher tous les dossiers</Link></section>:<CoachForm hasOpenAssignments={false} filters={filtersForForms}/>}</div>
    </div>
  </div>;
}
