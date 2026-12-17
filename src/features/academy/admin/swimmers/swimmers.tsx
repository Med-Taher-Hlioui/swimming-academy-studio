import Link from "next/link";
import type { Contact, Plan, Subscription, SwimmerRow } from "../../backend/contracts";
import { allRecords, academyDay, assignedOn } from "../management-rules";
import { mutate } from "../actions";
import { SwimmerHistory } from "../management";
import { buttons, queryId, type Query, type Repo } from "../view-helpers";
import { frenchMonths } from "../overview/model";
import { Check, Hidden, Input, levelOptions, Panel, Save, Select } from "../ui";
import { adminStatusLabels, frenchDay, swimmerChecklist } from "../../documents/rules";
import { correctedSwimmerPage, swimmerFilters, swimmerPageSize } from "./model";

const statuses=[["current","Actifs et en essai"],["active","Actifs"],["trial","En essai"],["archived","Archivés"],["all","Tous les dossiers"]] as const;
const frenchLevel:Record<string,string>={beginner:"Débutant",developing:"En progression",advanced:"Avancé"};

function SwimmerForm({record,hasCurrentAssignments=false}:{record?:SwimmerRow;hasCurrentAssignments?:boolean}) {
  return <form action={mutate.bind(null,"swimmer")} className="swimmer-form">
    <Hidden name="id" value={record?.id}/><Hidden name="version" value={record?.row_version}/>
    <Input label="Nom complet" name="name" value={record?.display_name} required maxLength={160}/>
    <div className="swimmer-form-grid"><Select label="Niveau de nage" name="level" value={record?.level??""} required options={[["","Choisir un niveau"],...levelOptions.map(([key])=>[key,frenchLevel[key]] as const)]}/>
    <Select label="Statut d’inscription" name="status" value={record?.status??"trial"} options={[["trial","En essai"],["active","Actif"]]}/></div>
    <p className="swimmer-hint">Le niveau doit être vérifié avant l’enregistrement. Aucune valeur n’est déduite.</p>
    {record&&!hasCurrentAssignments&&<div className="swimmer-archive"><Check label={record.archived_at?"Garder ce dossier archivé":"Archiver ce dossier"} name="archive" checked={!!record.archived_at}/><p>{record.archived_at?"Décochez cette option pour restaurer le dossier dans les listes actives.":"La fiche et son historique restent conservés."}</p></div>}
    {record&&hasCurrentAssignments&&<div className="swimmer-archive"><p role="status">Terminez d’abord les affectations de groupe en cours avant d’archiver ce dossier.</p><Link className="swimmer-secondary" href={`/admin/groups?swimmer=${record.id}`}>Gérer les affectations ↗</Link></div>}
    <Save pendingText="Enregistrement…">{record?"Enregistrer les modifications":"Créer la fiche nageur"}</Save>
  </form>;
}

function ContactForm({swimmer,contact}:{swimmer:string;contact?:Contact}) {
  return <form action={mutate.bind(null,"contact")} className="swimmer-form">
    <Hidden name="swimmer" value={swimmer}/><Hidden name="id" value={contact?.id}/><Hidden name="version" value={contact?.row_version}/>
    <Input label="Nom du responsable" name="name" value={contact?.display_name} required maxLength={160}/>
    <Input label="Téléphone" name="phone" type="tel" value={contact?.phone} maxLength={40}/>
    <Check label="Numéro tunisien (si indicatif absent)" name="country"/>
    <Input label="E-mail" name="email" type="email" value={contact?.email} maxLength={254}/>
    {contact&&<Check label="Archiver ce contact" name="archive" checked={!!contact.archived_at}/>}<Save pendingText="Enregistrement…">{contact?"Mettre à jour le contact":"Créer et associer le contact"}</Save>
  </form>;
}

function FilterForm({search,level,status}:{search:string;level:string;status:string}) {
  return <form action="/admin/swimmers" className="swimmer-filters">
    <Input label="Rechercher un nageur" name="q" value={search} maxLength={80}/>
    <Select label="Niveau" name="level" value={level} options={[["","Tous les niveaux"],...levelOptions.map(([key])=>[key,frenchLevel[key]] as const)]}/>
    <Select label="Dossiers" name="status" value={status} options={statuses}/>
    <button className="swimmer-filter-submit" type="submit">Appliquer les filtres</button>
    {(search||level||status!=="current")&&<Link className="swimmer-reset" href="/admin/swimmers">Réinitialiser</Link>}
  </form>;
}

