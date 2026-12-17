import assert from "node:assert/strict";
import { test } from "node:test";
import type { CoachAssignment, CoachRow, GroupRow, SwimmerAssignment } from "../src/features/academy/backend/contracts";
import { coachNames, correctedGroupPage, groupAssignmentStatus, groupCoachAssignments, groupCounts, groupFilters, groupPageSize, groupSwimmerRoster, hasOpenSwimmerAssignments } from "../src/features/academy/admin/groups/model";

const group:GroupRow={id:"group-a",name:"Synthétique 1",level:"beginner",capacity:2,schedule_label:"À définir",archived_at:null,row_version:1};
const swimmer=(overrides:Partial<SwimmerAssignment>={}):SwimmerAssignment=>({id:"sa1",row_version:1,group_id:"group-a",swimmer_id:"swimmer-a",valid_from:"2026-06-01",valid_until:null,cancelled_at:null,...overrides});
const coach=(overrides:Partial<CoachAssignment>={}):CoachAssignment=>({id:"ca1",row_version:1,group_id:"group-a",coach_id:"coach-a",valid_from:"2026-06-01",valid_until:null,cancelled_at:null,is_primary:true,...overrides});

test("group filters validate bounded search, level, status and page state",()=>{
  assert.equal(groupPageSize,25);
  assert.deepEqual(groupFilters({q:"  Niveau débutant  ",level:"beginner",status:"archived",page:"3"}),{search:"Niveau débutant",level:"beginner",status:"archived",page:3});
  assert.deepEqual(groupFilters({q:["unexpected"],level:"invalid",status:"invalid",page:"-1"}),{search:"",level:"",status:"current",page:0});
  assert.equal(groupFilters({q:"x".repeat(100)}).search.length,80);
  assert.equal(correctedGroupPage(4,51),2);
  assert.equal(correctedGroupPage(0,0),0);
});

test("directory roster counts use date-effective assignments and capacity",()=>{
  const swimmers=[swimmer(),swimmer({id:"sa2",swimmer_id:"swimmer-b"}),swimmer({id:"past",swimmer_id:"past",valid_until:"2026-06-10"}),swimmer({id:"future",swimmer_id:"future",valid_from:"2026-07-01"}),swimmer({id:"cancelled",swimmer_id:"cancelled",cancelled_at:"2026-06-12"})];
  const coaches=[coach(),coach({id:"old",coach_id:"old",valid_until:"2026-06-10"})];
  assert.deepEqual(groupSwimmerRoster("group-a",swimmers,"2026-06-15").map(row=>row.swimmer_id),["swimmer-a","swimmer-b"]);
  assert.equal(groupCoachAssignments("group-a",coaches,"2026-06-15").length,1);
  assert.deepEqual(groupCounts(group,swimmers,coaches,"2026-06-15"),{swimmers:2,coaches:1,available:0});
});

test("group coach names and assignment history have stable labels",()=>{
  const assignments=[coach(),coach({id:"ca2",coach_id:"coach-b"})];
  const coaches:CoachRow[]=[{id:"coach-a",display_name:"Coach A",membership_id:null,archived_at:null,row_version:1},{id:"coach-b",display_name:"Coach B",membership_id:null,archived_at:null,row_version:1}];
  assert.deepEqual(coachNames(assignments,coaches),["Coach A","Coach B"]);
  assert.equal(groupAssignmentStatus(swimmer(),"2026-06-15"),"current");
  assert.equal(groupAssignmentStatus(swimmer({valid_from:"2026-07-01"}),"2026-06-15"),"future");
  assert.equal(groupAssignmentStatus(swimmer({valid_until:"2026-06-10"}),"2026-06-15"),"ended");
  assert.equal(groupAssignmentStatus(swimmer({cancelled_at:"2026-06-12"}),"2026-06-15"),"cancelled");
});

test("archiving readiness identifies assignments that are still open",()=>{
  assert.equal(hasOpenSwimmerAssignments("group-a",[swimmer()],"2026-06-15"),true);
  assert.equal(hasOpenSwimmerAssignments("group-a",[swimmer({valid_until:"2026-06-10"})],"2026-06-15"),false);
  assert.equal(hasOpenSwimmerAssignments("group-a",[swimmer({cancelled_at:"2026-06-12"})],"2026-06-15"),false);
});
