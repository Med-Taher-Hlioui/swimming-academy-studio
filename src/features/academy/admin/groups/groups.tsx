import Link from "next/link";
import type { CoachAssignment, CoachRow, GroupRow, ScheduleRule, SessionRow, SwimmerAssignment, SwimmerRow } from "../../backend/contracts";
import { PageHeading } from "../../../../components/ui";
import { academyDay, allRecords, assignedOn } from "../management-rules";
import { AssignCoach, EndAssignment } from "../management";
import { mutate } from "../actions";
import { Check, Hidden, Save } from "../ui";
import { queryId, type Query, type Repo } from "../view-helpers";
import { coachNames, correctedGroupPage, groupAssignmentStatus, groupCoachAssignments, groupFilters, groupPageSize, groupSwimmerRoster } from "./model";

const levelNames:Record<string,string>={beginner:"Débutant",developing:"En progression",advanced:"Avancé"};
const statuses=[...[ ["current","Actifs"], ["archived","Archivés"], ["all","Tous les groupes"] ] as const];
const levels=[...[ ["","Tous les niveaux"], ["beginner","Débutant"], ["developing","En progression"], ["advanced","Avancé"] ] as const];
const weekDays=[[1,"Lundi"],[2,"Mardi"],[3,"Mercredi"],[4,"Jeudi"],[5,"Vendredi"],[6,"Samedi"],[7,"Dimanche"]] as const;
type Filters={search:string;level:string;status:string;page:number};
const groupHref=(id:string,filters:Filters)=>"/admin/groups?"+new URLSearchParams({group:id,q:filters.search,status:filters.status,level:filters.level,page:String(filters.page)});

