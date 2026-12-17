import assert from "node:assert/strict";
import { test } from "node:test";
import type { ParentSessionRecord } from "../src/features/academy/parent/access";
import { attendanceStatus, attendanceSummary, parentSection, parentSections, paymentStatus, selectedPeriod } from "../src/features/academy/parent/model";

function roster(id:string,date:string,status:ParentSessionRecord["sessions"]["attendance"]=null,state="closed"):ParentSessionRecord {
  return {id,swimmer_id:"verified-synthetic-child",attendance_version:1,withdrawn_at:null,sessions:{id:`session-${id}`,group_id:"verified-synthetic-group",session_date:date,starts_at:null,ends_at:null,timezone:"Africa/Tunis",group_name_snapshot:"Groupe démo",level_snapshot:"beginner",status:state,session_coaches:[],attendance:status}};
}

test("parent section links expose only the agreed workspace areas and safely default unknown sections",()=>{
  assert.deepEqual(parentSections.map(item=>item.id),["home","children","schedule","attendance","progress","subscriptions","notifications"]);
  assert.equal(parentSection("unknown"),"home");
  assert.equal(parentSection("attendance"),"attendance");
});

test("period selector defaults to academy today, validates month and clamps year",()=>{
  assert.deepEqual(selectedPeriod(undefined,undefined,"2026-11-25"),{year:2026,month:11});
  assert.deepEqual(selectedPeriod("1900","14","2026-11-25"),{year:2021,month:11});
  assert.deepEqual(selectedPeriod("2027","2","2026-11-25"),{year:2027,month:2});
});

test("attendance counts present, absent, excused and unmarked distinctly; rate uses marked roster denominator",()=>{
  const summary=attendanceSummary([
    roster("p","2026-11-02",[{status:"present",row_version:1}]),
    roster("a","2026-11-03",{status:"absent",row_version:1}),
    roster("e","2026-11-04",{status:"excused",row_version:1}),
    roster("u","2026-11-05"),
    roster("cancelled","2026-11-06",{status:"absent",row_version:1},"cancelled"),
    roster("other-month","2026-10-31",{status:"present",row_version:1}),
  ],2026,11);
  assert.deepEqual(summary,{sessions:4,present:1,absent:1,excused:1,unmarked:1,rate:33});
  assert.deepEqual(["present","absent","excused",null].map(status=>attendanceStatus(status as "present"|"absent"|"excused"|null)),["Présent","Absent","Excusé","Non renseigné"]);
  assert.equal(attendanceSummary([roster("only-unmarked","2026-11-05")],2026,11).rate,null);
});

test("published monthly states never collapse unknown, blank, or missing into unpaid",()=>{
  assert.equal(paymentStatus("paid",true),"Payé");
  assert.equal(paymentStatus("pending",true),"En attente");
  assert.equal(paymentStatus("unpaid",true),"Non payé");
  assert.equal(paymentStatus("unknown",true),"Inconnu");
  assert.equal(paymentStatus(null,true),"Valeur source vide");
  assert.equal(paymentStatus(null,false),"Aucune observation publiée");
});
