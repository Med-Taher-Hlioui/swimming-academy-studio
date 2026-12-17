import "server-only";
import { connection } from "next/server";
import { notFound, redirect } from "next/navigation";
import { createLocalParentClient } from "../../../lib/supabase/local-admin";
import { workspaceParentConfig } from "../../../lib/supabase/local-admin-config";
import { createAcademyPort } from "../backend/server";
import { academyAccess, controlled } from "../backend/access";
import { parentRepository } from "../backend/repositories";
import { AcademyError } from "../backend/validation";
import { isUuid } from "./rules";
import type { BestTime } from "../performance/rules";
import type { DocumentRecord } from "../documents/rules";
import type { Mark } from "../radar/rules";
import { buildFeed, type FeedChild, type FeedNote } from "./notifications";
import type { CatalogueSkill, PublishedTime } from "./progress";

interface Academy { id:string; name:string }
interface Session { id:string; session_date:string; starts_at:string|null; ends_at:string|null; group_name_snapshot:string; status:string }
export interface ParentSessionRecord {
  id:string; swimmer_id:string; attendance_version:number; withdrawn_at:string|null;
  sessions:{id:string;group_id:string;session_date:string;starts_at:string|null;ends_at:string|null;timezone:string;group_name_snapshot:string;level_snapshot:string;status:string;
    session_coaches:{id:string;coach_id:string;coach_name_snapshot:string;is_primary:boolean}[];
    attendance:{status:"present"|"absent"|"excused";row_version:number}[]|{status:"present"|"absent"|"excused";row_version:number}|null};
}
export interface ParentGroup { id:string; name:string; level:string; schedule_label:string|null }
export interface ParentScheduleRule { id:string; group_id:string; weekday:number; starts_local:string; ends_local:string; timezone:string; valid_from:string; valid_until:string|null }
export interface Activity {
  today:string;
  timezone:string;
  groups:{name:string;schedule_label:string|null}[];
  sessions:Session[];
  attendance:{id:string;session_date:string;group_name_snapshot:string;status:string}[];
  notes:{id:string;body:string;published_at:string}[];
}