function SwimmerList({rows,search,level,status,page,total}:{rows:SwimmerRow[];search:string;level:string;status:string;page:number;total:number}) {
  const pageCount=Math.max(1,Math.ceil(total/swimmerPageSize));
  const href=(next:number)=>"/admin/swimmers?"+new URLSearchParams({q:search,level,status,page:String(next)});
  return <section className="swimmer-list-panel">
    <div className="swimmer-section-heading"><div><p className="swimmer-eyebrow">ANNUAIRE</p><h2>Fiches nageurs</h2><p>{total.toLocaleString("fr-TN")} résultat{total>1?"s":""} · page {page+1} sur {pageCount}</p></div></div>
    <FilterForm search={search} level={level} status={status}/>
    {rows.length?<>
      <div className="swimmer-table-wrap"><table className="swimmer-table"><thead><tr><th scope="col">Nageur</th><th scope="col">Niveau</th><th scope="col">Statut</th><th scope="col">Dossier</th><th scope="col"><span className="sr-only">Action</span></th></tr></thead><tbody>{rows.map(row=><tr key={row.id}>
        <td><Link href={`/admin/swimmers?${new URLSearchParams({q:search,level,status,page:String(page),swimmer:row.id})}`} prefetch={false} className="swimmer-person-link"><span className="swimmer-avatar" aria-hidden="true">{row.display_name.trim().slice(0,1).toLocaleUpperCase("fr-TN")}</span><span>{row.display_name}<small>Fiche nageur</small></span></Link></td>
        <td>{frenchLevel[row.level]??"À vérifier"}</td><td><span className={`swimmer-pill ${row.status==="active"?"is-active":"is-trial"}`}>{row.status==="active"?"Actif":"En essai"}</span></td>
        <td>{row.archived_at?<span className="swimmer-pill is-archived">Archivé</span>:<span className="swimmer-pill is-active">Courant</span>}</td>
        <td><Link aria-label={`Ouvrir la fiche de ${row.display_name}`} className="swimmer-open-link" href={`/admin/swimmers?${new URLSearchParams({q:search,level,status,page:String(page),swimmer:row.id})}`}>Ouvrir ↗</Link></td>
      </tr>)}</tbody></table></div>
      <div className="swimmer-pagination"><p>{page*swimmerPageSize+1}–{page*swimmerPageSize+rows.length} sur {total}</p><div>{page>0&&<Link href={href(page-1)} className="swimmer-page-button">← Précédent</Link>}{page+1<pageCount&&<Link href={href(page+1)} className="swimmer-page-button">Suivant →</Link>}</div></div>
    </>:<div className="swimmer-empty"><span aria-hidden="true">◎</span><h3>{total?"Aucun nageur sur cette page":"Aucun dossier correspondant"}</h3><p>{search||level||status!=="current"?"Modifiez les filtres ou réinitialisez la recherche.":"Créez une première fiche pour commencer l’annuaire."}</p></div>}
  </section>;
}

function ProfileHeader({swimmer}:{swimmer:SwimmerRow}) {
  return <header className="swimmer-profile-header"><div className="swimmer-profile-avatar" aria-hidden="true">{swimmer.display_name.trim().slice(0,1).toLocaleUpperCase("fr-TN")}</div><div className="swimmer-profile-title"><p className="swimmer-eyebrow">FICHE NAGEUR · {swimmer.archived_at?"ARCHIVÉE":"ACTIVE"}</p><h2>{swimmer.display_name}</h2><div><span className={`swimmer-pill ${swimmer.status==="active"?"is-active":"is-trial"}`}>{swimmer.status==="active"?"Actif":"En essai"}</span><span className="swimmer-pill is-level">{frenchLevel[swimmer.level]??"À vérifier"}</span></div></div><Link href="/admin/swimmers" className="swimmer-back-link">← Retour à l’annuaire</Link></header>;
}

