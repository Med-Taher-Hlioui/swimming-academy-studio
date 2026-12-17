import { levels } from "../../backend/validation";
import type { CoachAssignment, CoachRow, GroupRow, SwimmerAssignment } from "../../backend/contracts";
import { assignedOn } from "../management-rules";

export const groupPageSize=25;
export const groupStatuses=["current","archived","all"] as const;
export type GroupStatusFilter=(typeof groupStatuses)[number];

export function groupFilters(input:{q?:string|string[];level?:string|string[];status?:string|string[];page?:string|string[]}) {
  const first=(value:string|string[]|undefined)=>Array.isArray(value)?"":value??"";
  const rawLevel=first(input.level),rawStatus=first(input.status),rawPage=first(input.page);
  return {
    search:first(input.q).trim().slice(0,80),
    level:levels.some(value=>value===rawLevel)?rawLevel:"",
    status:groupStatuses.some(value=>value===rawStatus)?rawStatus as GroupStatusFilter:"current",
    page:/^\d{1,4}$/.test(rawPage)?Number(rawPage):0,
  };
}

export function correctedGroupPage(page:number,total:number,pageSize=groupPageSize) {
  return page>0&&page*pageSize>=total?Math.max(0,Math.ceil(total/pageSize)-1):page;
}

export function groupSwimmerRoster(groupId:string,assignments:readonly SwimmerAssignment[],day:string) {
  return assignments.filter(row=>row.group_id===groupId&&assignedOn(row,day));
}

export function groupCoachAssignments(groupId:string,assignments:readonly CoachAssignment[],day:string) {
  return assignments.filter(row=>row.group_id===groupId&&assignedOn(row,day));
}

export function groupCounts(
  group:GroupRow,
  swimmerAssignments:readonly SwimmerAssignment[],
  coachAssignments:readonly CoachAssignment[],
  day:string,
) {
  const swimmers=new Set(groupSwimmerRoster(group.id,swimmerAssignments,day).map(row=>row.swimmer_id));
  const coaches=groupCoachAssignments(group.id,coachAssignments,day);
  return {swimmers:swimmers.size,coaches:coaches.length,available:Math.max(0,group.capacity-swimmers.size)};
}

export function hasOpenSwimmerAssignments(groupId:string,assignments:readonly SwimmerAssignment[],day:string) {
  return assignments.some(row=>row.group_id===groupId&&!row.cancelled_at&&(!row.valid_until||row.valid_until>day));
}

export function coachNames(rows:readonly CoachAssignment[],coaches:readonly CoachRow[]) {
  return [...new Set(rows.map(row=>row.coach_id))].map(id=>coaches.find(coach=>coach.id===id)?.display_name).filter((name):name is string=>!!name);
}

export function groupAssignmentStatus(row:Pick<SwimmerAssignment,"valid_from"|"valid_until"|"cancelled_at">,day:string) {
  if(row.cancelled_at) return "cancelled" as const;
  if(row.valid_from<=day&&(!row.valid_until||day<row.valid_until)) return "current" as const;
  if(row.valid_from>day) return "future" as const;
  return "ended" as const;
}
