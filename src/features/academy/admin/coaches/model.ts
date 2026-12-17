import type { CoachAssignment, CoachMembership, CoachRow, GroupRow, SwimmerAssignment } from "../../backend/contracts";
import { assignedOn } from "../management-rules";

export const coachPageSize = 25;
export const coachStatuses = ["current", "archived", "all"] as const;
export const coachAccountFilters = ["all", "linked", "unlinked"] as const;
export type CoachStatusFilter = (typeof coachStatuses)[number];
export type CoachAccountFilter = (typeof coachAccountFilters)[number];

export function coachFilters(input: {
  q?: string | string[];
  status?: string | string[];
  account?: string | string[];
  page?: string | string[];
}) {
  const first = (value: string | string[] | undefined) => Array.isArray(value) ? "" : value ?? "";
  const rawStatus = first(input.status);
  const rawAccount = first(input.account);
  const rawPage = first(input.page);
  return {
    search: first(input.q).trim().slice(0, 80),
    status: coachStatuses.some(value => value === rawStatus) ? rawStatus as CoachStatusFilter : "current",
    account: coachAccountFilters.some(value => value === rawAccount) ? rawAccount as CoachAccountFilter : "all",
    page: /^\d{1,4}$/.test(rawPage) ? Number(rawPage) : 0,
  };
}

export function correctedCoachPage(page: number, total: number, pageSize = coachPageSize) {
  return page > 0 && page * pageSize >= total ? Math.max(0, Math.ceil(total / pageSize) - 1) : page;
}

export function coachAccountLabel(coach: CoachRow, memberships: readonly CoachMembership[]) {
  if (!coach.membership_id) return "Aucun compte associé à cette fiche";
  const membership = memberships.find(row => row.id === coach.membership_id);
  if (!membership) return "Association de compte indisponible";
  return membership.status === "active"
    ? "Compte associé · adhésion active (connexion non testée)"
    : "Compte associé · adhésion révoquée";
}

export function currentCoachGroupIds(coachId: string, assignments: readonly CoachAssignment[], day: string) {
  return new Set(assignments.filter(row => row.coach_id === coachId && assignedOn(row, day)).map(row => row.group_id));
}

export function coachOperationalCounts(
  coachId: string,
  assignments: readonly CoachAssignment[],
  swimmerAssignments: readonly SwimmerAssignment[],
  day: string,
) {
  const groups = currentCoachGroupIds(coachId, assignments, day);
  const swimmers = new Set(swimmerAssignments.filter(row => groups.has(row.group_id) && assignedOn(row, day)).map(row => row.swimmer_id));
  return { groups: groups.size, swimmers: swimmers.size };
}

export function duplicateCoachName(name: string, coaches: readonly CoachRow[], selectedId?: string) {
  const normalized = name.trim().replace(/\s+/g, " ").toLocaleLowerCase("fr-TN");
  return !!normalized && coaches.some(coach => coach.id !== selectedId && coach.display_name.trim().replace(/\s+/g, " ").toLocaleLowerCase("fr-TN") === normalized);
}

export function groupRoster(
  group: GroupRow,
  assignments: readonly SwimmerAssignment[],
  day: string,
) {
  return assignments.filter(row => row.group_id === group.id && assignedOn(row, day));
}
