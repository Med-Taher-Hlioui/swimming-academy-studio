import { academyAccess, controlled, type AcademyPort, type Filters } from "./access";
import type {
  CoachRow, CoachMembership, CoachAssignment, SwimmerAssignment, ScheduleRule, AttendanceRevision, SwimmerNote, AcademyRole, Contact, ContactLink, DashboardCounts, DocumentReceipt, ExtensionAudit, GroupRow, ImportBatch, ImportException, Month,
  ParentChildDetails, Plan, PrivateDetails, PublishedDocumentStatus, PublishedMonth, PublishedSubscription, SessionRow,
  Subscription, SwimmerRow, VerifiedChild, VerifiedGuardian,
} from "./contracts";
import {
  AcademyError, birthDate, choice, date, digest, documentStatuses, edit, flag, guardian, integer, invalid, levels,
  match, nullable, object, paymentStatuses, period, price, reviewReasons, swimmer, term, text, uuid, version,
} from "./validation";
import { expiringDocumentCodes } from "../documents/rules";
import { followupStatuses, type Followup } from "../radar/rules";
import { eventCodes, poolLengths, resultContexts, seasonCategories, skillStatuses, maxHundredths, type BestTime, type ResultContext, type SkillStatus } from "../performance/rules";

export interface SwimResultRow {
  id: string; swimmer_id: string; event_code: string; pool_length: number; time_hundredths: number; swum_on: string;
  context: ResultContext; competition_name: string | null; visibility: "internal" | "parent_visible"; deleted_at: string | null;
  deletion_reason: string | null; row_version: number;
}
export interface SwimmerSkillRow { id: string; swimmer_id: string; skill_code: string; status: SkillStatus; achieved_on: string | null; row_version: number }
export interface SeasonCategoryRow { id: string; swimmer_id: string; season: string; category: string; row_version: number }
const resultColumns = "id,swimmer_id,event_code,pool_length,time_hundredths,swum_on,context,competition_name,visibility,deleted_at,deletion_reason,row_version";
const skillColumns = "id,swimmer_id,skill_code,status,achieved_on,row_version";
const categoryColumns = "id,swimmer_id,season,category,row_version";
const skillCode = /^[a-z][a-z0-9_]{1,39}$/;
const seasonKey = /^\d{4}-\d{4}$/;

/** Same fields as the record and correct RPCs; competition name only for competitions. */
function swimResult(value: Record<string, unknown>) {
  const context = choice(value.context,"context",resultContexts);
  const competition = nullable(value.competition,name=>text(name,"competition",120));
  if (competition !== null && context !== "competition") invalid("competition");
  const event = choice(value.event,"event",eventCodes), pool = Number(choice(String(value.pool),"pool",poolLengths.map(String)));
  if (event === "4N-100" && pool !== 25) invalid("pool");
  return { p_event:event, p_pool:pool, p_time:integer(value.time,"time",1,maxHundredths), p_swum_on:date(value.swumOn,"swumOn"),
    p_context:context, p_competition:competition };
}
type Rpc = <T>(name: string, args: Filters, select?: string) => Promise<T>;
const bestTimeColumns = "event_code,stroke,distance,pool_length,time_hundredths,swum_on,context,result_id,points";
/** Shared by Admin (and the Coach area later): the database decides who manages which swimmer. */
function performanceWrites(rpc: Rpc) {
  return {
    async recordSwimResult(value: unknown) {
      const v = object(value);
      return rpc<string>("record_swim_result",{p_swimmer:uuid(v.swimmerId),...swimResult(v)});
    },
    async correctSwimResult(value: unknown) {
      const v = object(value);
      return rpc<string>("correct_swim_result",{p_id:uuid(v.id),p_expected:version(v.version),...swimResult(v),
        p_reason:nullable(v.reason,reason=>text(reason,"reason",200))});
    },
    async deleteSwimResult(value: unknown) {
      const v = object(value);
      return rpc<string>("delete_swim_result",{p_id:uuid(v.id),p_expected:version(v.version),p_reason:text(v.reason,"reason",200)});
    },
    async publishSwimResult(value: unknown) {
      const v = object(value);
      return rpc<string>("publish_swim_result",{p_id:uuid(v.id),p_expected:version(v.version),p_visible:flag(v.visible,"visible")});
    },
    async setSwimmerSkill(value: unknown) {
      const v = object(value), status = choice(v.status,"status",skillStatuses);
      const achievedOn = nullable(v.achievedOn,day=>date(day,"achievedOn"));
      if ((status === "achieved") !== (achievedOn !== null)) invalid("achievedOn");
      return rpc<string>("set_swimmer_skill",{p_swimmer:uuid(v.swimmerId),p_skill:match(v.skill,"skill",skillCode),
        p_expected:nullable(v.version,version),p_status:status,p_achieved_on:achievedOn});
    },
    bestTimes: (swimmerId: unknown) => rpc<BestTime[]>("best_times",{p_swimmer:uuid(swimmerId)},bestTimeColumns),
  };
}

