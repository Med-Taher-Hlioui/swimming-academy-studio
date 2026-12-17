"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createLocalAdminClient } from "../../../lib/supabase/local-admin";
import { workspaceAdminConfig } from "../../../lib/supabase/local-admin-config";
import { AcademyError, choice, match, text, uuid } from "../backend/validation";
import { openAdmin } from "./access";
import { documentCodes, documentStates } from "../documents/rules";

const field = (form: FormData, key: string) => typeof form.get(key)==="string" ? form.get(key) as string : "";
const optional = (form: FormData,key:string) => field(form,key) || null;
const number = (form: FormData,key:string) => Number(match(field(form,key),key,/^\d{1,15}$/));
const version = (form: FormData) => field(form,"version") ? number(form,"version") : null;
const selectedStatus = (form:FormData) => field(form,"status")==="blank" ? null : field(form,"status");
type Operation = "swimmer"|"birth"|"contact"|"link"|"plan"|"subscription"|"month"|"document"|"documentExpiry"|"radarSettings"|"followup"|"group"|"transfer"|"session"|"sessionStatus"|"attendance"|"resolve"|"coach"|"assignCoach"|"endAssignment"|"publish"|"term"|"revokeGuardian"|"note"|"publishNote"|"deleteNote"|"revokeInvitation"|"scheduleRule"|"endScheduleRule";

export async function signIn(form:FormData) {
  if (!workspaceAdminConfig()) redirect("/admin/login?notice=unavailable");
  let notice="credentials";
  try {
    const email=match(text(field(form,"email"),"email",254),"email",/^[^\s@]+@[^\s@]+\.[^\s@]+$/);
    const password=field(form,"password");
    if (!password || password.length>256) throw new AcademyError("invalid_input");
    const client=await createLocalAdminClient();
    const result=await client.auth.signInWithPassword({email,password});
    if (!result.error) {
      try { await openAdmin(); notice=""; }
      catch (error) {
        await client.auth.signOut({scope:"local"});
        notice=error instanceof AcademyError && error.code==="forbidden" ? "forbidden" : "unavailable";
      }
    }
  } catch { /* Never include credentials or provider error details. */ }
  redirect(notice ? "/admin/login?notice="+notice : "/admin/dashboard");
}

export async function signOut() {
  if (workspaceAdminConfig()) {
    const client=await createLocalAdminClient();
    await client.auth.signOut({scope:"local"});
  }
  redirect("/admin/login");
}

