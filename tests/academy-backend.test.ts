import assert from "node:assert/strict";
import { test } from "node:test";
import { academyAccess, type AcademyPort, type Filters } from "../src/features/academy/backend/access";
import { adminRepository, parentRepository } from "../src/features/academy/backend/repositories";
import { AcademyError, birthDate, date, guardian, period, phone, price, swimmer, term } from "../src/features/academy/backend/validation";

const A = "aaaaaaaa-0000-4000-8000-000000000001", B = "bbbbbbbb-0000-4000-8000-000000000002";
const USER = "cccccccc-0000-4000-8000-000000000003", CHILD = "dddddddd-0000-4000-8000-000000000004";
const MEMBERSHIP = "eeeeeeee-0000-4000-8000-000000000005";

function fake({role="admin", verified=true, signedIn=true, active=true, error}: {
  role?: string; verified?: boolean; signedIn?: boolean; active?: boolean; error?: string;
} = {}) {
  const calls: {name:string; filters:Filters; columns?:string}[] = [];
  const port: AcademyPort = {
    identity: async () => signedIn ? {id:USER,verified} : null,
    async rows<T>(name: string, columns: string, filters: Filters) {
      calls.push({name,filters,columns});
      const values = name === "academy_memberships"
        ? filters.academy_id === A && filters.profile_id === USER && filters.role === role && filters.status === "active" ? [{id:MEMBERSHIP}] : []
        : name === "academies" && active && filters.id === A ? [{id:A}] : [];
      return values as T[];
    },
    async count(name,filters) { calls.push({name,filters}); return filters.normalized_status === null ? 1 : 0; },
    async rpc<T>(name: string, filters: Filters, columns?: string) {
      calls.push({name,filters,columns});
      if (error) throw {code:error,message:"private DB detail"};
      return (name.startsWith("academy_parent_") ? [] : CHILD) as T;
    },
  };
  return {port,calls};
}

test("validates swimmer name, paired update version, and optional unknown skill level", () => {
  assert.equal(swimmer({name:" Fictional ",status:"trial",level:null}).p_level,null);
  assert.throws(() => swimmer({name:"Example",status:"trial",id:CHILD}), {field:"version"});
  assert.throws(() => swimmer({name:"\nExample",status:"trial"}), {field:"name"});
});

test("normalizes phone numbers only with explicit country context and validates email", () => {
  assert.equal(phone("00 216 20 123 456"),"+21620123456");
  assert.equal(phone("20 123 456","TN"),"+21620123456");
  assert.throws(() => phone("20123456"), {field:"phone"});
  assert.throws(() => phone("20123456 / 20987654","TN"), {field:"phone"});
  assert.throws(() => guardian({name:"Example",email:"not-an-email"}), {field:"email"});
});

test("validates calendar dates, date ordering and billing periods", () => {
  assert.equal(date("2024-02-29"),"2024-02-29");
  assert.throws(() => date("2026-02-29"), {field:"date"});
  assert.throws(() => birthDate("2026-12-01","2026-11-12"), {field:"birthDate"});
  assert.throws(() => term("2026-06-01","2026-05-31"), {field:"endsBefore"});
  assert.throws(() => period(2026,13), {field:"billingMonth"});
  assert.deepEqual(term(null,null),{p_starts:null,p_ends:null});
});

test("prices are exact decimal strings and validated before transport", async () => {
  assert.equal(price("999999999.999"),"999999999.999");
  assert.throws(() => price("60.0001"), {field:"monthlyPriceTnd"});
  assert.throws(() => price(60), {field:"monthlyPriceTnd"});
  const {port,calls} = fake();
  await adminRepository(port,A).savePlan({code:"60",label:"Example",monthlyPriceTnd:"60",active:true});
  assert.equal(calls.at(-1)?.filters.p_price,"60.000");
});

test("unverified or anonymous actors cannot reach membership or database operations", async () => {
  for (const options of [{verified:false},{signedIn:false}]) {
    const {port,calls}=fake(options);
    await assert.rejects(academyAccess(port,A,"admin"), {code:"unauthenticated"});
    assert.deepEqual(calls,[]);
  }
});

