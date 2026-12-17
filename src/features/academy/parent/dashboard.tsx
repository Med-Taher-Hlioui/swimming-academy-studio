import Link from "next/link";
import { PageHeading } from "../../../components/ui";
import { parentWorkspace } from "./access";
import type { ParentSessionRecord } from "./access";
import type { PublishedMonth, PublishedSubscription } from "../backend/contracts";
import { attendanceStatus, attendanceSummary, isInPeriod, parentSection, paymentStatus, selectedPeriod, type ParentSection } from "./model";
import { isCurrentTerm } from "./rules";
import { ParentShell, Quiet, Section } from "./ui";
import { frenchDay, parentDocuments } from "../documents/rules";
import { contextLabels, eventLabel } from "../performance/rules";
import { markNotificationsRead } from "./actions";
import { feedKindLabels, type FeedItem } from "./notifications";
import { achievedByLevel, frenchTime, improvements, progressSummary } from "./progress";

const levelNames:Record<string,string>={beginner:"Débutant",developing:"En progression",advanced:"Avancé"};
const levelLabel=(value:string|null|undefined)=>value?levelNames[value]??value:"";

type Search=Record<string,string|string[]|undefined>;
type SessionView={row:ParentSessionRecord;session:ParentSessionRecord["sessions"]};
function day(value:string,zone="Africa/Tunis") { return new Intl.DateTimeFormat("fr-FR",{dateStyle:"medium",timeZone:zone}).format(new Date(value+"T12:00:00Z")); }
function time(value:string,zone="Africa/Tunis") { return new Intl.DateTimeFormat("fr-FR",{timeStyle:"short",timeZone:zone}).format(new Date(value)); }
function periodLabel(year:number,month:number) { return new Intl.DateTimeFormat("fr-FR",{month:"long",year:"numeric",timeZone:"UTC"}).format(new Date(Date.UTC(year,month-1,1))); }
function observationLabel(status:string|null|undefined,exists:boolean) { return paymentStatus(status,exists); }
function markFor(row:{sessions:{attendance:{status:"present"|"absent"|"excused"}|{status:"present"|"absent"|"excused"}[]|null}}) { const value=row.sessions.attendance; return Array.isArray(value)?value[0]?.status:value?.status; }
function monthControls(academy:string,swimmer:string,section:ParentSection,year:number,month:number,today:string) {
  return <form method="get" className="parent-period"><input type="hidden" name="academy" value={academy}/><input type="hidden" name="section" value={section}/>{swimmer&&<input type="hidden" name="swimmer" value={swimmer}/>}<label>Mois<select aria-label="Mois" name="month" defaultValue={month}>{Array.from({length:12},(_,i)=>i+1).map(m=><option value={m} key={m}>{new Intl.DateTimeFormat("fr-FR",{month:"long",timeZone:"UTC"}).format(new Date(Date.UTC(year,m-1,1)))}</option>)}</select></label><label>Année<select aria-label="Année" name="year" defaultValue={year}>{Array.from({length:7},(_,i)=>Number(today.slice(0,4))-5+i).map(y=><option key={y}>{y}</option>)}</select></label><button type="submit">Afficher</button></form>;
}
function childrenNav(children:{id:string;display_name:string;level:string}[],selected:string|undefined,academy:string) {
  return children.length?<nav aria-label="Choisir un enfant" className="parent-child-switch">{children.map(item=><Link key={item.id} prefetch={false} aria-current={item.id===selected?"page":undefined} className={item.id===selected?"parent-child-chip selected":"parent-child-chip"} href={`/parent/children/${item.id}?academy=${academy}`}><span className="parent-avatar" aria-hidden="true">{item.display_name.trim().charAt(0).toUpperCase()}</span>{item.display_name}</Link>)}</nav>:<Quiet>Aucun enfant n’est actuellement lié à ce compte par une relation vérifiée. Si l’académie vous a envoyé une invitation, vous pouvez l’accepter depuis le menu.</Quiet>;
}
function periodPicker(search:Search,today:string) { return selectedPeriod(typeof search.year==="string"?search.year:undefined,typeof search.month==="string"?search.month:undefined,today); }