export async function mutate(op:Operation, form:FormData) {
  let target: string = ({swimmer:"swimmers",birth:"swimmers",contact:"swimmers",link:"swimmers",plan:"subscriptions",
    subscription:"subscriptions",month:"subscriptions",document:"swimmers",documentExpiry:"swimmers",radarSettings:"radar",followup:"radar",group:"groups",transfer:"groups",
    revokeInvitation:"invitations",coach:"coaches",assignCoach:"coaches",endAssignment:"groups",publish:"swimmers",term:"subscriptions",revokeGuardian:"swimmers",note:"swimmers",publishNote:"swimmers",deleteNote:"swimmers",
    session:"attendance",sessionStatus:"attendance",attendance:"attendance",resolve:"registrations",scheduleRule:"groups",endScheduleRule:"groups"} satisfies Record<Operation,string>)[op] ?? "dashboard";
  const query=new URLSearchParams();
  const returnToDocuments=(op==="document"||op==="documentExpiry"||op==="publish")&&field(form,"return")==="documents";
  if(returnToDocuments) target="documents";
  try {
    const repo=await openAdmin();
    const id=optional(form,"id"), expected=version(form);
    if(field(form,"year")) {const year=number(form,"year");if(year<1||year>9999)throw new AcademyError("invalid_input");query.set("year",String(year));}
    if(field(form,"month")) {const month=number(form,"month");if(month<1||month>12)throw new AcademyError("invalid_input");query.set("month",String(month));}
    const swimmer=optional(form,"swimmer");
    if (swimmer) query.set("swimmer",uuid(swimmer));
    const groupId=optional(form,"group");
    if(groupId) query.set("group",uuid(groupId));
    const coachId=optional(form,"coach");
    if(coachId) query.set("coach",uuid(coachId));
    if(["plan","subscription","month","term","publish"].includes(op)) {
      const search=field(form,"q").trim().slice(0,80), payment=field(form,"payment"), status=field(form,"status"), planFilter=field(form,"planFilter"), page=field(form,"page");
      if(search) query.set("q",search);
      if(["all","paid","pending","unpaid","unknown","blank","missing"].includes(payment)) query.set("payment",payment);
      if(["all","active","upcoming","expired","review","ended"].includes(status)) query.set("status",status);
      if(/^[0-9a-f-]{36}$/i.test(planFilter)) query.set("planFilter",planFilter);
      if(/^\d{1,4}$/.test(page)) query.set("page",page);
      const selected=optional(form,"subscription");
      if(selected) query.set("subscription",uuid(selected));
    }
    if(op==="coach"||op==="assignCoach"||op==="endAssignment") {
      const search=field(form,"q").trim().slice(0,80), status=field(form,"status"), account=field(form,"account"), page=field(form,"page");
      if(search) query.set("q",search);
      if(["current","archived","all"].includes(status)) query.set("status",status);
      if(["all","linked","unlinked"].includes(account)) query.set("account",account);
      if(/^\d{1,4}$/.test(page)) query.set("page",page);
    }
    if(op==="group"||op==="transfer"||op==="assignCoach"||op==="endAssignment"||op==="scheduleRule"||op==="endScheduleRule") {
      const search=field(form,"q").trim().slice(0,80), status=field(form,"status"), filterLevel=field(form,"filterLevel"), page=field(form,"page");
      if(search) query.set("q",search);
      if(["current","archived","all"].includes(status)) query.set("status",status);
      if(["beginner","developing","advanced"].includes(filterLevel)) query.set("level",filterLevel);
      if(/^\d{1,4}$/.test(page)) query.set("page",page);
    }
    if(op==="session"||op==="sessionStatus"||op==="attendance") {
      const filterGroup=optional(form,"filterGroup"), filterCoach=optional(form,"filterCoach");
      const filterSwimmer=optional(form,"filterSwimmer");
      const filterMonth=field(form,"filterMonth"), filterYear=field(form,"filterYear"), filterDay=field(form,"filterDay"), filterRangeStart=field(form,"filterRangeStart"), filterRangeEnd=field(form,"filterRangeEnd");
      if(filterGroup) query.set("group",uuid(filterGroup));
      else if(groupId) query.set("group",uuid(groupId));
      if(filterCoach) query.set("coach",uuid(filterCoach));
      if(filterSwimmer) query.set("swimmer",uuid(filterSwimmer));
      else if(op==="attendance") query.delete("swimmer");
      if(filterMonth) { const month=number(form,"filterMonth"); if(month<1||month>12) throw new AcademyError("invalid_input"); query.set("month",String(month)); }
      if(filterYear) { const year=number(form,"filterYear"); if(year<1000||year>9998) throw new AcademyError("invalid_input"); query.set("year",String(year)); }
      if(/^\d{4}-\d{2}-\d{2}$/.test(filterDay)) query.set("day",filterDay);
      if(/^\d{4}-\d{2}-\d{2}$/.test(filterRangeStart)) query.set("rangeStart",filterRangeStart);
      if(/^\d{4}-\d{2}-\d{2}$/.test(filterRangeEnd)) query.set("rangeEnd",filterRangeEnd);
      const search=field(form,"q").trim().slice(0,80), sessionStatus=field(form,"sessionStatus"), attendanceStatus=field(form,"attendanceStatus"), page=field(form,"page");
      if(search) query.set("q",search);
      if(["scheduled","open","closed","cancelled"].includes(sessionStatus)) query.set("sessionStatus",sessionStatus);
      if(["present","absent","excused","unmarked"].includes(attendanceStatus)) query.set("attendanceStatus",attendanceStatus);
      if(/^\d{1,4}$/.test(page)) query.set("page",page);
    }
    if(op==="radarSettings"||op==="followup") {
      const period=field(form,"period"), day=field(form,"day"), view=field(form,"view");
      if(["week","month","season"].includes(period)) query.set("period",period);
      if(/^\d{4}-\d{2}-\d{2}$/.test(day)) query.set("day",day);
      if(["open","resolved","all"].includes(view)) query.set("view",view);
    }
    if(returnToDocuments) {
      const search=field(form,"q").trim().slice(0,80), state=field(form,"state"), docType=field(form,"docType"), page=field(form,"page");
      if(search) query.set("q",search);
      if((documentStates as readonly string[]).includes(state)) query.set("state",state);
      if((documentCodes as readonly string[]).includes(docType)) query.set("type",docType);
      if(/^\d{1,4}$/.test(page)) query.set("page",page);
    }
    switch(op) {
      case "revokeInvitation": await repo.revokeInvitation(id); break;
      case "coach": {
        const archived=field(form,"archive")==="on";
        if(archived&&field(form,"confirmArchive")!=="yes") throw new AcademyError("invalid_input");
        query.set("coach",await repo.saveCoach({id,version:expected,name:field(form,"name"),archived}));
        break;
      }
      case "assignCoach":
        target=field(form,"return")==="groups"?"groups":"coaches";
        await repo.assignCoach({coachId,groupId,from:field(form,"from"),until:optional(form,"until"),primary:field(form,"primary")==="on"}); break;
      case "endAssignment":
        target=field(form,"return")==="coaches"?"coaches":"groups";
        await repo.endAssignment({id,version:expected,kind:field(form,"kind"),until:field(form,"until")}); break;
      case "publish":
        target=field(form,"kind")==="document"?"swimmers":"subscriptions";
        await repo.publish(field(form,"kind"),id,expected,field(form,"visible")==="yes"); break;
      case "term": query.set("subscription",uuid(id)); await repo.updateSubscription({id,version:expected,startsOn:optional(form,"start"),endsBefore:optional(form,"end"),lifecycle:field(form,"lifecycle")}); break;
      case "revokeGuardian": await repo.revokeVerifiedGuardian(id); break;
      case "note": await repo.saveNote({id,version:expected,swimmerId:swimmer,sessionId:optional(form,"noteSession"),body:field(form,"body")}); break;
      case "publishNote": await repo.publishNote(id,expected); break;
      case "deleteNote": await repo.deleteNote(id,expected); break;
      case "swimmer": {
        if(id) query.set("swimmer",uuid(id));
        const archived=field(form,"archive")==="on";
        const saved=await repo.saveSwimmer({id,version:expected,name:field(form,"name"),level:optional(form,"level"),status:field(form,"status"),archived});
        query.set("swimmer",saved);
        query.set("status",archived?"archived":"current");
        break;
      }
      case "birth": await repo.saveBirthDate(swimmer,optional(form,"birth"),expected); break;
      case "contact": {
        const saved=await repo.saveContact({id,version:expected,name:field(form,"name"),phone:optional(form,"phone"),email:optional(form,"email"),
          phoneCountry:field(form,"country")==="on" ? "TN" : undefined,archived:field(form,"archive")==="on"});
        if(swimmer) {
          await repo.linkContact(swimmer,saved,true);
          query.set("contact",saved);
        }
        break;
      }
      case "link": await repo.linkContact(swimmer,field(form,"contact"),choice(field(form,"linked"),"linked",["yes","no"])==="yes"); break;
      case "plan": query.set("plan",await repo.savePlan({id,version:expected,code:field(form,"code"),label:field(form,"label"),
        monthlyPriceTnd:field(form,"price"),active:field(form,"active")==="on"})); break;
      case "subscription": {
        const created=await repo.openSubscription({swimmerId:swimmer,planId:field(form,"plan"),startsOn:optional(form,"start"),endsBefore:optional(form,"end"),confirmed:true});
        query.set("subscription",created);
        break;
      }
      case "month": {
        query.set("subscription",uuid(field(form,"subscription")));
        const month=number(form,"month");
        const year=field(form,"year")?number(form,"year"):2026;
        if(month<1||month>12||year<1||year>9999) throw new AcademyError("invalid_input");
        query.set("year",String(year));
        query.set("month",String(month));
        if(id) {
          const current=await repo.monthForPeriod(field(form,"subscription"),year,month);
          if(current?.id!==uuid(id)) throw new AcademyError("conflict");
          await repo.correctMonth({id,version:expected,status:selectedStatus(form),reason:"admin_correction"});
        }
        else await repo.recordMonth({subscriptionId:field(form,"subscription"),year,month,status:selectedStatus(form)});
        break;
      }
      case "document": await repo.saveDocument({swimmerId:swimmer,type:choice(field(form,"type"),"type",documentCodes),
        version:expected,status:field(form,"status")}); break;
      case "radarSettings": await repo.saveRadarSettings({version:expected,consecutive:number(form,"consecutive"),minimumRate:number(form,"minimumRate")}); break;
      case "followup": query.delete("swimmer"); await repo.setFollowup({swimmerId:swimmer,kind:field(form,"kind"),key:field(form,"key"),version:expected,
        status:field(form,"status"),note:optional(form,"note")}); break;
      case "documentExpiry": await repo.saveDocumentExpiry({swimmerId:swimmer,type:field(form,"type"),version:expected,validUntil:optional(form,"validUntil")}); break;
      case "group": {
        const archived=field(form,"archive")==="on";
        if(archived&&id) {
          if(field(form,"confirmArchive")!=="yes") throw new AcademyError("invalid_input");
          await repo.assertGroupArchiveReady(id,new Intl.DateTimeFormat("en-CA",{timeZone:"Africa/Tunis",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date()));
        }
        query.set("group",await repo.saveGroup({id,version:expected,name:field(form,"name"),level:field(form,"level"),capacity:number(form,"capacity"),
          schedule:optional(form,"schedule"),archived})); break;
      }
      case "transfer": await repo.transferSwimmer(field(form,"swimmer"),field(form,"group"),field(form,"from"),optional(form,"until")); break;
      case "scheduleRule": await repo.addScheduleRule({groupId:field(form,"group"),weekday:number(form,"weekday"),start:field(form,"startTime"),end:field(form,"endTime"),from:field(form,"from"),until:optional(form,"until")}); break;
      case "endScheduleRule": await repo.endScheduleRule({id,version:expected,until:field(form,"until")}); break;
      case "session": {
        const group=uuid(field(form,"createGroup")||field(form,"group")); query.set("group",group);
        query.set("session",await repo.createSession(group,field(form,"day"),optional(form,"scheduleRule"))); break;
      }
      case "sessionStatus":
      case "attendance": {
        const session=uuid(field(form,"session")); query.set("session",session);
        query.set("group",optional(form,"filterGroup") ? uuid(field(form,"filterGroup")) : uuid(field(form,"group")));
        if(op==="sessionStatus") await repo.setSessionStatus(session,field(form,"status"),expected);
        else await repo.markAttendance({sessionId:session,swimmerId:swimmer,requestId:field(form,"request"),
          version:expected,status:selectedStatus(form),reason:optional(form,"reason")});
        break;
      }
      case "resolve":
        query.set("batch",uuid(field(form,"batch")));
        await repo.resolveImportException(id,expected,field(form,"resolution")); break;
      default: throw new AcademyError("invalid_input");
    }
    if(returnToDocuments) target="documents";
    revalidatePath("/admin","layout");
    revalidatePath("/parent","layout");
    query.set("notice","saved");
  } catch (error) {
    if(error instanceof AcademyError && (error.code==="unauthenticated"||error.code==="forbidden")) {
      redirect("/admin/login?notice="+(error.code==="forbidden"?"forbidden":"session"));
    }
    query.set("notice",error instanceof AcademyError ? error.code : "unavailable");
  }
  target="/admin/"+target;
  redirect(target+"?"+query.toString());
}