test("academy ID alone confers no access; archived and incorrect roles fail closed", async () => {
  for (const [id,options] of [[B,{}],[A,{role:"parent"}],[A,{role:"coach"}],[A,{active:false}]] as const) {
    const {port,calls}=fake(options);
    await assert.rejects(adminRepository(port,id).listSwimmers(), {code:"forbidden"});
    assert.ok(calls.every(call=>["academy_memberships","academies"].includes(call.name)));
  }
});

test("authorized writes pin the academy and suppress raw SQL errors", async () => {
  const {port,calls}=fake({error:"23505"});
  const admin = adminRepository(port,A);
  await assert.rejects(admin.saveSwimmer({name:"Example",level:"beginner",status:"active",p_academy:B}), {
    name:"AcademyError",code:"conflict",message:"conflict",
  });
  assert.deepEqual(calls.at(-1)?.filters, {
    p_id:null,p_expected:null,p_name:"Example",p_level:"beginner",p_status:"active",p_archive:false,p_academy:A,
  });
});

test("guardian contacts and swimmer links use separate authorized, repeat-safe operations", async () => {
  const {port,calls}=fake(),repo=adminRepository(port,A);
  const contact=await repo.saveContact({name:"Synthetic contact",phone:null,email:null});
  assert.equal(calls.at(-1)?.name,"academy_save_guardian_contact");
  assert.equal(calls.at(-1)?.filters.p_academy,A);
  await repo.linkContact(CHILD,contact,true);
  await repo.linkContact(CHILD,contact,true);
  assert.equal(calls.filter(call=>call.name==="academy_link_guardian_contact").length,2);
  assert.ok(calls.filter(call=>call.name==="academy_link_guardian_contact").every(call=>call.filters.p_academy===A&&call.filters.p_swimmer===CHILD&&call.filters.p_contact===contact));
});

test("unknown swimmer levels require review without a write", async () => {
  const {port,calls}=fake();
  await assert.rejects(adminRepository(port,A).saveSwimmer({name:"Example",status:"trial"}),
    {code:"level_review_required"});
  assert.deepEqual(calls,[]);
});

test("monthly status preserves explicit unknown and NULL through operations and reporting", async () => {
  const {port,calls}=fake();
  const admin=adminRepository(port,A);
  for (const status of ["unknown",null]) {
    await admin.recordMonth({subscriptionId:CHILD,year:2026,month:6,status});
    assert.equal(calls.at(-1)?.filters.p_status,status);
    assert.equal(calls.at(-1)?.filters.p_year,2026);
  }
  const dashboard=await admin.dashboard(2026,6);
  assert.equal(dashboard.recordedMonthlyStatuses.blank,1);
  assert.equal(dashboard.recordedMonthlyStatuses.unknown,0);
});

test("subscription directory, period statuses and correction audit use academy-scoped Admin projections", async () => {
  const {port,calls}=fake(),repo=adminRepository(port,A);
  await repo.listAllSubscriptions({offset:100,limit:25});
  await repo.listPeriodMonths(2026,11,{offset:0,limit:100});
  await repo.listSubscriptionAudit(CHILD,{offset:0,limit:50});
  const subscriptions=calls.find((call)=>call.name==="academy_admin_swimmer_subscriptions");
  const months=calls.find((call)=>call.name==="academy_admin_subscription_monthly_statuses");
  const audit=calls.find((call)=>call.name==="academy_admin_academy_extension_audit");
  assert.deepEqual(subscriptions?.filters,{academy_id:A});
  assert.equal(subscriptions?.columns,"id,swimmer_id,monthly_price_tnd::text,starts_on,ends_before,lifecycle,plan_id,parent_visible,row_version");
  assert.deepEqual(months?.filters,{billing_year:2026,billing_month:11,academy_id:A});
  assert.deepEqual(audit?.filters,{target_id:CHILD,academy_id:A});
  assert.equal(audit?.columns,"id,row_version,entity,target_id,related_id,operation,previous_status,new_status,previous_visibility,new_visibility,reason_code,created_at");
  const parent=fake({role:"parent"});
  await assert.rejects(adminRepository(parent.port,A).listSubscriptionAudit(CHILD),{code:"forbidden"});
});