export async function ParentDashboard({academyId,swimmer,searchParams={}}:{academyId:string;swimmer:string;searchParams?:Search}) {
  const data=await parentWorkspace(academyId,swimmer);
  const {academy,academies,children,child,activity,details,groups,scheduleRules,sessionRoster,progress,feed}=data;
  const section=parentSection(searchParams.section);
  const today=activity?.today??new Date().toISOString().slice(0,10);
  const documents=details?parentDocuments(details.documents,today):[];
  const {year,month}=periodPicker(searchParams,today);
  const monthly=details?.monthlyStatuses.toSorted((a,b)=>b.billing_year-a.billing_year||b.billing_month-a.billing_month)??[];
  const datedSessions=sessionRoster.map(row=>({row,session:row.sessions})).filter(({session})=>session.status!=="cancelled").sort((a,b)=>a.session.session_date.localeCompare(b.session.session_date)||(a.session.starts_at??"").localeCompare(b.session.starts_at??""));
  const upcoming=datedSessions.filter(({session})=>session.session_date>=today&&["scheduled","open"].includes(session.status));
  const recent=datedSessions.filter(({session})=>session.session_date<=today).toReversed();
  const summary=attendanceSummary(sessionRoster,year,month);
  const selectedStatuses=monthly.filter(item=>item.billing_year===year&&item.billing_month===month);
  const currentTerms=details?.subscriptions.filter(item=>isCurrentTerm(item,today))??[];
  const shellProps={academyId:academy.id,swimmer:child?.id??"",section,unread:feed.unread};
  const childFeed=child?feed.items.filter(item=>item.swimmerId===child.id):[];
  const latestNote=childFeed.find(item=>item.kind==="note")??null;
  const summaryLine=progress?progressSummary(progress.times,progress.bestTimes,progress.skills.length,today):null;
  const link=(next:ParentSection)=>child?`/parent/children/${child.id}?academy=${academy.id}&section=${next}`:`/parent?academy=${academy.id}&section=${next}`;
  return <ParentShell {...shellProps}>
    <div className="parent-heading-row"><PageHeading title={section=== "home"?"Votre espace famille":`Mon espace · ${section==="children"?"Mes enfants":section==="schedule"?"Planning":section==="attendance"?"Présences":section==="progress"?"Progrès":section==="subscriptions"?"Abonnements":"Notifications"}`} description={`${academy.name} · Consultez les informations partagées avec votre famille.`}/><span className="parent-secure-pill">Données privées</span></div>
    {academies.length>1&&<nav aria-label="Choisir une académie" className="parent-academy-switch">{academies.map(item=><Link key={item.id} prefetch={false} aria-current={item.id===academy.id?"page":undefined} href={`/parent?academy=${item.id}&section=${section}`} className={item.id===academy.id?"parent-academy-chip selected":"parent-academy-chip"}>{item.name}</Link>)}</nav>}
    <Section title="Mes enfants">{childrenNav(children,child?.id,academy.id)}</Section>

    {!child||!activity||!details?<Section title="Aucun profil lié"><Quiet>Les profils apparaîtront ici après la vérification et l’association par l’académie. Aucune donnée de nageur non vérifiée n’est affichée.</Quiet></Section>:<>
      {section==="home"&&<>
        <div className="parent-first-grid">
          <Section title={`Présence · ${periodLabel(year,month)}`}><p className="parent-big-number">{summary.rate===null?"—":`${summary.rate} %`}<small>{summary.present} présent{summary.present>1?"s":""} sur {summary.present+summary.absent+summary.excused} séance{summary.present+summary.absent+summary.excused>1?"s":""} renseignée{summary.present+summary.absent+summary.excused>1?"s":""}</small></p><AttendanceList rows={recent.slice(0,3)} timezone={activity.timezone}/><p className="parent-card-link"><Link href={link("attendance")}>Toutes les présences →</Link></p></Section>
          <Section title="Dernière note du coach">{latestNote?<div className="parent-latest-note">{latestNote.unread&&<span className="parent-unread-dot">Nouveau</span>}<time>{day(latestNote.date,activity.timezone)}</time><p>{latestNote.body}</p></div>:<Quiet>Aucune note n’a encore été partagée par le coach.</Quiet>}<p className="parent-card-link"><Link href={link("notifications")}>Toutes les notifications{feed.unread?` (${feed.unread} non lue${feed.unread>1?"s":""})`:""} →</Link></p></Section>
          <Section title="Progrès">{summaryLine?.hasData?<div className="parent-progress-summary">{summaryLine.headline&&<p className="parent-progress-headline">{summaryLine.headline}</p>}<p>{summaryLine.achieved} compétence{summaryLine.achieved>1?"s":""} acquise{summaryLine.achieved>1?"s":""}{summaryLine.strongest?` · Nage forte : ${summaryLine.strongest}`:""}</p></div>:<Quiet>Les temps et compétences apparaîtront ici dès que l’entraîneur les aura partagés.</Quiet>}<p className="parent-card-link"><Link href={link("progress")}>Voir les progrès →</Link></p></Section>
        </div>
        <section className="parent-hero-card"><div><p className="parent-kicker">SUIVI FAMILLE</p><h2>Bonjour, voici les informations de {child.display_name}</h2><p>Les informations ci-dessous sont limitées aux éléments auxquels votre compte vérifié a accès.</p></div><div className="parent-hero-level"><span>Niveau</span><strong>{levelLabel(child.level)||"Non renseigné"}</strong></div></section>
        <div className="parent-metric-grid"><article><span>Groupe actuel</span><strong>{groups.length?groups.map(g=>g.name).join(", "):"Non renseigné"}</strong><small>{groups.length?groups.map(g=>levelLabel(g.level)).join(" · "):"Aucun groupe actif communiqué"}</small></article><article><span>Prochaine séance datée</span><strong>{upcoming.length?day(upcoming[0].session.session_date,activity.timezone):"Aucune séance"}</strong><small>{upcoming[0]?.session.group_name_snapshot??"Aucune séance à venir partagée"}</small></article><article><span>Présence · {periodLabel(year,month)}</span><strong>{summary.rate===null?"—":`${summary.rate} %`}</strong><small>Présents parmi les marques saisies</small></article><article><span>Abonnement actuel</span><strong>{currentTerms.length?"Publié":"Non publié"}</strong><small>{currentTerms.length?`${currentTerms.length} formule(s) visible(s)`:"Aucune formule active publiée"}</small></article></div>
        <div className="parent-card-grid"><Section title="Prochaines séances"><SessionList rows={upcoming.slice(0,4)} timezone={activity.timezone}/><p className="parent-card-link"><Link href={`/parent/children/${child.id}?academy=${academy.id}&section=schedule`}>Voir le planning →</Link></p></Section><Section title="Présences récentes"><AttendanceList rows={recent.slice(0,5)} timezone={activity.timezone}/><p className="parent-card-link"><Link href={`/parent/children/${child.id}?academy=${academy.id}&section=attendance`}>Consulter l’historique →</Link></p></Section><Section title="Informations publiées"><PublishedNotes notes={activity.notes.slice(0,3)} timezone={activity.timezone}/></Section><Section title={`État du mois · ${periodLabel(year,month)}`}><MonthlyObservations items={selectedStatuses} subscriptions={details.subscriptions}/><p className="parent-footnote">Ces informations ne représentent ni un encaissement, ni une dette, ni un solde.</p></Section><Section title="Documents d’inscription">{documents.length?<ul className="parent-list">{documents.map(document=><li key={document.code}><strong>{document.label}{document.validUntil?<small> · valable jusqu’au {frenchDay(document.validUntil)}</small>:null}</strong><StatusBadge label={document.statusLabel} value={document.status==="received"?"received":document.status==="expiring"?"pending":document.status==="unknown"?"unknown":"missing"}/></li>)}</ul>:<Quiet>Aucun statut de document n’a été communiqué par l’académie.</Quiet>}<p className="parent-footnote">Seuls les statuts publiés par l’académie apparaissent ici. Aucun fichier n’est téléversé dans l’espace famille.</p></Section></div>
      </>}
      {section==="children"&&<div className="parent-card-grid"><Section title={`Profil de ${child.display_name}`}><div className="parent-profile-head"><span className="parent-avatar large" aria-hidden="true">{child.display_name.trim().charAt(0).toUpperCase()}</span><div><strong>{child.display_name}</strong><p>{levelLabel(child.level)||"Niveau non renseigné"}</p></div></div><p className="parent-footnote">Cette page affiche uniquement les informations de profil autorisées et ne présente pas de date de naissance ni de coordonnées privées.</p></Section><Section title="Groupe actuel">{groups.length?<ul className="parent-list">{groups.map(group=><li key={group.id}><div><strong>{group.name}</strong><small>{levelLabel(group.level)}</small></div><span>{group.schedule_label||"Horaire non communiqué"}</span></li>)}</ul>:<Quiet>Aucun groupe actif n’est associé actuellement à ce profil.</Quiet>}</Section><Section title="Séances datées à venir"><SessionList rows={upcoming.slice(0,5)} timezone={activity.timezone}/></Section><Section title="Coach des séances publiées"><SessionCoaches rows={upcoming.slice(0,5)} timezone={activity.timezone}/></Section><Section title="Présence du mois">{monthControls(academy.id,child.id,section,year,month,today)}<Summary summary={summary}/></Section></div>}
      {section==="schedule"&&<div className="parent-card-grid"><Section title="Séances datées à venir"><SessionList rows={upcoming} timezone={activity.timezone}/><p className="parent-footnote">Une séance listée ici est une occurrence datée créée et partagée par l’académie.</p></Section><Section title="Horaires récurrents"><RuleList rules={scheduleRules} groups={groups}/><p className="parent-footnote">Un horaire récurrent décrit une règle de planning. Il ne confirme pas qu’une séance datée a été créée.</p></Section><Section title="Séances passées"><SessionList rows={recent.slice(0,20)} timezone={activity.timezone}/></Section></div>}
      {section==="attendance"&&<><Section title="Synthèse mensuelle">{monthControls(academy.id,child.id,section,year,month,today)}<Summary summary={summary}/><p className="parent-footnote">Le taux est calculé comme les présences ÷ les marques enregistrées (présent, absent ou excusé). Les séances sans marque sont comptées séparément et exclues du dénominateur.</p></Section><Section title="Historique des présences"><AttendanceList rows={datedSessions.filter(({session})=>isInPeriod(session.session_date,year,month)).toReversed()} timezone={activity.timezone} showTime/></Section></>}
      {section==="subscriptions"&&<><Section title="Abonnements publiés"><SubscriptionList subscriptions={details.subscriptions} today={today}/><p className="parent-footnote">Seules les informations publiées par l’académie sont affichées. Aucun montant encaissé, solde ou dette n’est calculé.</p></Section><Section title={`Observation mensuelle · ${periodLabel(year,month)}`}>{monthControls(academy.id,child.id,section,year,month,today)}<MonthlyObservations items={selectedStatuses} subscriptions={details.subscriptions}/><ul className="parent-status-legend"><li><StatusBadge label="Payé" value="paid"/></li><li><StatusBadge label="En attente" value="pending"/></li><li><StatusBadge label="Non payé" value="unpaid"/></li><li><StatusBadge label="Inconnu" value="unknown"/></li><li><StatusBadge label="Valeur source vide" value={null}/></li></ul></Section><Section title="Historique mensuel publié">{monthly.length?<ul className="parent-list">{monthly.map(item=><li key={`${item.subscription_id}-${item.billing_year}-${item.billing_month}`}><strong>{periodLabel(item.billing_year,item.billing_month)}</strong><StatusBadge label={observationLabel(item.normalized_status,true)} value={item.normalized_status}/></li>)}</ul>:<Quiet>Aucune observation mensuelle n’a été publiée pour ce profil.</Quiet>}</Section></>}
      {section==="progress"&&progress&&<ProgressSection progress={progress} today={today} timezone={activity.timezone}/>}
      {section==="notifications"&&<Section title={`Notifications${feed.unread?` · ${feed.unread} non lue${feed.unread>1?"s":""}`:""}`}><NotificationFeed items={feed.items} academy={academy.id} swimmer={child.id} timezone={activity.timezone}/><p className="parent-footnote">Ce fil réunit les notes publiées par les coachs, les rappels de présence et les rappels de documents publiés, pour tous vos enfants. Aucun message n’est envoyé par e-mail ou WhatsApp.</p></Section>}
    </>}
  </ParentShell>;
}

