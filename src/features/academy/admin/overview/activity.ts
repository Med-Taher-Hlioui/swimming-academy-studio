import type { createLocalAdminClient } from "../../../../lib/supabase/local-admin";
import { controlled } from "../../backend/access";
import { AcademyError } from "../../backend/validation";

type Client = Awaited<ReturnType<typeof createLocalAdminClient>>;

export async function loadOverviewActivity(client: Client, academy: string, start: string, end: string) {
  const count = (request: PromiseLike<{count:number|null;error:unknown}>) => controlled(async () => {
    const {count,error}=await request;
    if(error) throw error;
    if(count===null) throw new AcademyError("unavailable");
    return count;
  });
  const roster = (marked = false) => client.from("session_roster")
    .select(marked ? "id,sessions!inner(),attendance!inner()" : "id,sessions!inner()", {head:true,count:"exact"})
    .eq("academy_id",academy).eq("sessions.academy_id",academy)
    .gte("sessions.session_date",start).lt("sessions.session_date",end)
    .neq("sessions.status","cancelled").is("withdrawn_at",null);
  const [sessions,total,present,absent,excused] = await Promise.all([
    count(client.from("sessions").select("id",{head:true,count:"exact"}).eq("academy_id",academy)
      .gte("session_date",start).lt("session_date",end).neq("status","cancelled")),
    count(roster()), ...["present","absent","excused"].map(status => count(roster(true).eq("attendance.academy_id",academy).eq("attendance.status",status))),
  ]);
  const unmarked=total-present-absent-excused;
  if(unmarked<0) throw new AcademyError("unavailable");
  return {sessions,roster:total,present,absent,excused,unmarked};
}