test("subscription and monthly payment changes use only validated academy RPCs", async () => {
  const {port,calls}=fake(),repo=adminRepository(port,A);
  await repo.openSubscription({swimmerId:CHILD,planId:MEMBERSHIP,startsOn:"2026-06-01",endsBefore:null,confirmed:true});
  assert.deepEqual(calls.at(-1)?.filters,{p_swimmer:CHILD,p_plan:MEMBERSHIP,p_starts:"2026-06-01",p_ends:null,p_confirmed:true,p_academy:A});
  assert.throws(()=>repo.openSubscription({swimmerId:CHILD,planId:MEMBERSHIP,startsOn:"2026-07-01",endsBefore:"2026-06-01",confirmed:true}),{code:"invalid_input"});
  await repo.updateSubscription({id:CHILD,version:3,startsOn:"2026-06-01",endsBefore:"2026-12-01",lifecycle:"ended"});
  assert.deepEqual(calls.at(-1)?.filters,{p_id:CHILD,p_expected:3,p_starts:"2026-06-01",p_ends:"2026-12-01",p_lifecycle:"ended",p_academy:A});
  await repo.correctMonth({id:CHILD,version:4,status:"unknown",reason:"admin_correction"});
  assert.deepEqual(calls.at(-1)?.filters,{p_id:CHILD,p_expected:4,p_status:"unknown",p_reason:"admin_correction",p_academy:A});
  assert.throws(()=>repo.correctMonth({id:CHILD,version:4,status:"balance_due",reason:"admin_correction"}),{code:"invalid_input"});
});

test("parent access filters own verified relationships and only uses published projections", async () => {
  const {port,calls}=fake({role:"parent"});
  const parent=parentRepository(port,A);
  await parent.listVerifiedChildren();
  assert.deepEqual(calls.at(-1)?.filters,{academy_id:A,parent_membership_id:MEMBERSHIP,revoked_at:null});
  assert.equal(calls.at(-1)?.columns,"relationship,swimmers!inner(id,display_name,level)");
  assert.deepEqual(await parent.publishedChildDetails(CHILD),{subscriptions:[],monthlyStatuses:[],documents:[]});
  const rpc = calls.filter(c=>c.name.startsWith("academy_parent_"));
  assert.equal(rpc.length,3);
  assert.ok(rpc.every(c=>c.filters.p_academy === A && c.filters.p_swimmer === CHILD && !c.columns?.includes("source")));
});

test("document and approval inputs reject unsupported or forged values", () => {
  const {port}=fake();
  const admin=adminRepository(port,A);
  assert.throws(() => admin.saveDocument({swimmerId:CHILD,type:"certificate",status:"X"}), {field:"status"});
  assert.throws(() => admin.approveImportReview({batchId:CHILD,version:1,previewDigest:"fake"}), AcademyError);
});



test("coach writes validate versions and date ranges, pin academy, and retain group-based assignments", async () => {
  const {port,calls}=fake(); const repo=adminRepository(port,A);
  await repo.saveCoach({name:" Synthetic Coach ",archived:false});
  assert.deepEqual(calls.at(-1)?.filters,{p_academy:A,p_name:"Synthetic Coach",p_id:null,p_expected:null,p_archive:false});
  assert.throws(()=>repo.saveCoach({id:CHILD,name:"Missing version"}),{code:"invalid_input"});
  await repo.assignCoach({coachId:CHILD,groupId:B,from:"2026-06-01",until:"2026-07-01",primary:true,p_academy:B});
  assert.deepEqual(calls.at(-1)?.filters,{p_academy:A,p_coach:CHILD,p_group:B,p_from:"2026-06-01",p_until:"2026-07-01",p_primary:true});
  assert.throws(()=>repo.assignCoach({coachId:CHILD,groupId:B,from:"2026-07-01",until:"2026-06-01"}),{code:"invalid_input"});
  await repo.endAssignment({id:CHILD,kind:"coach",until:"2026-07-01",version:2});
  assert.equal(calls.at(-1)?.name,"academy_end_assignment");
  assert.equal(calls.at(-1)?.filters.p_expected,2);
  assert.throws(()=>repo.endAssignment({id:CHILD,kind:"direct_swimmer_coach",until:"2026-07-01",version:2}),{code:"invalid_input"});
});