function SessionList({rows,timezone}:{rows:SessionView[];timezone:string}) {
  return rows.length?<ul className="parent-list">{rows.map(({session})=><li key={session.id}><div><strong>{day(session.session_date,timezone)}</strong><small>{session.group_name_snapshot}{session.session_coaches.length?` · ${session.session_coaches.map(c=>c.coach_name_snapshot).join(", ")}`:""}</small></div><span>{session.starts_at?`${time(session.starts_at,timezone)}${session.ends_at?`–${time(session.ends_at,timezone)}`:""}`:"Horaire non renseigné"}</span></li>)}</ul>:<Quiet>Aucune séance datée n’est disponible pour le moment.</Quiet>;
}
function SessionCoaches({rows,timezone}:{rows:SessionView[];timezone:string}) {
  const entries=rows.flatMap(({session})=>session.session_coaches.map(coach=>({id:`${session.id}-${coach.coach_name_snapshot}`,date:session.session_date,name:coach.coach_name_snapshot,primary:coach.is_primary})));
  return entries.length?<ul className="parent-list">{entries.map(item=><li key={item.id}><div><strong>{item.name}{item.primary?" · référent":""}</strong><small>Séance du {day(item.date,timezone)}</small></div></li>)}</ul>:<Quiet>Aucun nom de coach n’est disponible dans les séances publiées à venir.</Quiet>;
}
function RuleList({rules,groups}:{rules:{id:string;group_id:string;weekday:number;starts_local:string;ends_local:string;timezone:string}[];groups:{id:string;name:string}[]}) {
  const days=["","Lundi","Mardi","Mercredi","Jeudi","Vendredi","Samedi","Dimanche"];
  return rules.length?<ul className="parent-list">{rules.map(rule=><li key={rule.id}><div><strong>{days[rule.weekday]}</strong><small>{groups.find(group=>group.id===rule.group_id)?.name??"Groupe communiqué"}</small></div><span>{rule.starts_local.slice(0,5)}–{rule.ends_local.slice(0,5)} · {rule.timezone}</span></li>)}</ul>:<Quiet>Aucune règle de planning récurrente n’est partagée pour les groupes actuels.</Quiet>;
}
function AttendanceList({rows,timezone,showTime=false}:{rows:SessionView[];timezone:string;showTime?:boolean}) {
  return rows.length?<ul className="parent-list">{rows.map(({session,row})=><li key={session.id}><div><strong>{day(session.session_date,timezone)}{showTime&&session.starts_at?` · ${time(session.starts_at,timezone)}`:""}</strong><small>{session.group_name_snapshot}</small></div><StatusBadge label={attendanceStatus(markFor(row))} value={markFor(row)??null}/></li>)}</ul>:<Quiet>Aucune présence n’est disponible pour la période sélectionnée.</Quiet>;
}
function Summary({summary}:{summary:{sessions:number;present:number;absent:number;excused:number;unmarked:number;rate:number|null}}) {
  return <><div className="parent-summary-grid">{[["Séances prévues",summary.sessions],["Présent",summary.present],["Absent",summary.absent],["Excusé",summary.excused],["Non renseigné",summary.unmarked],["Taux saisi",summary.rate===null?"—":`${summary.rate} %`]].map(([label,value])=><div key={label}><span>{label}</span><strong>{value}</strong></div>)}</div>{summary.sessions===0&&<p className="parent-footnote">Aucune séance autorisée n’est enregistrée pour ce mois.</p>}</>;
}
function StatusBadge({label,value}:{label:string;value:string|null}) { const color=value==="paid"||value==="present"||value==="received"?"good":value==="unpaid"||value==="absent"||value==="missing"||value==="rejected"?"alert":value==="pending"||value==="excused"?"warn":"muted";return <span className={`parent-status parent-status-${color}`}>{label}</span>; }
function MonthlyObservations({items,subscriptions}:{items:PublishedMonth[];subscriptions:PublishedSubscription[]}) {
  return items.length?<ul className="parent-list">{items.map((item,index)=>{const subscription=subscriptions.find(candidate=>candidate.id===item.subscription_id);return <li key={`${item.subscription_id}-${index}`}><div><strong>{subscription?.starts_on?`Abonnement · ${day(subscription.starts_on)}`:"Abonnement publié"}</strong></div><StatusBadge label={observationLabel(item.normalized_status,true)} value={item.normalized_status}/></li>;})}</ul>:<Quiet>Aucune observation mensuelle publiée pour cette période. L’absence d’observation ne signifie pas qu’un paiement est dû.</Quiet>;
}
function SubscriptionList({subscriptions,today}:{subscriptions:PublishedSubscription[];today:string}) {
  return subscriptions.length?<><ul className="parent-list">{subscriptions.map(item=><li key={item.id}><div><strong>{isCurrentTerm(item,today)?"En cours":item.lifecycle==="ended"?"Terminée":"À confirmer"}</strong><small>{item.starts_on?`Début · ${day(item.starts_on)}`:"Date de début non renseignée"}{item.ends_before?` · Fin avant le ${day(item.ends_before)}`:""}</small></div><span>{Number(item.monthly_price_tnd).toLocaleString("fr-FR")} TND / mois</span></li>)}</ul><p className="parent-footnote">Le nom de la formule n’est pas inclus dans les informations actuellement publiées.</p></>:<Quiet>Aucun abonnement n’a été publié pour ce profil.</Quiet>;
}
function PublishedNotes({notes,timezone}:{notes:{id:string;body:string;published_at:string}[];timezone:string}) {
  return notes.length?<ul className="parent-notes">{notes.map(note=><li key={note.id}><time>{new Intl.DateTimeFormat("fr-FR",{dateStyle:"medium",timeZone:timezone}).format(new Date(note.published_at))}</time><p>{note.body}</p></li>)}</ul>:<Quiet>Aucune mise à jour publiée pour ce profil.</Quiet>;
}