async function SwimmerProfile({repo,id,contactId}:{repo:Repo;id:string;contactId:string}) {
  const details=await repo.swimmerDetails(id);
  if(!details)return <section className="swimmer-empty"><h2>Fiche indisponible</h2><p>Ce dossier n’existe pas dans l’académie active ou n’est pas accessible.</p><Link className="swimmer-page-button" href="/admin/swimmers">Retour à l’annuaire</Link></section>;
  const day=academyDay(),today=new Date().toISOString().slice(0,10),currentMonth=Number(new Intl.DateTimeFormat("en-CA",{timeZone:"Africa/Tunis",month:"2-digit"}).format(new Date())),year=Number(new Intl.DateTimeFormat("en-CA",{timeZone:"Africa/Tunis",year:"numeric"}).format(new Date()));
  const [contacts,links,documents,guardians,allocations,groups,coaches,coachAssignments,plans,subscriptions]=await Promise.all([
    allRecords(repo.listContacts),allRecords(p=>repo.listContactLinks(id,p)),allRecords(p=>repo.listDocuments(id,p)),allRecords(p=>repo.listVerifiedGuardians(id,p)),
    allRecords(repo.listSwimmerAssignments),allRecords(repo.listGroups),allRecords(repo.listCoaches),allRecords(repo.listCoachAssignments),
    allRecords(repo.listPlans),allRecords(p=>repo.listSubscriptions(id,p)),
  ]);
  const related=links.map(link=>({link,contact:contacts.find(item=>item.id===link.contact_id)})).filter(item=>item.contact);
  const selectedContact=contacts.find(item=>item.id===contactId);
  const swimmerAssignments=allocations.filter(item=>item.swimmer_id===id).toSorted((a,b)=>b.valid_from.localeCompare(a.valid_from));
  const currentAssignments=swimmerAssignments.filter(item=>assignedOn(item,day));
  const groupIds=new Set(currentAssignments.map(item=>item.group_id));
  const assignedCoachIds=new Set(coachAssignments.filter(item=>groupIds.has(item.group_id)&&assignedOn(item,day)).map(item=>item.coach_id));
  const assignedCoaches=coaches.filter(item=>assignedCoachIds.has(item.id)&&!item.archived_at);
  return <div className="swimmer-profile">
    <ProfileHeader swimmer={details.swimmer}/>
    <div className="swimmer-profile-grid">
      <div className="swimmer-main-column">
        <Panel title="Informations du nageur"><div className="swimmer-facts"><div><span>Niveau</span><strong>{frenchLevel[details.swimmer.level]??"À vérifier"}</strong></div><div><span>Inscription</span><strong>{details.swimmer.status==="active"?"Actif":"En essai"}</strong></div><div><span>Date de naissance</span><strong>{details.privateDetails?.birth_date??"Non renseignée"}</strong></div></div>
          <form action={mutate.bind(null,"birth")} className="swimmer-inline-form"><Hidden name="swimmer" value={id}/><Hidden name="version" value={details.privateDetails?.row_version}/><Input label="Modifier la date de naissance" name="birth" type="date" value={details.privateDetails?.birth_date}/><Save pendingText="Enregistrement…">Enregistrer</Save></form>
          <p className="swimmer-privacy-note">La date de naissance est accessible uniquement aux rôles autorisés par les règles existantes.</p>
        </Panel>
        <Panel title="Groupes et encadrement"><div className="swimmer-panel-actions"><Link className="swimmer-secondary" href={`/admin/groups?swimmer=${id}`}>Gérer l’affectation du groupe ↗</Link></div>
          {currentAssignments.length?<ul className="swimmer-related-list">{currentAssignments.map(item=>{const group=groups.find(entry=>entry.id===item.group_id);return <li key={item.id}><span><Link href={`/admin/groups?group=${item.group_id}`} className={buttons}>{group?.name??"Groupe"}</Link><small>{frenchLevel[group?.level??""]??"Niveau à vérifier"} · depuis le {item.valid_from}</small></span><span className="swimmer-pill is-active">Affectation actuelle</span></li>;})}</ul>:<p className="swimmer-empty-inline">Aucun groupe actuellement affecté.</p>}
          <p className="swimmer-muted">Entraîneurs des groupes actuels · l’affectation suit le groupe, aucun lien entraîneur-nageur direct n’est créé.</p>
          {assignedCoaches.length?<ul className="swimmer-coach-list">{assignedCoaches.map(coach=><li key={coach.id}><span className="swimmer-avatar" aria-hidden="true">{coach.display_name.slice(0,1).toLocaleUpperCase("fr-TN")}</span>{coach.display_name}</li>)}</ul>:<p className="swimmer-empty-inline">Aucun entraîneur affecté à ces groupes.</p>}
          {swimmerAssignments.length>currentAssignments.length&&<details className="swimmer-history-disclosure"><summary>Historique des affectations ({swimmerAssignments.length-currentAssignments.length})</summary><ul>{swimmerAssignments.filter(item=>!currentAssignments.some(current=>current.id===item.id)).map(item=><li key={item.id}>{groups.find(group=>group.id===item.group_id)?.name??"Groupe"} · {item.valid_from} → {item.valid_until??"Sans date de fin"}{item.cancelled_at?" · Annulée":""}</li>)}</ul></details>}
        </Panel>
        <Panel title="Responsables et contacts"><p className="swimmer-muted">Un contact enregistré ne donne pas accès à l’espace Parent. Celui-ci dépend d’une relation vérifiée et d’une invitation acceptée.</p>
          {related.length?<ul className="swimmer-related-list">{related.map(({link,contact})=><li key={link.contact_id}><span><Link className={buttons} href={`/admin/swimmers?${new URLSearchParams({swimmer:id,contact:link.contact_id})}`}>{contact?.display_name}</Link><small>{contact?.phone??"Téléphone absent"}{contact?.email?` · ${contact.email}`:""}</small></span><form action={mutate.bind(null,"link")}><Hidden name="swimmer" value={id}/><Hidden name="contact" value={link.contact_id}/><Hidden name="linked" value="no"/><button className="swimmer-danger-link">Dissocier</button></form></li>)}</ul>:<p className="swimmer-empty-inline">Aucun contact associé.</p>}
          <ContactForm key={selectedContact?.id??"new-contact"} swimmer={id} contact={selectedContact}/>
          {contacts.some(contact=>!contact.archived_at&&!related.some(item=>item.contact?.id===contact.id))&&<form action={mutate.bind(null,"link")} className="swimmer-form swimmer-existing-contact"><Hidden name="swimmer" value={id}/><Hidden name="linked" value="yes"/><Select label="Associer un contact existant" name="contact" required options={[["","Choisir un contact"],...contacts.filter(contact=>!contact.archived_at&&!related.some(item=>item.contact?.id===contact.id)).map(contact=>[contact.id,`${contact.display_name}${contact.phone?` · ${contact.phone}`:""}`] as const)]}/><Save pendingText="Association…">Associer le contact</Save></form>}
          <h3 className="swimmer-subheading">Relations Parent vérifiées</h3>
          {guardians.length?<ul className="swimmer-guardian-list">{guardians.map(guardian=><li key={guardian.id}><span>Parent · vérifié le {new Intl.DateTimeFormat("fr-TN",{dateStyle:"medium",timeZone:"Africa/Tunis"}).format(new Date(guardian.verified_at))} · {guardian.revoked_at?"Révoqué":"Actif"}</span>{!guardian.revoked_at&&<form action={mutate.bind(null,"revokeGuardian")}><Hidden name="id" value={guardian.id}/><Hidden name="swimmer" value={id}/><Save pendingText="Révocation…">Révoquer l’accès Parent</Save></form>}</li>)}</ul>:<p className="swimmer-empty-inline">Aucune relation vérifiée. Une invitation peut être créée après vérification du lien familial.</p>}
          <Link href="/admin/invitations" className="swimmer-secondary">Gérer les invitations Parent ↗</Link>
        </Panel>
        <SwimmerHistory repo={repo} swimmer={id}/>
      </div>
      <aside className="swimmer-side-column">
        <Panel title="Abonnements"><Link href={`/admin/subscriptions?swimmer=${id}`} className="swimmer-secondary">Gérer les abonnements ↗</Link>
          {subscriptions.length?<ul className="swimmer-subscription-list">{subscriptions.map((item:Subscription)=>{const plan=plans.find((entry:Plan)=>entry.id===item.plan_id);const active=item.lifecycle==="confirmed"&&(!item.starts_on||item.starts_on<=today)&&(!item.ends_before||today<item.ends_before);return <li key={item.id}><div className="swimmer-subscription-title"><strong>{plan?.label??"Formule"}</strong><span className={`swimmer-pill ${active?"is-active":"is-neutral"}`}>{active?"En cours":item.lifecycle==="review"?"À vérifier":"Terminée"}</span></div><p>{item.monthly_price_tnd} TND / mois au moment de l’affectation</p><p>{item.starts_on??"Début inconnu"} → {item.ends_before??"Sans date de fin"}</p><p>Statut de {frenchMonths[currentMonth-1]} {year} · observation mensuelle, sans interprétation financière</p><CurrentMonth repo={repo} subscription={item}/></li>;})}</ul>:<p className="swimmer-empty-inline">Aucun abonnement attribué.</p>}
        </Panel>
        <Panel title="Documents d’inscription"><p className="swimmer-muted">Statut de réception uniquement. Aucun fichier n’est téléversé ici.</p>
          <ul className="documents-chips swimmer-document-summary">{swimmerChecklist(documents,details.privateDetails?.birth_date??null,day).filter(item=>item.status).map(item=><li key={item.code}><span>{item.short}</span><span className={`swimmer-pill ${item.status==="received"?"is-active":item.status==="expiring"?"is-warning":item.status==="unknown"?"is-neutral":"is-danger"}`}>{adminStatusLabels[item.status!]}{item.expires&&item.record?.status==="received"&&item.record.valid_until?` · ${frenchDay(item.record.valid_until)}`:""}</span></li>)}</ul>
          <Link href={`/admin/documents?state=all&swimmer=${id}#document-editor`} className="swimmer-secondary">Gérer les documents ↗</Link>
        </Panel>
        <Panel title="Statut du dossier"><p className="swimmer-muted">La fiche, les relations et l’historique sont conservés selon les règles de l’académie.</p><SwimmerForm record={details.swimmer} hasCurrentAssignments={currentAssignments.length>0}/></Panel>
      </aside>
    </div>
  </div>;
}

