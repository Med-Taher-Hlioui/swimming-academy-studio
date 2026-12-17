import "server-only";
import { loadOverviewActivity } from "./overview/activity";
import type { createLocalAdminClient } from "../../../lib/supabase/local-admin";
import type { GroupRow, SessionCoachRow, SessionRosterRow, SwimmerRow } from "../backend/contracts";
import { controlled } from "../backend/access";
import { AcademyError, uuid } from "../backend/validation";
import { documentSummary, type DocumentRecord } from "../documents/rules";

type Client = Awaited<ReturnType<typeof createLocalAdminClient>>;
type Reply<T> = {data:T | null;error:unknown};
async function read<T>(request: PromiseLike<Reply<T>>): Promise<T> {
  return controlled(async () => {
    const {data,error}=await request;
    if (error) throw error;
    if (data === null) throw new AcademyError("unavailable");
    return data;
  });
}

// Read every page (PostgREST returns at most 1000 rows per request); never silently truncate.
async function allRows<T>(make: (from: number, to: number) => PromiseLike<Reply<T[]>>): Promise<T[]> {
  const result: T[] = [];
  for (let offset = 0; ; offset += 1000) {
    const page = await read(make(offset, offset + 999));
    result.push(...page);
    if (page.length < 1000) return result;
  }
}