function ProgressSection({progress,today,timezone}:{progress:NonNullable<Awaited<ReturnType<typeof parentWorkspace>>["progress"]>;today:string;timezone:string}) {
  const changes=improvements(progress.times,today), skills=achievedByLevel(progress.skills,progress.catalogue);
  return <div className="parent-card-grid">
    <Section title="Améliorations">{changes.length?<ul className="parent-improvements">{changes.map(item=><li key={item.key} className={item.kind==="improved"?"is-improved":""}>{item.sentence}</li>)}</ul>:<Quiet>Les progrès apparaîtront ici dès que l’entraîneur aura partagé des temps.</Quiet>}<p className="parent-footnote">Comparaison entre le premier temps partagé et le meilleur temps actuel sur chaque épreuve.</p></Section>
    <Section title="Meilleurs temps">{progress.bestTimes.length?<ul className="parent-list">{progress.bestTimes.map(best=><li key={best.event_code+best.pool_length}><div><strong>{eventLabel(best.event_code)} · bassin de {best.pool_length} m</strong><small>{contextLabels[best.context]} · {day(best.swum_on,timezone)}{best.points!==null?` · ${best.points} points`:""}</small></div><span className="parent-time">{frenchTime(best.time_hundredths)}</span></li>)}</ul>:<Quiet>Aucun temps n’a encore été partagé.</Quiet>}</Section>
    <Section title="Compétences acquises">{skills.length?skills.map(group=><div key={group.level} className="parent-skill-group"><h3>{group.title}</h3><ul className="parent-list">{group.items.map(item=><li key={item.label}><strong>✓ {item.label}</strong>{item.achievedOn&&<small>{day(item.achievedOn,timezone)}</small>}</li>)}</ul></div>):<Quiet>Aucune compétence acquise n’a encore été partagée.</Quiet>}</Section>
  </div>;
}
function NotificationFeed({items,academy,swimmer,timezone}:{items:FeedItem[];academy:string;swimmer:string;timezone:string}) {
  if(!items.length)return <div className="parent-empty"><span aria-hidden="true">✦</span><h3>Aucune notification</h3><p>Les notes des coachs, les rappels de présence et de documents apparaîtront ici.</p></div>;
  const unread=items.filter(item=>item.unread);
  const hidden=<><input type="hidden" name="academy" value={academy}/><input type="hidden" name="swimmer" value={swimmer}/></>;
  return <>{unread.length>0&&<form action={markNotificationsRead} className="parent-feed-all">{hidden}{unread.slice(0,200).map(item=><input key={item.key} type="hidden" name="key" value={item.key}/>)}<button type="submit">Tout marquer comme lu</button></form>}
    <ul className="parent-feed">{items.map(item=><li key={item.key} className={item.unread?"is-unread":""}>
      <div className="parent-feed-meta"><span className={`parent-feed-kind is-${item.kind}`}>{feedKindLabels[item.kind]}</span><span>{item.swimmerName} · {day(item.date,timezone)}</span>{item.unread&&<span className="parent-unread-dot">Non lu</span>}</div>
      <strong>{item.title}</strong><p>{item.body}</p>
      {item.unread&&<form action={markNotificationsRead}>{hidden}<input type="hidden" name="key" value={item.key}/><button type="submit" className="parent-feed-read">Marquer comme lu</button></form>}
    </li>)}</ul></>;
}