interface RadarSettingsRow { academy_id: string; consecutive_absences: number; minimum_rate: number; row_version: number; updated_by_name: string | null; updated_at: string }
const followupColumns = "id,swimmer_id,alert_kind,alert_key,status,note,row_version,updated_by_name,updated_at";
const uuidKey = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const monthKey = /^\d{4}-(?:0[1-9]|1[0-2])$/;

interface Page { offset?: number; limit?: number }
const priced = "monthly_price_tnd::text";
const subscription = "id,swimmer_id," + priced + ",starts_on,ends_before,lifecycle";
const monthly = "subscription_id,billing_year,billing_month,normalized_status";
const swimmerColumns = "id,display_name,level,status,archived_at,row_version";
const documents = "document_type,status";

function scoped(port: AcademyPort, candidate: unknown, role: AcademyRole) {
  const access = () => academyAccess(port, candidate, role);
  async function rows<T>(table: string, columns: string, filters: Filters = {}, page?: Page, order = ["id"]) {
    const offset = integer(page?.offset ?? 0,"offset",0,1_000_000), limit = integer(page?.limit ?? 50,"limit",1,100);
    const { academy } = await access();
    return controlled(() => port.rows<T>(table, columns, { ...filters, academy_id: academy }, order, offset, limit));
  }
  async function rpc<T>(name: string, args: Filters, select?: string) {
    const { academy } = await access();
    return controlled(() => port.rpc<T>("academy_" + name, { ...args, p_academy: academy }, select));
  }
  return { access, rows, rpc };
}