test("coach profile and account reads are Admin-only and academy-scoped", async () => {
  const {port,calls}=fake();
  const repo=adminRepository(port,A);
  await repo.coachById(CHILD);
  await repo.coachMembership(MEMBERSHIP);
  const coachRead=calls.find(call=>call.name==="coaches");
  const membershipRead=calls.find(call=>call.name==="academy_memberships"&&call.filters.id===MEMBERSHIP);
  assert.deepEqual(coachRead?.filters,{id:CHILD,academy_id:A});
  assert.equal(coachRead?.columns,"id,display_name,membership_id,archived_at,row_version");
  assert.deepEqual(membershipRead?.filters,{id:MEMBERSHIP,role:"coach",academy_id:A});
  assert.equal(membershipRead?.columns,"id,status");
  const parent=fake({role:"parent"});
  await assert.rejects(adminRepository(parent.port,A).coachById(CHILD),{code:"forbidden"});
});

test("new management operations refuse Parent and foreign academy authorization", async () => {
  for(const [id,options] of [[A,{role:"parent"}],[B,{}]] as const){
    const {port,calls}=fake(options),repo=adminRepository(port,id);
    await assert.rejects(repo.saveCoach({name:"Synthetic"}),{code:"forbidden"});
    await assert.rejects(repo.assignCoach({groupId:B,coachId:CHILD,from:"2026-06-01"}),{code:"forbidden"});
    await assert.rejects(repo.listCoachAssignments(),{code:"forbidden"});
    await assert.rejects(repo.attendanceHistory(CHILD),{code:"forbidden"});
    assert.ok(calls.every(c=>["academy_memberships","academies"].includes(c.name)));
  }
});

test("history, notes and assignment reads are tenant-scoped with minimal columns", async () => {
 const {port,calls}=fake(),repo=adminRepository(port,A);
 await repo.listCoachAssignments(); await repo.listSwimmerAssignments();await repo.attendanceHistory(CHILD);await repo.sessionHistory(CHILD);await repo.listNotes(CHILD);
 const reads=calls.filter(c=>!["academy_memberships","academies"].includes(c.name));
 assert.equal(reads.length,5);assert.ok(reads.every(c=>c.filters.academy_id===A));
 assert.ok(reads.filter(c=>c.name==='attendance_history').every(c=>!c.columns?.includes('request_fingerprint')));
 assert.equal(reads.at(-1)?.filters.deleted_at,null);
});

test("notes default to internal operation and publication requires an explicit versioned call",async()=>{
 const {port,calls}=fake(),repo=adminRepository(port,A);
 await repo.saveNote({swimmerId:CHILD,body:"Synthetic internal observation"});
 assert.equal(calls.at(-1)?.name,"academy_save_note");assert.equal(calls.at(-1)?.filters.p_session,null);
 assert.equal(calls.at(-1)?.filters.p_visible,undefined);
 await repo.publishNote(CHILD,3);assert.equal(calls.at(-1)?.name,"academy_publish_note");assert.equal(calls.at(-1)?.filters.p_expected,3);
 await repo.deleteNote(CHILD,4);assert.equal(calls.at(-1)?.name,"academy_delete_note");
});

test("group create, edit, archive and coach assignment use the academy-scoped repository",async()=>{
 const {port,calls}=fake(),repo=adminRepository(port,A);
 await repo.saveGroup({name:" Synthetic beginners ",level:"beginner",capacity:8,schedule:"Label",archived:false});
 assert.deepEqual(calls.at(-1)?.filters,{p_academy:A,p_name:"Synthetic beginners",p_level:"beginner",p_capacity:8,p_schedule:"Label",p_id:null,p_expected:null,p_archive:false});
 await repo.saveGroup({id:CHILD,version:3,name:"Edited",level:"developing",capacity:10,schedule:null,archived:true});
 assert.deepEqual(calls.at(-1)?.filters,{p_academy:A,p_name:"Edited",p_level:"developing",p_capacity:10,p_schedule:null,p_id:CHILD,p_expected:3,p_archive:true});
 assert.throws(()=>repo.saveGroup({name:"Capacity zero",level:"beginner",capacity:0,archived:false}),{code:"invalid_input"});
 assert.throws(()=>repo.saveGroup({id:CHILD,name:"No version",level:"beginner",capacity:10,archived:false}),{code:"invalid_input"});
 await repo.transferSwimmer(CHILD,B,"2026-06-01");
 assert.deepEqual(calls.at(-1)?.filters,{p_academy:A,p_swimmer:CHILD,p_group:B,p_from:"2026-06-01",p_until:null});
 await assert.rejects(adminRepository(fake({role:"parent"}).port,A).saveGroup({name:"Unauthorized",level:"beginner",capacity:4,archived:false}),{code:"forbidden"});
 const foreign=fake();await assert.rejects(adminRepository(foreign.port,B).listGroups(),{code:"forbidden"});
});

