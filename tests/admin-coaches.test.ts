import assert from "node:assert/strict";
import { test } from "node:test";
import type { CoachAssignment, CoachMembership, CoachRow, GroupRow, SwimmerAssignment } from "../src/features/academy/backend/contracts";
import {
  coachAccountLabel, coachFilters, coachOperationalCounts, coachPageSize, correctedCoachPage, duplicateCoachName,
  groupRoster,
} from "../src/features/academy/admin/coaches/model";

const coach=(id:string,name:string,membership_id:string|null=null):CoachRow=>({id,display_name:name,membership_id,archived_at:null,row_version:1});
const assignment=(overrides:Partial<CoachAssignment>={}):CoachAssignment=>({id:"assignment",row_version:1,group_id:"group-a",coach_id:"coach-a",valid_from:"2026-06-01",valid_until:null,cancelled_at:null,is_primary:true,...overrides});
const swimmerAssignment=(overrides:Partial<SwimmerAssignment>={}):SwimmerAssignment=>({id:"swimmer-assignment",row_version:1,group_id:"group-a",swimmer_id:"swimmer-a",valid_from:"2026-06-01",valid_until:null,cancelled_at:null,...overrides});

test("coach directory normalizes search, archive/account filters and 25-row pagination",()=>{
  assert.equal(coachPageSize,25);
  assert.deepEqual(coachFilters({q:"  Coach Mehdi ",status:"archived",account:"unlinked",page:"3"}),{search:"Coach Mehdi",status:"archived",account:"unlinked",page:3});
  assert.deepEqual(coachFilters({q:["private","other"],status:"bad",account:"bad",page:"-1"}),{search:"",status:"current",account:"all",page:0});
  assert.equal(coachFilters({q:"x".repeat(100)}).search.length,80);
  assert.equal(correctedCoachPage(3,51),2);
  assert.equal(correctedCoachPage(0,0),0);
});

test("coach account labels distinguish unassociated, active and revoked memberships without claiming login works",()=>{
  const linked=coach("coach-a","Synthetic coach","membership-a");
  assert.equal(coachAccountLabel(coach("coach-b","No account"),[]),"Aucun compte associé à cette fiche");
  assert.equal(coachAccountLabel(linked,[{id:"membership-a",status:"active"} as CoachMembership]),"Compte associé · adhésion active (connexion non testée)");
  assert.equal(coachAccountLabel(linked,[{id:"membership-a",status:"revoked"} as CoachMembership]),"Compte associé · adhésion révoquée");
  assert.equal(coachAccountLabel(linked,[]),"Association de compte indisponible");
});

test("coach rosters derive unique swimmers through current group assignments only",()=>{
  const coaches=[assignment(),assignment({id:"assignment-b",group_id:"group-b"}),assignment({id:"old",group_id:"group-old",valid_until:"2026-06-10"}),assignment({id:"cancelled",group_id:"group-c",cancelled_at:"2026-06-12"})];
  const swimmers=[swimmerAssignment(),swimmerAssignment({id:"swimmer-b",group_id:"group-b",swimmer_id:"swimmer-b"}),swimmerAssignment({id:"past",group_id:"group-a",swimmer_id:"swimmer-past",valid_until:"2026-06-10"}),swimmerAssignment({id:"future",group_id:"group-b",swimmer_id:"swimmer-future",valid_from:"2026-07-01"})];
  assert.deepEqual(coachOperationalCounts("coach-a",coaches,swimmers,"2026-06-15"),{groups:2,swimmers:2});
  const group:GroupRow={id:"group-a",name:"Synthetic group",level:"beginner",capacity:10,schedule_label:null,archived_at:null,row_version:1};
  assert.deepEqual(groupRoster(group,swimmers,"2026-06-15").map(row=>row.swimmer_id),["swimmer-a"]);
});

test("repeated coach names are flagged for review but remain valid distinct records",()=>{
  const rows=[coach("coach-a","  Coach Mehdi "),coach("coach-b","coach   mehdi")];
  assert.equal(duplicateCoachName(rows[0].display_name,rows,rows[0].id),true);
  assert.equal(duplicateCoachName(rows[0].display_name,rows,rows[1].id),true);
  assert.equal(duplicateCoachName("Different person",rows),false);
});