export function adminRepository(port: AcademyPort, academyId: unknown) {
  const { access, rows, rpc } = scoped(port, academyId, "admin");
  const write = (name: string, args: Filters) => rpc<string>(name, args);
  return {
    listSwimmers: (page?: Page) => rows<SwimmerRow>("swimmers",swimmerColumns,{},page),
    async swimmerDetails(id: unknown) {
      const swimmerId = uuid(id);
      const [record] = await rows<SwimmerRow>("swimmers",swimmerColumns,{id:swimmerId},{limit:1});
      if (!record) return null;
      const [details] = await rows<PrivateDetails>("academy_admin_swimmer_private_details","swimmer_id,birth_date,row_version",{swimmer_id:swimmerId},{limit:1},["swimmer_id"]);
      return { swimmer: record, privateDetails: details ?? null };
    },
    async saveSwimmer(value: unknown) {
      const input = swimmer(value);
      if (!input.p_level) throw new AcademyError("level_review_required", "level");
      if (!input.p_id && input.p_archive) invalid("archived");
      return write("save_swimmer",input);
    },
    saveBirthDate: (id: unknown, day: unknown, expected?: unknown) => write("save_swimmer_birth_date",
      {p_swimmer:uuid(id),p_birth_date:nullable(day,birthDate),p_expected:nullable(expected,version)}),
    listContacts: (page?: Page) => rows<Contact>("academy_admin_guardian_contacts","id,display_name,phone,email,archived_at,row_version",{},page),
    listContactLinks: (id: unknown, page?: Page) => rows<ContactLink>("academy_admin_swimmer_guardian_contacts",
      "swimmer_id,contact_id",{swimmer_id:uuid(id)},page,["contact_id"]),
    listVerifiedGuardians: (id: unknown, page?: Page) => rows<VerifiedGuardian>("guardian_swimmers",
      "id,swimmer_id,parent_membership_id,verified_at,revoked_at,row_version",{swimmer_id:uuid(id)},page),
    saveContact: (value: unknown) => write("save_guardian_contact",guardian(value)),
    linkContact: (id: unknown, contact: unknown, linked: unknown) => write("link_guardian_contact",
      {p_swimmer:uuid(id),p_contact:uuid(contact),p_link:flag(linked,"linked")}),
    revokeVerifiedGuardian: (id: unknown) => rpc<null>("revoke_guardian",{p_relationship:uuid(id)}),
    listPlans: (page?: Page) => rows<Plan>("academy_admin_subscription_plans","id,code,label,"+priced+",active,row_version",{},page),
    savePlan(value: unknown) {
      const v = object(value);
      return write("save_subscription_plan",{...edit(v),p_code:match(v.code,"code",/^[A-Z0-9_-]{1,32}$/),p_label:text(v.label,"label",120),
        p_price:price(v.monthlyPriceTnd),p_active:flag(v.active,"active")});
    },
    listSubscriptions: (id: unknown, page?: Page) => rows<Subscription>("academy_admin_swimmer_subscriptions",
      subscription+",plan_id,parent_visible,row_version",{swimmer_id:uuid(id)},page),
    listAllSubscriptions: (page?: Page) => rows<Subscription>("academy_admin_swimmer_subscriptions",
      subscription+",plan_id,parent_visible,row_version",{},page,["swimmer_id","starts_on","id"]),
    openSubscription(value: unknown) {
      const v = object(value);
      return write("open_subscription",{p_swimmer:uuid(v.swimmerId),p_plan:uuid(v.planId),...term(v.startsOn,v.endsBefore),p_confirmed:flag(v.confirmed,"confirmed")});
    },
    updateSubscription(value: unknown) {
      const v = object(value);
      return write("update_subscription_term",{p_id:uuid(v.id),p_expected:version(v.version),...term(v.startsOn,v.endsBefore),
        p_lifecycle:choice(v.lifecycle,"lifecycle",["review","confirmed","ended"])});
    },
    listMonths: (id: unknown, page?: Page) => rows<Month>("academy_admin_subscription_monthly_statuses",
      "id,"+monthly+",source_batch_id,source_code,parent_visible,row_version,correction_reason",{subscription_id:uuid(id)},page,["billing_year","billing_month","id"]),
    listPeriodMonths: (year: unknown, month: unknown, page?: Page) => {
      const periodFilter=period(year,month);
      return rows<Month>("academy_admin_subscription_monthly_statuses",
        "id,"+monthly+",source_batch_id,source_code,parent_visible,row_version,correction_reason",
        {billing_year:periodFilter.p_year,billing_month:periodFilter.p_month},page,["subscription_id","id"]);
    },
    listSubscriptionAudit: (id: unknown, page?: Page) => rows<ExtensionAudit>("academy_admin_academy_extension_audit",
      "id,row_version,entity,target_id,related_id,operation,previous_status,new_status,previous_visibility,new_visibility,reason_code,created_at",
      {target_id:uuid(id)},page,["created_at","id"]),
    monthForPeriod: async (id: unknown, year: unknown, month: unknown) => {
      const {p_year,p_month}=period(year,month);
      const [record]=await rows<Month>("academy_admin_subscription_monthly_statuses",
        "id,"+monthly+",source_batch_id,source_code,parent_visible,row_version,correction_reason",
        {subscription_id:uuid(id),billing_year:p_year,billing_month:p_month},{limit:1});
      return record ?? null;
    },
    recordMonth(value: unknown) {
      const v = object(value);
      return write("record_monthly_status",{p_subscription:uuid(v.subscriptionId),...period(v.year,v.month),
        p_status:v.status === null ? null : choice(v.status,"status",paymentStatuses)});
    },
    correctMonth(value: unknown) {
      const v = object(value);
      return write("correct_monthly_status",{p_id:uuid(v.id),p_expected:version(v.version),p_status:v.status === null ? null : choice(v.status,"status",paymentStatuses),
        p_reason:choice(v.reason,"reason",["source_review","admin_correction"])});
    },
    listDocuments: (id: unknown, page?: Page) => rows<DocumentReceipt>("academy_admin_registration_document_statuses",
      "id,swimmer_id,"+documents+",source_batch_id,source_code,parent_visible,row_version,valid_until",{swimmer_id:uuid(id)},page),
    listAllDocuments: (page?: Page) => rows<DocumentReceipt>("academy_admin_registration_document_statuses",
      "id,swimmer_id,"+documents+",source_batch_id,source_code,parent_visible,row_version,valid_until",{},page,["swimmer_id","document_type","id"]),
    listAllContactLinks: (page?: Page) => rows<ContactLink>("academy_admin_swimmer_guardian_contacts","swimmer_id,contact_id",{},page,["swimmer_id","contact_id"]),
    async radarSettings() {
      const [row] = await rows<RadarSettingsRow>("academy_admin_attendance_alert_settings","academy_id,consecutive_absences,minimum_rate,row_version,updated_by_name,updated_at",{},{limit:1},["academy_id"]);
      return row ?? null;
    },
    saveRadarSettings(value: unknown) {
      const v = object(value);
      return rpc<number>("save_attendance_alert_settings",{p_expected:nullable(v.version,version),
        p_consecutive:integer(v.consecutive,"consecutive",2,10),p_minimum_rate:integer(v.minimumRate,"minimumRate",10,100)});
    },
    listFollowups: (page?: Page) => rows<Followup>("academy_admin_attendance_followups",followupColumns,{},page,["updated_at","id"]),
    setFollowup(value: unknown) {
      const v = object(value), kind = choice(v.kind,"kind",["consecutive_absences","low_rate"] as const);
      return write("set_attendance_followup",{p_swimmer:uuid(v.swimmerId),p_kind:kind,p_key:match(v.key,"key",kind === "low_rate" ? monthKey : uuidKey),
        p_expected:nullable(v.version,version),p_status:choice(v.status,"status",followupStatuses),p_note:nullable(v.note,note=>text(note,"note",500))});
    },
    ...performanceWrites(rpc),
    listSwimResults: (id: unknown, page?: Page) => rows<SwimResultRow>("swim_results",resultColumns,{swimmer_id:uuid(id)},page,["swum_on","id"]),
    listSwimmerSkills: (id: unknown, page?: Page) => rows<SwimmerSkillRow>("swimmer_skills",skillColumns,{swimmer_id:uuid(id)},page,["skill_code"]),
    listSeasonCategories: (page?: Page) => rows<SeasonCategoryRow>("swimmer_season_categories",categoryColumns,{},page,["swimmer_id","season"]),
    async setSeasonCategory(value: unknown) {
      const v = object(value), season = match(v.season,"season",seasonKey);
      if (Number(season.slice(5)) !== Number(season.slice(0,4)) + 1) invalid("season");
      return write("set_season_category",{p_swimmer:uuid(v.swimmerId),p_season:season,p_expected:nullable(v.version,version),
        p_category:choice(v.category,"category",seasonCategories)});
    },
    async saveCompetitionSex(value: unknown) {
      const v = object(value);
      return write("save_competition_sex",{p_swimmer:uuid(v.swimmerId),p_expected:nullable(v.version,version),p_sex:choice(v.sex,"sex",["F","M"] as const)});
    },
    listPrivateDetails: (page?: Page) => rows<PrivateDetails>("academy_admin_swimmer_private_details","swimmer_id,birth_date,row_version",{},page,["swimmer_id"]),
    saveDocument(value: unknown) {
      const v = object(value);
      return write("save_document_status",{p_swimmer:uuid(v.swimmerId),p_type:match(v.type,"documentType",/^[a-z][a-z0-9_]{0,39}$/),
        p_expected:nullable(v.version,version),p_status:choice(v.status,"status",documentStatuses)});
    },
    saveDocumentExpiry(value: unknown) {
      const v = object(value);
      return write("save_document_expiry",{p_swimmer:uuid(v.swimmerId),p_type:choice(v.type,"documentType",expiringDocumentCodes),
        p_expected:version(v.version),p_valid_until:nullable(v.validUntil,date)});
    },
    publish(kind: unknown, id: unknown, expected: unknown, visible: unknown) {
      return write("publish_subscription_record",{p_kind:choice(kind,"kind",["subscription","month","document"]),
        p_id:uuid(id),p_expected:version(expected),p_visible:flag(visible,"visible")});
    },
    listImportBatches: (page?: Page) => rows<ImportBatch>("academy_admin_import_batches",
      "id,billing_year,state,preview_digest,source_digest,mapping_version,selection_digest,row_version",{},page),
    listImportExceptions: (id: unknown, page?: Page) => rows<ImportException>("academy_admin_import_review_items",
      "id,batch_id,source_row_key,reason_code,resolution,row_version",{batch_id:uuid(id)},page),
    createImportReview(value: unknown) {
      const v = object(value);
      return write("create_import_review",{p_source_digest:digest(v.sourceDigest),p_preview_digest:digest(v.previewDigest),
        p_mapping_version:match(v.mappingVersion,"mappingVersion",/^\d{1,6}(?:\.\d{1,6}){0,3}$/),
        p_billing_year:nullable(v.year,y=>period(y,1).p_year)});
    },
    quarantineImportRow: (batch: unknown, row: unknown, reason: unknown) => write("quarantine_import_row",
      {p_batch:uuid(batch),p_row:uuid(row),p_reason:choice(reason,"reason",reviewReasons)}),
    resolveImportException: (id: unknown, expected: unknown, resolution: unknown) => write("resolve_import_exception",
      {p_id:uuid(id),p_expected:version(expected),p_resolution:choice(resolution,"resolution",["resolved","excluded"])}),
    approveImportReview(value: unknown) {
      const v = object(value);
      return write("approve_import_review",{p_batch:uuid(v.batchId),p_expected:version(v.version),p_preview_digest:digest(v.previewDigest),
        p_selection_digest:digest(v.selectionDigest),p_includes_months:flag(v.includesMonths,"includesMonths")});
    },
    listInvitations: () => rpc<{id:string;recipient:string;role:string;status:string;expires_at:string}[]>("list_invitations",{}),
    revokeInvitation: (id:unknown) => rpc<null>("revoke_invitation",{p_invitation:uuid(id)}),
    listCoaches: (page?: Page) => rows<CoachRow>("coaches","id,display_name,membership_id,archived_at,row_version",{},page,["display_name","id"]),
    coachById: async (id: unknown) => {
      const [coach] = await rows<CoachRow>("coaches","id,display_name,membership_id,archived_at,row_version",{id:uuid(id)},{limit:1});
      return coach ?? null;
    },
    coachMembership: async (id: unknown) => {
      const [membership] = await rows<CoachMembership>("academy_memberships","id,status",{id:uuid(id),role:"coach"},{limit:1});
      return membership ?? null;
    },
    saveCoach(value: unknown) {
      const v=object(value);
      return write("save_coach",{...edit(v),p_name:text(v.name,"name",160),p_archive:flag(v.archived??false,"archived")});
    },
    listCoachAssignments: (page?: Page) => rows<CoachAssignment>("group_coaches","id,group_id,coach_id,valid_from,valid_until,is_primary,cancelled_at,row_version",{},page),
    listSwimmerAssignments: (page?: Page) => rows<SwimmerAssignment>("group_swimmers","id,group_id,swimmer_id,valid_from,valid_until,cancelled_at,row_version",{},page),
    listGroupCoachAssignments: (group: unknown, page?: Page) => rows<CoachAssignment>("group_coaches","id,group_id,coach_id,valid_from,valid_until,is_primary,cancelled_at,row_version",{group_id:uuid(group)},page),
    listGroupSwimmerAssignments: (group: unknown, page?: Page) => rows<SwimmerAssignment>("group_swimmers","id,group_id,swimmer_id,valid_from,valid_until,cancelled_at,row_version",{group_id:uuid(group)},page),
    listScheduleRules: (group: unknown, page?: Page) => rows<ScheduleRule>("schedule_rules","id,group_id,weekday,starts_local,ends_local,timezone,valid_from,valid_until,cancelled_at,row_version",{group_id:uuid(group)},page,["weekday","starts_local","valid_from","id"]),
    addScheduleRule(value: unknown) {
      const v=object(value),{p_starts,p_ends}=term(date(v.from),v.until);
      const start=match(v.start,"start",/^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d{1,6})?)?$/);
      const end=match(v.end,"end",/^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d{1,6})?)?$/);
      if(start>=end) invalid("end");
      return write("schedule_rule",{p_group:uuid(v.groupId),p_weekday:integer(v.weekday,"weekday",1,7),p_start:start,p_end:end,p_from:p_starts,p_until:p_ends});
    },
    endScheduleRule(value: unknown) {
      const v=object(value),id=uuid(v.id),expected=version(v.version),until=date(v.until);
      return (async()=>{
        const [rule]=await rows<ScheduleRule>("schedule_rules","id,group_id,weekday,starts_local,ends_local,timezone,valid_from,valid_until,cancelled_at,row_version",{id},{limit:1});
        if(!rule||rule.row_version!==expected) throw new AcademyError("conflict");
        if(until<=rule.valid_from) invalid("until");
        return rpc<null>("end_schedule_rule",{p_id:id,p_until:until,p_expected:expected});
      })();
    },
    async assertGroupArchiveReady(group: unknown, today: string) {
      const id=uuid(group);
      const all=async <T,>(load:(page:Page)=>Promise<T[]>)=>{const result:T[]=[];for(let offset=0;;offset+=100){const batch=await load({offset,limit:100});result.push(...batch);if(batch.length<100)return result;}};
      const [swimmers,coaches,rules,sessions]=await Promise.all([
        all(page=>rows<SwimmerAssignment>("group_swimmers","id,group_id,swimmer_id,valid_from,valid_until,cancelled_at,row_version",{group_id:id},page)),
        all(page=>rows<CoachAssignment>("group_coaches","id,group_id,coach_id,valid_from,valid_until,is_primary,cancelled_at,row_version",{group_id:id},page)),
        all(page=>rows<ScheduleRule>("schedule_rules","id,group_id,weekday,starts_local,ends_local,timezone,valid_from,valid_until,cancelled_at,row_version",{group_id:id},page)),
      all(page=>rows<SessionRow>("sessions","id,group_id,schedule_rule_id,session_date,timezone,group_name_snapshot,level_snapshot,capacity_snapshot,status,starts_at,ends_at,row_version",{group_id:id},page)),
      ]);
      const open=(row:{cancelled_at:string|null;valid_until:string|null})=>!row.cancelled_at&&(!row.valid_until||row.valid_until>today);
      if(swimmers.some(open)||coaches.some(open)||rules.some(open)||sessions.some(row=>row.session_date>=today&&row.status!=="cancelled"))
        throw new AcademyError("group_archive_blocked");
    },
    assignCoach(value: unknown) {
      const v=object(value), range=term(date(v.from),v.until);
      return write("assign_coach",{p_group:uuid(v.groupId),p_coach:uuid(v.coachId),p_from:range.p_starts,p_until:range.p_ends,p_primary:flag(v.primary??false,"primary")});
    },
    endAssignment(value: unknown) {
      const v=object(value);
      return rpc<null>("end_assignment",{p_kind:choice(v.kind,"kind",["coach","swimmer"]),p_id:uuid(v.id),p_until:date(v.until),p_expected:version(v.version)});
    },
    attendanceHistory: (swimmerId: unknown, page?: Page) => rows<AttendanceRevision>("attendance_history","id,session_id,swimmer_id,actor_membership_id,revision,previous_status,new_status,reason,created_at",{swimmer_id:uuid(swimmerId)},page,["created_at","id"]),
    sessionHistory: (sessionId: unknown, page?: Page) => rows<AttendanceRevision>("attendance_history","id,session_id,swimmer_id,actor_membership_id,revision,previous_status,new_status,reason,created_at",{session_id:uuid(sessionId)},page,["created_at","id"]),
    listNotes: (swimmerId: unknown, page?: Page) => rows<SwimmerNote>("swimmer_notes","id,swimmer_id,session_id,body,visibility,deleted_at,row_version",{swimmer_id:uuid(swimmerId),deleted_at:null},page),
    saveNote(value: unknown) {
      const v=object(value);
      return write("save_note",{...edit(v),p_swimmer:uuid(v.swimmerId),p_session:nullable(v.sessionId,uuid),p_body:text(v.body,"body",4000)});
    },
    publishNote: (id: unknown, expected: unknown) => rpc<null>("publish_note",{p_note:uuid(id),p_expected:version(expected)}),
    deleteNote: (id: unknown, expected: unknown) => rpc<null>("delete_note",{p_note:uuid(id),p_expected:version(expected)}),
    listGroups: (page?: Page) => rows<GroupRow>("groups","id,name,level,capacity,schedule_label,archived_at,row_version",{},page),
    saveGroup(value: unknown) {
      const v = object(value);
      return write("save_group",{...edit(v),p_name:text(v.name,"name",60),p_level:choice(v.level,"level",levels),
        p_capacity:integer(v.capacity,"capacity",1,50),p_schedule:nullable(v.schedule,s=>text(s,"schedule",100)),p_archive:flag(v.archived ?? false,"archived")});
    },
    transferSwimmer: (id: unknown, group: unknown, from: unknown, until?: unknown) => {
      const { p_starts, p_ends } = term(date(from),until);
      return write("transfer_swimmer",{p_swimmer:uuid(id),p_group:uuid(group),p_from:p_starts,p_until:p_ends});
    },
    sessionById: (id: unknown) => rows<SessionRow>("sessions","id,group_id,schedule_rule_id,session_date,timezone,group_name_snapshot,level_snapshot,capacity_snapshot,status,starts_at,ends_at,row_version",{id:uuid(id)},{limit:1}),
    listSessions: (id: unknown, page?: Page) => rows<SessionRow>("sessions",
      "id,group_id,schedule_rule_id,session_date,timezone,group_name_snapshot,level_snapshot,capacity_snapshot,status,starts_at,ends_at,row_version",{group_id:uuid(id)},page,["session_date","id"]),
    createSession: (id: unknown, day: unknown, scheduleRule?: unknown) => write("create_session",{
      p_group:uuid(id),p_day:date(day),p_rule:scheduleRule ? uuid(scheduleRule) : null,
    }),
    setSessionStatus: (id: unknown, status: unknown, expected: unknown) => rpc<null>("session_status",
      {p_session:uuid(id),p_status:choice(status,"status",["open","closed","cancelled"]),p_expected:version(expected)}),
    markAttendance(value: unknown) {
      const v = object(value);
      return rpc<{ status: string | null; version: number | null; changed: boolean }>("mark_attendance",{
        p_session:uuid(v.sessionId),p_swimmer:uuid(v.swimmerId),p_request:uuid(v.requestId),p_expected:integer(v.version,"version",0),
        p_status:v.status === null ? null : choice(v.status,"status",["present","absent","excused"]),p_reason:nullable(v.reason,s=>text(s,"reason",160))});
    },
    async dashboard(year: unknown, month: unknown): Promise<DashboardCounts> {
      const {p_year,p_month} = period(year,month);
      const { academy } = await access();
      const count = (table: string, filters: Filters) => controlled(() => port.count(table,{...filters,academy_id:academy}));
      const [swimmers,groups,confirmedSubscriptions,openImportExceptions,...statuses] = await Promise.all([
        count("swimmers",{archived_at:null}),count("groups",{archived_at:null}),
        count("academy_admin_swimmer_subscriptions",{lifecycle:"confirmed"}),count("academy_admin_import_review_items",{resolution:"open"}),
        ...[...paymentStatuses,null].map(normalized_status => count("academy_admin_subscription_monthly_statuses",{billing_year:p_year,billing_month:p_month,normalized_status})),
      ]);
      return {swimmers,groups,confirmedSubscriptions,openImportExceptions,recordedMonthlyStatuses:
        {paid:statuses[0],pending:statuses[1],unpaid:statuses[2],unknown:statuses[3],blank:statuses[4]}};
    },
  };
}