test("recurring schedule rules use the existing scoped RPC and reject invalid dates or times",async()=>{
 const {port,calls}=fake(),repo=adminRepository(port,A);
 await repo.addScheduleRule({groupId:CHILD,weekday:1,start:"09:00",end:"10:00",from:"2026-06-01",until:"2026-09-01"});
 assert.equal(calls.at(-1)?.name,"academy_schedule_rule");
 assert.deepEqual(calls.at(-1)?.filters,{p_group:CHILD,p_weekday:1,p_start:"09:00",p_end:"10:00",p_from:"2026-06-01",p_until:"2026-09-01",p_academy:A});
 assert.throws(()=>repo.addScheduleRule({groupId:CHILD,weekday:8,start:"09:00",end:"10:00",from:"2026-06-01"}),{code:"invalid_input"});
 assert.throws(()=>repo.addScheduleRule({groupId:CHILD,weekday:1,start:"10:00",end:"09:00",from:"2026-06-01"}),{code:"invalid_input"});
 await assert.rejects(adminRepository(fake({role:"parent"}).port,A).addScheduleRule({groupId:CHILD,weekday:1,start:"09:00",end:"10:00",from:"2026-06-01"}),{code:"forbidden"});
});

test("session creation and status updates use the existing academy-scoped session RPCs",async()=>{
 const {port,calls}=fake(),repo=adminRepository(port,A);
 await repo.createSession(CHILD,"2026-11-20");
 assert.deepEqual(calls.at(-1)?.filters,{p_group:CHILD,p_day:"2026-11-20",p_rule:null,p_academy:A});
 await repo.createSession(CHILD,"2026-11-21",MEMBERSHIP);
 assert.deepEqual(calls.at(-1)?.filters,{p_group:CHILD,p_day:"2026-11-21",p_rule:MEMBERSHIP,p_academy:A});
 assert.throws(()=>repo.createSession(CHILD,"2026-02-30"),{code:"invalid_input"});
 await repo.setSessionStatus(CHILD,"closed",4);
 assert.deepEqual(calls.at(-1)?.filters,{p_session:CHILD,p_status:"closed",p_expected:4,p_academy:A});
 assert.throws(()=>repo.setSessionStatus(CHILD,"reopen",4),{code:"invalid_input"});
 const parent=fake({role:"parent"});
 await assert.rejects(adminRepository(parent.port,A).createSession(CHILD,"2026-11-20"),{code:"forbidden"});
});

test("attendance writes validate the three supported marks and preserve nullable unmark reasons",async()=>{
 const {port,calls}=fake(),repo=adminRepository(port,A);
 for(const [status,reason] of [["present",null],["absent","Missed session"],["excused","Parent informed"],[null,"Correction: remove mistaken mark"]] as const){
  await repo.markAttendance({sessionId:CHILD,swimmerId:MEMBERSHIP,requestId:USER,version:3,status,reason});
  assert.deepEqual(calls.at(-1)?.filters,{p_session:CHILD,p_swimmer:MEMBERSHIP,p_request:USER,p_expected:3,p_status:status,p_reason:reason,p_academy:A});
 }
 assert.throws(()=>repo.markAttendance({sessionId:CHILD,swimmerId:MEMBERSHIP,requestId:USER,version:3,status:"late"}),{code:"invalid_input"});
 const {port:parentPort,calls:parentCalls}=fake({role:"parent"});
 await assert.rejects(adminRepository(parentPort,A).markAttendance({sessionId:CHILD,swimmerId:MEMBERSHIP,requestId:USER,version:0,status:"present"}),{code:"forbidden"});
 assert.ok(parentCalls.every(call=>["academy_memberships","academies"].includes(call.name)));
});