export async function parentSession() {
  await connection();
  if (!workspaceParentConfig()) redirect("/parent/login?notice=unavailable");
  const client=await createLocalParentClient();
  const port=createAcademyPort(client);
  const actor=await controlled(port.identity);
  if (!actor?.verified) redirect("/parent/login?notice=session");
  return {client,port,actor};
}
export async function parentWorkspace(tenant:string, swimmer:string) {
  const {client,port,actor}=await parentSession();
  const rows=await controlled(()=>port.rows<{academy_id:string;academies:Academy}>("academy_memberships","academy_id,academies!academy_memberships_academy_id_fkey!inner(id,name)",
    {profile_id:actor.id,role:"parent",status:"active","academies.status":"active"},["academy_id"],0,100));
  if (!rows.length) redirect("/parent/login?notice=role");
  if (tenant && !isUuid(tenant)) notFound();
  const academy=tenant ? rows.find(r=>r.academy_id===tenant.toLowerCase())?.academies : rows[0].academies;
  if (!academy) notFound();
  try { await academyAccess(port,academy.id,"parent"); }
  catch (e) {
    if (e instanceof AcademyError && e.code==="unauthenticated") redirect("/parent/login?notice=session");
    if (e instanceof AcademyError && e.code==="forbidden") notFound();
    throw e;
  }
  const repo=parentRepository(port,academy.id);
  const children=await repo.listVerifiedChildren({limit:100});
  if (swimmer && !isUuid(swimmer)) notFound();
  const child=swimmer ? children.find(c=>c.id===swimmer.toLowerCase()) : children[0];
  if (swimmer && !child) notFound();
  const selection=child ? await Promise.all([
    controlled(()=>port.rpc<Activity|null>("academy_parent_activity",{p_academy:academy.id,p_swimmer:child.id})),
    repo.publishedChildDetails(child.id),
  ]) : null;
  if (child && !selection?.[0]) notFound();
  let groups:ParentGroup[]=[], scheduleRules:ParentScheduleRule[]=[], sessionRoster:ParentSessionRecord[]=[];
  if(child&&selection?.[0]) {
    const today=selection[0].today;
    groups=await controlled(async()=>{
      const result:ParentGroup[]=[];
      for(let offset=0;;offset+=100){
        const {data,error}=await client.from("group_swimmers").select("group_id,groups!inner(id,name,level,schedule_label,archived_at)")
          .eq("academy_id",academy.id).eq("swimmer_id",child.id).is("cancelled_at",null).lte("valid_from",today)
          .or(`valid_until.is.null,valid_until.gt.${today}`).range(offset,offset+99);
        if(error)throw error;if(data===null)throw new AcademyError("unavailable");
        result.push(...data.flatMap(row=>row.groups).filter(group=>!!group&&group.archived_at===null)
          .map(group=>({id:group.id,name:group.name,level:group.level,schedule_label:group.schedule_label})));
        if(data.length<100)return result;
      }
    });
    const groupIds=[...new Set(groups.map(group=>group.id))];
    if(groupIds.length)scheduleRules=await controlled(async()=>{
      const result:ParentScheduleRule[]=[];
      for(let offset=0;;offset+=100){
        const {data,error}=await client.from("schedule_rules").select("id,group_id,weekday,starts_local,ends_local,timezone,valid_from,valid_until")
          .eq("academy_id",academy.id).in("group_id",groupIds).is("cancelled_at",null).lte("valid_from",today)
          .or(`valid_until.is.null,valid_until.gt.${today}`).order("weekday").order("starts_local").range(offset,offset+99);
        if(error)throw error;if(data===null)throw new AcademyError("unavailable");
        result.push(...data as ParentScheduleRule[]);if(data.length<100)return result;
      }
    });
    sessionRoster=await controlled(async()=>{
      const result:ParentSessionRecord[]=[];
      for(let offset=0;;offset+=100){
        const {data,error}=await client.from("session_roster").select("id,swimmer_id,attendance_version,withdrawn_at,attendance(status,row_version),sessions!inner(id,group_id,session_date,starts_at,ends_at,timezone,group_name_snapshot,level_snapshot,status,session_coaches(id,coach_id,coach_name_snapshot,is_primary))")
          .eq("academy_id",academy.id).eq("swimmer_id",child.id).is("withdrawn_at",null).order("id").range(offset,offset+99);
        if(error)throw error;if(data===null)throw new AcademyError("unavailable");
        // attendance references session_roster (not sessions): embed it on the roster row and move it
        // under sessions to keep the ParentSessionRecord shape used by the dashboard.
        result.push(...(data as unknown as (Omit<ParentSessionRecord,"sessions">&{attendance:ParentSessionRecord["sessions"]["attendance"];sessions:Omit<ParentSessionRecord["sessions"],"attendance">})[])
          .map(({attendance,...row})=>({...row,sessions:{...row.sessions,attendance}})));if(data.length<100)return result;
      }
    });
  }
  const today=selection?.[0]?.today ?? new Intl.DateTimeFormat("en-CA",{timeZone:"Africa/Tunis",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
  const [progress,feed]=await Promise.all([
    child ? childProgress(client,repo,academy.id,child.id) : Promise.resolve(null),
    familyFeed(client,repo,academy.id,children,today),
  ]);
  return { academies:rows.map(r=>r.academies),academy,children,child,activity:selection?.[0],details:selection?.[1],groups,scheduleRules,sessionRoster,progress,feed };
}

type Client=Awaited<ReturnType<typeof createLocalParentClient>>;
type Repo=ReturnType<typeof parentRepository>;
/** Reads every page; row security limits each read to published data of the parent's own verified children. */
async function pages<T>(make:(from:number,to:number)=>PromiseLike<{data:unknown;error:unknown}>):Promise<T[]> {
  return controlled(async()=>{
    const result:T[]=[];
    for(let offset=0;;offset+=1000){
      const {data,error}=await make(offset,offset+999);
      if(error)throw error;
      if(!Array.isArray(data))throw new AcademyError("unavailable");
      result.push(...data as T[]);if(data.length<1000)return result;
    }
  });
}
const one=<T,>(value:T|T[]|null|undefined):T|null=>Array.isArray(value)?value[0]??null:value??null;

/** Progrès tab: published times, best times and achieved skills of the selected child. */
async function childProgress(client:Client,repo:Repo,academy:string,swimmer:string) {
  const [times,bestTimes,skills,catalogue]=await Promise.all([
    pages<PublishedTime>((from,to)=>client.from("swim_results").select("id,event_code,pool_length,time_hundredths,swum_on")
      .eq("academy_id",academy).eq("swimmer_id",swimmer).eq("visibility","parent_visible").is("deleted_at",null).order("swum_on").order("id").range(from,to)),
    repo.bestTimes(swimmer) as Promise<BestTime[]>,
    pages<{skill_code:string;achieved_on:string|null}>((from,to)=>client.from("swimmer_skills").select("skill_code,achieved_on")
      .eq("academy_id",academy).eq("swimmer_id",swimmer).eq("status","achieved").order("skill_code").range(from,to)),
    pages<CatalogueSkill>((from,to)=>client.from("skill_catalogue").select("code,level,label,sort_order").order("sort_order").range(from,to)),
  ]);
  return {times,bestTimes,skills,catalogue};
}

/** Notifications feed across all verified children: published notes, attendance marks, published documents. */
async function familyFeed(client:Client,repo:Repo,academy:string,children:{id:string;display_name:string}[],today:string) {
  if(!children.length)return buildFeed({notes:[],children:[],settings:{consecutiveAbsences:2,minimumRate:60},today,read:[]});
  const ids=children.map(child=>child.id);
  const [notes,roster,settings,read,...documents]=await Promise.all([
    pages<FeedNote>((from,to)=>client.from("swimmer_notes").select("id,swimmer_id,body,published_at").eq("academy_id",academy)
      .in("swimmer_id",ids).eq("visibility","parent_visible").is("deleted_at",null).order("published_at",{ascending:false}).order("id").range(from,to)),
    pages<{swimmer_id:string;attendance:{status:Mark}|{status:Mark}[]|null;sessions:{id:string;session_date:string;status:string;group_name_snapshot:string}|{id:string;session_date:string;status:string;group_name_snapshot:string}[]|null}>((from,to)=>
      client.from("session_roster").select("swimmer_id,attendance(status),sessions!inner(id,session_date,status,group_name_snapshot)")
        .eq("academy_id",academy).in("swimmer_id",ids).is("withdrawn_at",null).order("id").range(from,to)),
    repo.alertSettings(),
    repo.readKeys(),
    ...ids.map(id=>controlled(async()=>{
      const {data,error}=await client.rpc("academy_parent_document_statuses",{p_academy:academy,p_swimmer:id}).select("document_type,status,valid_until");
      if(error)throw error;return (data??[]) as DocumentRecord[];
    })),
  ]);
  const feedChildren:FeedChild[]=children.map((child,index)=>({id:child.id,name:child.display_name,documents:documents[index],
    attendance:roster.filter(row=>row.swimmer_id===child.id).flatMap(row=>{const session=one(row.sessions);return session?[{session_id:session.id,
      session_date:session.session_date,status:session.status,group_name:session.group_name_snapshot,mark:one(row.attendance)?.status??null}]:[];})}));
  return buildFeed({notes,children:feedChildren,settings,today,read});
}