/**
 * Coach workspace writes and small reads. Row security and the database functions decide which
 * sessions, swimmers and notes belong to the coach; this layer only validates and pins the academy.
 */
export function coachRepository(port: AcademyPort, academyId: unknown) {
  const { access, rows, rpc } = scoped(port, academyId, "coach");
  const noteColumns = "id,swimmer_id,session_id,body,visibility,author_membership_id,published_at,deleted_at,row_version,created_at";
  return {
    access,
    ...performanceWrites(rpc),
    async setSessionStatus(value: unknown) {
      const v = object(value);
      return rpc<string>("coach_session_status",{p_session:uuid(v.sessionId),p_status:choice(v.status,"status",["open","closed"] as const),p_expected:version(v.version)});
    },
    async markAttendance(value: unknown) {
      const v = object(value);
      return rpc<{ status: string | null; version: number | null; changed: boolean }>("mark_attendance",{
        p_session:uuid(v.sessionId),p_swimmer:uuid(v.swimmerId),p_request:uuid(v.requestId),p_expected:integer(v.version,"version",0),
        p_status:v.status === null ? null : choice(v.status,"status",["present","absent","excused"] as const),p_reason:null});
    },
    async saveNote(value: unknown) {
      const v = object(value);
      return rpc<string>("save_note",{...edit(v),p_swimmer:uuid(v.swimmerId),p_session:null,p_body:text(v.body,"body",4000)});
    },
    async publishNote(value: unknown) {
      const v = object(value);
      return rpc<string>("coach_publish_note",{p_note:uuid(v.id),p_expected:version(v.version)});
    },
    listNotes: (swimmerId: unknown, page?: Page) => rows<SwimmerNote & { author_membership_id: string; published_at: string | null; created_at: string }>(
      "swimmer_notes",noteColumns,{swimmer_id:uuid(swimmerId),deleted_at:null},page,["created_at","id"]),
    listSwimResults: (id: unknown, page?: Page) => rows<SwimResultRow>("swim_results",resultColumns,{swimmer_id:uuid(id),deleted_at:null},page,["swum_on","id"]),
    listSwimmerSkills: (id: unknown, page?: Page) => rows<SwimmerSkillRow>("swimmer_skills",skillColumns,{swimmer_id:uuid(id)},page,["skill_code"]),
  };
}