export function adminReads(client: Client, academy: string) {
  return {
    async searchSwimmers(query: string, level: string, status: string, offset: number) {
      let request=client.from("swimmers").select("id,display_name,level,status,archived_at,row_version",{count:"exact"}).eq("academy_id",academy);
      if (query) request=request.ilike("display_name","%" + query.replace(/[\\%_]/g,"\\$&").replaceAll("*","\\*") + "%");
      if (level) request=request.eq("level",level);
      if(status === "archived") request=request.not("archived_at","is",null);
      else if(status === "all") { /* Intentionally include archived and current swimmers. */ }
      else request=request.is("archived_at",null);
      if (status === "active" || status === "trial") request=request.eq("status",status);
      return controlled(async () => {
        const {data,error,count}=await request.order("display_name").order("id").range(offset,offset+24);
        if(error) throw error;
        if(data===null||count===null) throw new AcademyError("unavailable");
        return {rows:data as SwimmerRow[],total:count};
      });
    },
    async searchCoaches(query: string, status: string, account: string, offset: number) {
      let request=client.from("coaches").select("id,display_name,membership_id,archived_at,row_version",{count:"exact"}).eq("academy_id",academy);
      const escaped=query.replace(/[\\%_]/g,"\\$&").replaceAll("*","\\*");
      if (escaped) request=request.ilike("display_name","%"+escaped+"%");
      if (status === "archived") request=request.not("archived_at","is",null);
      else if (status !== "all") request=request.is("archived_at",null);
      if (account === "unlinked") request=request.is("membership_id",null);
      else if (account === "linked") request=request.not("membership_id","is",null);
      return controlled(async () => {
        const {data,error,count}=await request.order("display_name").order("id").range(offset,offset+24);
        if (error) throw error;
        if (data===null||count===null) throw new AcademyError("unavailable");
        const ids=(data as {membership_id:string|null}[]).map(row=>row.membership_id).filter((id):id is string=>!!id);
        const memberships=ids.length
          ? await read<{id:string;status:"active"|"revoked"}[]>(client.from("academy_memberships").select("id,status")
              .eq("academy_id",academy).eq("role","coach").in("id",ids))
          : [];
        return {rows:data as import("../backend/contracts").CoachRow[],total:count,memberships};
      });
    },
    async searchGroups(query: string, level: string, status: string, offset: number) {
      let request=client.from("groups").select("id,name,level,capacity,schedule_label,archived_at,row_version",{count:"exact"}).eq("academy_id",academy);
      const escaped=query.replace(/[\\%_]/g,"\\$&").replaceAll("*","\\*");
      if(escaped) request=request.ilike("name","%"+escaped+"%");
      if(level) request=request.eq("level",level);
      if(status==="archived") request=request.not("archived_at","is",null);
      else if(status!=="all") request=request.is("archived_at",null);
      return controlled(async()=>{
        const {data,error,count}=await request.order("name").order("id").range(offset,offset+24);
        if(error) throw error;
        if(data===null||count===null) throw new AcademyError("unavailable");
        return {rows:data as GroupRow[],total:count};
      });
    },
    async summaries() {
      const day=new Intl.DateTimeFormat("en-CA",{timeZone:"Africa/Tunis",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
      const active = () => client.from("academy_admin_swimmer_subscriptions").select("id",{head:true,count:"exact"})
        .eq("academy_id",academy).eq("lifecycle","confirmed").or("starts_on.is.null,starts_on.lte."+day).or("ends_before.is.null,ends_before.gt."+day);
      const count = async (query: PromiseLike<{count:number|null;error:unknown}>) => controlled(async () => {
        const {count,error}=await query;
        if(error) throw error;
        if(count===null) throw new AcademyError("unavailable");
        return count;
      });
      const [total,plans,documents,groups]=await Promise.all([
        count(active()),
        read<{id:string;label:string}[]>(client.from("academy_admin_subscription_plans").select("id,label").eq("academy_id",academy).order("label").order("id").limit(5)),
        Promise.all([
          allRows<{id:string}>((from,to)=>client.from("swimmers").select("id").eq("academy_id",academy).is("archived_at",null).order("id").range(from,to)),
          allRows<DocumentRecord & {swimmer_id:string}>((from,to)=>client.from("academy_admin_registration_document_statuses")
            .select("swimmer_id,document_type,status,valid_until").eq("academy_id",academy).order("id").range(from,to)),
          allRows<{swimmer_id:string;birth_date:string|null}>((from,to)=>client.from("academy_admin_swimmer_private_details")
            .select("swimmer_id,birth_date").eq("academy_id",academy).order("swimmer_id").range(from,to)),
        ]).then(([swimmers,records,births])=>documentSummary(swimmers.map(row=>row.id),records,births,day)),
        read<{id:string;name:string;capacity:number;level:string}[]>(client.from("groups").select("id,name,capacity,level").eq("academy_id",academy).is("archived_at",null).order("name").order("id").limit(5)),
      ]);
      return {total, plans:await Promise.all(plans.map(async plan=>({...plan,count:await count(active().eq("plan_id",plan.id))}))),documents,groups};
    },
    overviewActivity: (start: string, end: string) => loadOverviewActivity(client,academy,start,end),
    async roster(session: string) {
      return read<SessionRosterRow[]>(
        client.from("session_roster").select("id,group_id,swimmer_id,group_swimmer_id,swimmer_name_snapshot,level_snapshot,roster_source,added_reason,attendance_version,withdrawn_at,withdrawal_reason,row_version,attendance(status,row_version)")
          .eq("academy_id",academy).eq("session_id",uuid(session)).order("swimmer_name_snapshot").order("id").limit(100));
    },
    async sessionCoaches(session: string) {
      return read<SessionCoachRow[]>(client.from("session_coaches")
        .select("id,coach_id,coach_name_snapshot,is_primary,assignment_source,substitution_reason,access_revoked_at,row_version")
        .eq("academy_id",academy).eq("session_id",uuid(session)).order("is_primary",{ascending:false}).order("coach_name_snapshot").limit(20));
    },
    async attendanceSessions(start: string, end: string) {
      return controlled(async () => {
        const result: import("./attendance/model").AttendanceSession[] = [];
        for (let offset = 0; ; offset += 100) {
          const { data, error } = await client.from("sessions").select(
            "id,group_id,schedule_rule_id,session_date,timezone,group_name_snapshot,level_snapshot,capacity_snapshot,status,starts_at,ends_at,row_version,session_coaches(id,coach_id,coach_name_snapshot,is_primary),session_roster(id,group_id,swimmer_id,group_swimmer_id,swimmer_name_snapshot,level_snapshot,roster_source,added_reason,attendance_version,withdrawn_at,withdrawal_reason,row_version,attendance(status,row_version))",
          ).eq("academy_id",academy).gte("session_date",start).lt("session_date",end)
            .order("session_date",{ascending:false}).order("id",{ascending:false}).range(offset,offset+99);
          if (error) throw error;
          if (data === null) throw new AcademyError("unavailable");
          const page = data.map(row => ({
            ...row,
            coaches: row.session_coaches ?? [],
            roster: row.session_roster ?? [],
          })) as unknown as import("./attendance/model").AttendanceSession[];
          result.push(...page);
          if (page.length < 100) return result;
        }
      });
    },
    async individualAttendanceHistory(swimmer: string, start: string, end: string) {
      const swimmerId = uuid(swimmer), result: (import("../backend/contracts").AttendanceRevision & { sessions: {session_date:string;status:string;group_name_snapshot:string} })[] = [];
      return controlled(async () => {
        for (let offset = 0; ; offset += 100) {
          const { data, error } = await client.from("attendance_history").select(
            "id,session_id,swimmer_id,actor_membership_id,revision,previous_status,new_status,reason,created_at,sessions!inner(session_date,status,group_name_snapshot)",
          ).eq("academy_id",academy).eq("swimmer_id",swimmerId).eq("sessions.academy_id",academy)
            .gte("sessions.session_date",start).lt("sessions.session_date",end)
            .order("created_at",{ascending:false}).order("id",{ascending:false}).range(offset,offset+99);
          if (error) throw error;
          if (data === null) throw new AcademyError("unavailable");
          const page = data as unknown as typeof result;
          result.push(...page);
          if (page.length < 100) return result;
        }
      });
    },
  };
}