function FilterForm({filters}:{filters:Filters}) {
  return <form action="/admin/groups" className="group-filters"><label>Rechercher un groupe<input name="q" defaultValue={filters.search} maxLength={80} placeholder="Nom du groupe"/></label>
    <label>Niveau<select name="level" defaultValue={filters.level}>{levels.map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>
    <label>État<select name="status" defaultValue={filters.status}>{statuses.map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>
    <button className="group-primary" type="submit">Filtrer</button>{(filters.search||filters.level||filters.status!=="current")&&<Link className="group-reset" href="/admin/groups">Effacer</Link>}
  </form>;
}
function GroupForm({group,filters,archiveBlockers}:{group?:GroupRow;filters:Filters;archiveBlockers:string[]}) {
  return <section className="group-panel" id={group?"group-edit":"group-create"}><div className="group-heading"><p className="group-eyebrow">{group?"DOSSIER GROUPE":"NOUVEAU DOSSIER"}</p><h2>{group?"Modifier le groupe":"Créer un groupe"}</h2></div>
    <form action={mutate.bind(null,"group")} className="group-form">
      <Hidden name="id" value={group?.id}/><Hidden name="version" value={group?.row_version}/><Hidden name="q" value={filters.search}/><Hidden name="status" value={filters.status}/><Hidden name="filterLevel" value={filters.level}/><Hidden name="page" value={filters.page}/>
      <label>Nom du groupe<input name="name" defaultValue={group?.name} required maxLength={60}/></label>
      <label>Niveau<select name="level" defaultValue={group?.level??"beginner"} required>{levels.slice(1).map(([value,label])=><option value={value} key={value}>{label}</option>)}</select></label>
      <label>Capacité maximale<input name="capacity" type="number" min={1} max={50} defaultValue={group?.capacity??12} required/><small>Entre 1 et 50 nageurs. Les chevauchements sont validés par la base.</small></label>
      <label>Indication horaire (facultative)<input name="schedule" defaultValue={group?.schedule_label??""} maxLength={100} placeholder="Ex. À définir"/><small>Information descriptive. Les horaires récurrents se gèrent séparément.</small></label>
      {group&&<div className="group-archive">{group.archived_at?<Check label="Garder ce groupe archivé (décochez pour restaurer)" name="archive" checked/>:
        archiveBlockers.length?<div role="status"><p>Archivage indisponible :</p><ul>{archiveBlockers.map(reason=><li key={reason}>{reason}</li>)}</ul></div>:<><Check label="Archiver ce groupe (réversible)" name="archive"/><Check label="Je confirme l’archivage" name="confirmArchive" value="yes"/> </>}</div>}
      <Save pendingText="Enregistrement…">{group?"Enregistrer le groupe":"Créer le groupe"}</Save>
    </form>
  </section>;
}
function RuleForm({group,filters}:{group:GroupRow;filters:Filters}) {
  return <form action={mutate.bind(null,"scheduleRule")} className="group-form group-rule-form"><Hidden name="group" value={group.id}/><Hidden name="q" value={filters.search}/><Hidden name="status" value={filters.status}/><Hidden name="filterLevel" value={filters.level}/><Hidden name="page" value={filters.page}/>
    <label>Jour<select name="weekday" defaultValue="1">{weekDays.map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>
    <label>Début<input type="time" name="startTime" required/></label><label>Fin<input type="time" name="endTime" required/></label>
    <label>Valable à partir du<input type="date" name="from" required/></label><label>Fin avant le (facultatif)<input type="date" name="until"/></label>
    <p className="group-hint">Le fuseau de l’académie est utilisé. Cette règle ne crée pas automatiquement de séance.</p><Save pendingText="Ajout…">Ajouter la règle d’horaire</Save>
  </form>;
}
function GroupDirectory({rows,total,page,filters,swimmerAssignments,coachAssignments,coaches}:{rows:GroupRow[];total:number;page:number;filters:Filters;swimmerAssignments:SwimmerAssignment[];coachAssignments:CoachAssignment[];coaches:CoachRow[]}) {
  const pageCount=Math.max(1,Math.ceil(total/groupPageSize));
  return <section className="group-panel" aria-labelledby="group-list-heading"><div className="group-directory-head"><div><p className="group-eyebrow">DONNÉES DE L’ACADÉMIE</p><h2 id="group-list-heading">Groupes d’entraînement</h2><p>{total} résultat{total===1?"":"s"} · page {page+1} sur {pageCount}</p></div><span className="group-total">{total}</span></div>
    <FilterForm filters={filters}/>
    {rows.length?<div className="group-table-wrap"><table className="group-table"><thead><tr><th scope="col">Groupe</th><th scope="col">Niveau</th><th scope="col">Entraîneurs</th><th scope="col">Nageurs</th><th scope="col">Capacité</th><th scope="col">État</th></tr></thead><tbody>{rows.map(group=>{
      const current=groupSwimmerRoster(group.id,swimmerAssignments,academyDay());const assignedCoaches=groupCoachAssignments(group.id,coachAssignments,academyDay());
      return <tr key={group.id}><td><Link className="group-name-link" href={groupHref(group.id,filters)}>{group.name}<small>Ouvrir le dossier ↗</small></Link></td><td>{levelNames[group.level]??group.level}</td><td>{coachNames(assignedCoaches,coaches).length?coachNames(assignedCoaches,coaches).join(", "):"Non affecté"}</td><td>{current.length}</td><td>{current.length} / {group.capacity}</td><td><span className={`group-status ${group.archived_at?"is-neutral":"is-current"}`}>{group.archived_at?"Archivé":"Actif"}</span></td></tr>;
    })}</tbody></table></div>:<div className="group-empty"><span aria-hidden="true">◎</span><h3>{total?"Aucun groupe sur cette page":"Aucun groupe correspondant"}</h3><p>{filters.search||filters.level||filters.status!=="current"?"Modifiez les filtres ou affichez tous les groupes.":"Créez un groupe pour commencer à organiser les affectations."}</p></div>}
    {rows.length>0&&<nav className="group-pagination" aria-label="Pagination des groupes"><span>{page*groupPageSize+1}–{page*groupPageSize+rows.length} sur {total}</span><div>{page>0&&<Link href={"/admin/groups?"+new URLSearchParams({q:filters.search,level:filters.level,status:filters.status,page:String(page-1)})}>← Précédent</Link>}{page+1<pageCount&&<Link href={"/admin/groups?"+new URLSearchParams({q:filters.search,level:filters.level,status:filters.status,page:String(page+1)})}>Suivant →</Link>}</div></nav>}
  </section>;
}
function GroupProfile({group,filters,groups,swimmers,coaches,swimmerAssignments,coachAssignments,rules,sessions,archiveBlockers}:{group:GroupRow;filters:Filters;groups:GroupRow[];swimmers:SwimmerRow[];coaches:CoachRow[];swimmerAssignments:SwimmerAssignment[];coachAssignments:CoachAssignment[];rules:ScheduleRule[];sessions:SessionRow[];archiveBlockers:string[]}) {
  const day=academyDay(),currentSwimmers=groupSwimmerRoster(group.id,swimmerAssignments,day),history=swimmerAssignments.filter(row=>row.group_id===group.id).toSorted((a,b)=>b.valid_from.localeCompare(a.valid_from)),coachHistory=coachAssignments.filter(row=>row.group_id===group.id).toSorted((a,b)=>b.valid_from.localeCompare(a.valid_from)),currentCoaches=groupCoachAssignments(group.id,coachAssignments,day);
  const assignedIds=new Set(currentSwimmers.map(row=>row.swimmer_id));
  const assignedForForms={search:filters.search,status:filters.status,level:filters.level,page:filters.page};
  return <article className="group-profile"><header className="group-profile-head"><div><p className="group-eyebrow">FICHE GROUPE · {group.archived_at?"ARCHIVÉE":"ACTIVE"}</p><h2 id="group-profile-title">{group.name}</h2><p>{levelNames[group.level]??group.level} · {currentSwimmers.length}/{group.capacity} places occupées aujourd’hui · {day}</p></div><Link className="group-reset" href="/admin/groups">← Retour à l’annuaire</Link></header>
    <div className="group-profile-grid"><GroupForm key={group.id+group.row_version} group={group} filters={filters} archiveBlockers={archiveBlockers}/>
      <section className="group-panel"><div className="group-heading"><p className="group-eyebrow">AFFECTATIONS DATÉES</p><h3>Entraîneurs actuels</h3></div>{currentCoaches.length?<ul className="group-list">{currentCoaches.map(row=><li key={row.id}><div><Link href={`/admin/coaches?coach=${row.coach_id}`} className="group-name-link">{coaches.find(coach=>coach.id===row.coach_id)?.display_name??"Entraîneur"}</Link><p>{row.is_primary?"Principal":"En soutien"} · depuis le {row.valid_from}</p></div><EndAssignment row={row} kind="coach" group={group.id} french filters={assignedForForms}/></li>)}</ul>:<p className="group-empty-inline">Aucun entraîneur affecté aujourd’hui.</p>}
        {!group.archived_at&&<details className="group-details"><summary>Affecter un entraîneur</summary><AssignCoach coaches={coaches} groups={groups} group={group.id} back="groups" french filters={assignedForForms}/></details>}
      </section>
      <section className="group-panel"><div className="group-heading"><p className="group-eyebrow">ROSTER · {day}</p><h3>Nageurs du groupe</h3><p>{currentSwimmers.length} sur {group.capacity} places utilisées</p></div>{currentSwimmers.length?<ul className="group-roster">{currentSwimmers.map(row=><li key={row.id}><Link href={`/admin/swimmers?swimmer=${row.swimmer_id}`} className="group-name-link">{swimmers.find(swimmer=>swimmer.id===row.swimmer_id)?.display_name??"Fiche nageur"}</Link><EndAssignment row={row} kind="swimmer" group={group.id} french filters={assignedForForms}/></li>)}</ul>:<p className="group-empty-inline">Aucun nageur affecté à cette date.</p>}
        {!group.archived_at&&<details className="group-details"><summary>Affecter ou transférer un nageur</summary><form action={mutate.bind(null,"transfer")} className="group-form"><Hidden name="group" value={group.id}/><Hidden name="q" value={filters.search}/><Hidden name="status" value={filters.status}/><Hidden name="filterLevel" value={filters.level}/><Hidden name="page" value={filters.page}/><label>Nageur<select name="swimmer" required defaultValue=""><option value="">Choisir un nageur</option>{swimmers.filter(swimmer=>!swimmer.archived_at&&!assignedIds.has(swimmer.id)&&swimmer.level===group.level).map(swimmer=><option key={swimmer.id} value={swimmer.id}>{swimmer.display_name}</option>)}</select></label><label>Début de l’affectation<input type="date" name="from" required/></label><label>Fin avant le (facultatif)<input type="date" name="until"/></label><p className="group-hint">Les affectations se chevauchant, la capacité et le niveau sont validés par la base.</p><Save pendingText="Affectation…">Affecter au groupe</Save></form></details>}
      </section>
      <section className="group-panel"><div className="group-heading"><p className="group-eyebrow">HISTORIQUE</p><h3>Historique des nageurs</h3></div>{history.length?<ul className="group-history">{history.map(row=><li key={row.id}><Link href={`/admin/swimmers?swimmer=${row.swimmer_id}`} className="group-name-link">{swimmers.find(swimmer=>swimmer.id===row.swimmer_id)?.display_name??"Fiche nageur"}</Link><p>{row.valid_from} → {row.valid_until??"Sans date de fin"} · {groupAssignmentStatus(row,day)==="current"?"Actuelle":groupAssignmentStatus(row,day)==="future"?"À venir":groupAssignmentStatus(row,day)==="cancelled"?"Annulée":"Terminée"}</p></li>)}</ul>:<p className="group-empty-inline">Aucune affectation historique.</p>}
        <h4 className="group-subheading">Historique des entraîneurs</h4>{coachHistory.length?<ul className="group-history">{coachHistory.map(row=><li key={row.id}><Link href={`/admin/coaches?coach=${row.coach_id}`} className="group-name-link">{coaches.find(coach=>coach.id===row.coach_id)?.display_name??"Entraîneur"}</Link><p>{row.valid_from} → {row.valid_until??"Sans date de fin"} · {row.is_primary?"Principal":"En soutien"} · {groupAssignmentStatus(row,day)==="current"?"Actuelle":groupAssignmentStatus(row,day)==="future"?"À venir":groupAssignmentStatus(row,day)==="cancelled"?"Annulée":"Terminée"}</p></li>)}</ul>:<p className="group-empty-inline">Aucune affectation historique.</p>}</section>
      <section className="group-panel"><div className="group-heading"><p className="group-eyebrow">RÉCURRENCES EXISTANTES</p><h3>Horaires hebdomadaires</h3><p>Fuseau horaire de l’académie · les règles n’ajoutent pas automatiquement de séances.</p></div>{rules.length?<ul className="group-history">{rules.map(rule=><RuleRow key={rule.id} rule={rule} group={group} day={day} filters={filters}/>)}</ul>:<p className="group-empty-inline">Aucune règle récurrente renseignée.</p>}{!group.archived_at&&<details className="group-details"><summary>Ajouter une règle hebdomadaire</summary><RuleForm group={group} filters={filters}/></details>}</section>
      <section className="group-panel"><div className="group-heading"><p className="group-eyebrow">SÉANCES DATÉES</p><h3>Séances enregistrées</h3></div>{sessions.length?<ul className="group-history">{sessions.toSorted((a,b)=>a.session_date.localeCompare(b.session_date)).slice(0,8).map(session=><li key={session.id}><div><Link className="group-name-link" href={`/admin/attendance?group=${group.id}&session=${session.id}`}>{session.session_date} · {session.status}</Link><p>{session.starts_at?new Intl.DateTimeFormat("fr-TN",{timeStyle:"short",timeZone:"Africa/Tunis"}).format(new Date(session.starts_at)):"Heure non renseignée"}</p></div><Link className="group-reset" href={`/admin/attendance?group=${group.id}&session=${session.id}`}>Présences ↗</Link></li>)}</ul>:<p className="group-empty-inline">Aucune séance datée enregistrée.</p>}</section>
      <p className="group-hint group-capacity-note">Les changements sont enregistrés par le service Admin autorisé. Les vues Groupes, Entraîneurs et Nageurs relisent les mêmes affectations de la base.</p>
    </div>
  </article>;
}
function RuleRow({rule,group,day,filters}:{rule:ScheduleRule;group:GroupRow;day:string;filters:Filters}) {
  const label=weekDays.find(([value])=>value===rule.weekday)?.[1]??`Jour ${rule.weekday}`;
  const active=!rule.cancelled_at&&rule.valid_from<=day&&(!rule.valid_until||day<rule.valid_until);
  return <li><div><strong>{label} · {rule.starts_local.slice(0,5)}–{rule.ends_local.slice(0,5)}</strong><p>{rule.valid_from} → {rule.valid_until??"Sans fin"} · {active?"Actif":rule.valid_from>day?"À venir":"Terminé"} · {rule.timezone}</p></div>{active&&<form action={mutate.bind(null,"endScheduleRule")} className="group-end-form"><Hidden name="id" value={rule.id}/><Hidden name="version" value={rule.row_version}/><Hidden name="kind" value="scheduleRule"/><Hidden name="group" value={group.id}/><Hidden name="q" value={filters.search}/><Hidden name="status" value={filters.status}/><Hidden name="filterLevel" value={filters.level}/><Hidden name="page" value={filters.page}/><label>Fin avant le<input type="date" name="until" min={rule.valid_from} required/></label><Save pendingText="Mise à jour…">Terminer</Save></form>}</li>;
}

export async function Groups({repo,query}:{repo:Repo;query:Query}) {
  const filters=groupFilters(query),selectedId=queryId(query,"group"),requestedPage=filters.page;
  const [initial,groups,swimmers,swimmerAssignments,coachAssignments,coaches]=await Promise.all([repo.searchGroups(filters.search,filters.level,filters.status,requestedPage*groupPageSize),allRecords(repo.listGroups),allRecords(repo.listSwimmers),allRecords(repo.listSwimmerAssignments),allRecords(repo.listCoachAssignments),allRecords(repo.listCoaches)]);
  const page=correctedGroupPage(requestedPage,initial.total),result=page===requestedPage?initial:await repo.searchGroups(filters.search,filters.level,filters.status,page*groupPageSize),group=groups.find(item=>item.id===selectedId);
  const day=academyDay();
  const [rules,sessions]=group?await Promise.all([allRecords(p=>repo.listScheduleRules(group.id,p)),allRecords(p=>repo.listSessions(group.id,p))]):[[],[]];
  const archiveBlockers:string[]=[];
  if(group) {
    const openSwimmers=swimmerAssignments.filter(row=>row.group_id===group.id&&!row.cancelled_at&&(!row.valid_until||row.valid_until>day)).length;
    const openCoaches=coachAssignments.filter(row=>row.group_id===group.id&&!row.cancelled_at&&(!row.valid_until||row.valid_until>day)).length;
    const openRules=rules.filter(row=>!row.cancelled_at&&(!row.valid_until||row.valid_until>day)).length;
    const upcomingSessions=sessions.filter(row=>row.session_date>=day&&row.status!=="cancelled").length;
    if(openSwimmers) archiveBlockers.push(`${openSwimmers} affectation(s) de nageurs`);
    if(openCoaches) archiveBlockers.push(`${openCoaches} affectation(s) d’entraîneur(s)`);
    if(openRules) archiveBlockers.push(`${openRules} règle(s) d’horaire`);
    if(upcomingSessions) archiveBlockers.push(`${upcomingSessions} séance(s) future(s) ou en cours`);
  }
  const filtersForForms={search:filters.search,status:filters.status,level:filters.level,page};
  return <div className="group-workspace"><PageHeading title="Groupes" description="Groupes, effectifs, entraîneurs et affectations datées de l’académie."/>
    <div className="group-summary" aria-label="Résumé des groupes"><div><span>Résultats filtrés</span><strong>{initial.total}</strong></div><div><span>Groupes actifs</span><strong>{groups.filter(item=>!item.archived_at).length}</strong></div><div><span>Affectations de nageurs aujourd’hui</span><strong>{swimmerAssignments.filter(row=>assignedOn(row,day)).length}</strong></div></div>
    <div className="group-workspace-grid"><div className="group-directory-column"><GroupDirectory rows={result.rows} total={result.total} page={page} filters={filters} swimmerAssignments={swimmerAssignments} coachAssignments={coachAssignments} coaches={coaches}/></div>
      <div className="group-detail-column">{group?<GroupProfile key={group.id} group={group} filters={filtersForForms} groups={groups} swimmers={swimmers} coaches={coaches} swimmerAssignments={swimmerAssignments} coachAssignments={coachAssignments} rules={rules} sessions={sessions} archiveBlockers={archiveBlockers}/>:selectedId?<section className="group-empty"><h2>Fiche inaccessible</h2><p>Ce groupe n’existe pas dans l’académie active ou n’est pas accessible.</p><Link href="/admin/groups?status=all" className="group-reset">Afficher tous les groupes</Link></section>:<GroupForm filters={filtersForForms} archiveBlockers={[]}/>}
      </div>
    </div>
  </div>;
}