export function parentRepository(port: AcademyPort, academyId: unknown) {
  const { access, rows, rpc } = scoped(port,academyId,"parent");
  return {
    /** Row security returns only published times from the guardian's history start, and only achieved skills. */
    publishedSwimResults: (id: unknown, page?: Page) => rows<SwimResultRow>("swim_results",resultColumns,{swimmer_id:uuid(id)},page,["swum_on","id"]),
    achievedSkills: (id: unknown, page?: Page) => rows<SwimmerSkillRow>("swimmer_skills",skillColumns,{swimmer_id:uuid(id)},page,["skill_code"]),
    bestTimes: (id: unknown) => rpc<BestTime[]>("best_times",{p_swimmer:uuid(id)},bestTimeColumns),
    /** The academy's absence thresholds, readable by a parent with a verified child (defaults 2 and 60 %). */
    async alertSettings() {
      const rows = await rpc<{ consecutive_absences: number; minimum_rate: number }[]>("parent_alert_settings",{});
      const row = Array.isArray(rows) ? rows[0] : undefined;
      return { consecutiveAbsences: row?.consecutive_absences ?? 2, minimumRate: row?.minimum_rate ?? 60 };
    },
    /** Keys of feed items this parent account has marked read (row security: own marks only). */
    async readKeys() {
      const keys: string[] = [];
      for (let offset = 0; ; offset += 100) {
        const page = await rows<{ item_key: string }>("parent_notification_reads","item_key",{},{offset,limit:100},["item_key"]);
        keys.push(...page.map(row => row.item_key));
        if (page.length < 100) return keys;
      }
    },
    async markRead(keys: unknown) {
      if (!Array.isArray(keys) || !keys.length || keys.length > 200) invalid("keys");
      const valid = (keys as unknown[]).map(key => match(key,"keys",/^(note|absence|document):[A-Za-z0-9:_-]{1,200}$/));
      // Arrays are passed through to the database function unchanged; Filters only types scalar filters.
      return rpc<number>("mark_notifications_read",{p_keys:valid as unknown as string});
    },
    async listVerifiedChildren(page?: Page): Promise<VerifiedChild[]> {
      const offset = integer(page?.offset ?? 0,"offset",0,1_000_000), limit = integer(page?.limit ?? 50,"limit",1,100);
      const { academy, membership } = await access();
      const result = await controlled(() => port.rows<{relationship:VerifiedChild["relationship"];swimmers:Omit<VerifiedChild,"relationship">}>(
        "guardian_swimmers","relationship,swimmers!inner(id,display_name,level)",
        {academy_id:academy,parent_membership_id:membership,revoked_at:null},["id"],offset,limit));
      return result.map(row=>({...row.swimmers,relationship:row.relationship}));
    },
    async publishedChildDetails(id: unknown): Promise<ParentChildDetails> {
      const p_swimmer = uuid(id);
      const [subscriptions,monthlyStatuses,receipts] = await Promise.all([
        rpc<PublishedSubscription[]>("parent_subscriptions",{p_swimmer},subscription),
        rpc<PublishedMonth[]>("parent_months",{p_swimmer},monthly),
        rpc<PublishedDocumentStatus[]>("parent_document_statuses",{p_swimmer},documents+",valid_until"),
      ]);
      return {subscriptions,monthlyStatuses,documents:receipts};
    },
  };
}