async function CurrentMonth({repo,subscription}:{repo:Repo;subscription:Subscription}) {
  const year=Number(new Intl.DateTimeFormat("en-CA",{timeZone:"Africa/Tunis",year:"numeric"}).format(new Date()));
  const month=Number(new Intl.DateTimeFormat("en-CA",{timeZone:"Africa/Tunis",month:"2-digit"}).format(new Date()));
  const observation=await repo.monthForPeriod(subscription.id,year,month);
  const label=observation?.normalized_status===null?"Vide (valeur enregistrée)":({paid:"Payé",pending:"En attente",unpaid:"Impayé",unknown:"Inconnu"} as Record<string,string>)[observation?.normalized_status??""]??"Aucune observation";
  return <span className={`swimmer-pill ${observation?.normalized_status==="paid"?"is-active":observation?.normalized_status==="unpaid"?"is-danger":observation?.normalized_status==="pending"?"is-warning":"is-neutral"}`}>{label}</span>;
}

export async function Swimmers({repo,query}:{repo:Repo;query:Query}) {
  const {search,level,status,page}=swimmerFilters(query);
  const selected=queryId(query,"swimmer"),contactId=queryId(query,"contact");
  const result=await repo.searchSwimmers(search,level,status,page*swimmerPageSize);
  const selectedRow=result.rows.find(row=>row.id===selected);
  const safePage=correctedSwimmerPage(page,result.total);
  const pageResult=safePage===page?result:await repo.searchSwimmers(search,level,status,safePage*swimmerPageSize);
  return <div className="swimmer-directory">
    <header className="swimmer-page-heading"><div><p className="swimmer-eyebrow">ADMINISTRATION · DONNÉES DE L’ACADÉMIE</p><h1>Nageurs</h1><p>Consultez les fiches, les groupes, les responsables et les informations partagées.</p></div><a href="#create-swimmer" className="swimmer-create-button"><span aria-hidden="true">＋</span> Ajouter un nageur</a></header>
    <div className="swimmer-workspace">
      <div className="swimmer-list-column"><SwimmerList rows={pageResult.rows} search={search} level={level} status={status} page={safePage} total={pageResult.total}/></div>
      <div className="swimmer-detail-column" id={selected?"swimmer-profile":"create-swimmer"}>{selected&&selectedRow?<SwimmerProfile key={selected} repo={repo} id={selected} contactId={contactId}/>:selected?<section className="swimmer-empty"><h2>Fiche inaccessible</h2><p>Cette fiche n’apparaît pas dans les résultats autorisés. Elle peut être archivée ou ne plus correspondre aux filtres.</p><Link href="/admin/swimmers?status=all" className="swimmer-page-button">Afficher tous les dossiers</Link></section>:<section className="swimmer-create-card"><div className="swimmer-create-icon" aria-hidden="true">＋</div><p className="swimmer-eyebrow">NOUVELLE FICHE</p><h2>Ajouter un nageur</h2><p>Les informations sont enregistrées dans l’académie active.</p><SwimmerForm/><div className="swimmer-security-note"><span aria-hidden="true">⌑</span>Accès administrateur et règles de l’académie appliqués à chaque modification.</div></section>}</div>
    </div>
  </div>;
}
