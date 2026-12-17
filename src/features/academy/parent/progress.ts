// Phase 10 Parent progress: pure rules for improvements in plain French, achieved skills and the home summary.
// Inputs are rows the parent can already read (published times, achieved skills); nothing here widens access.
import { eventLabel, formatSwimTime, strokes, strongestStroke, type BestTime } from "../performance/rules";

export interface PublishedTime { id: string; event_code: string; pool_length: number; time_hundredths: number; swum_on: string }
export type Improvement =
  | { kind: "improved"; key: string; eventCode: string; pool: number; delta: number; best: number; since: string; sentence: string }
  | { kind: "first"; key: string; eventCode: string; pool: number; best: number; since: string; sentence: string };

/** Smallest gain worth a sentence: 0.1 s. */
export const minimumGain = 10;

/** 3650 → "36,50 s"; 6532 → "1:05,32". French decimal comma. */
export function frenchTime(hundredths: number) {
  const text = formatSwimTime(hundredths).replace(".", ",");
  return hundredths < 6000 ? `${text} s` : text;
}
/** 120 → "1,2 s"; 125 → "1,25 s"; 6100 → "1:01,00". */
export function frenchGain(hundredths: number) {
  if (hundredths >= 6000) return frenchTime(hundredths);
  return `${new Intl.NumberFormat("fr-FR", { minimumFractionDigits: 1, maximumFractionDigits: 2 }).format(hundredths / 100)} s`;
}
/** "depuis octobre", or "depuis octobre 2025" when the month is not in the current year. */
export function sinceMonth(day: string, today: string) {
  const date = new Date(day.slice(0, 7) + "-01T12:00:00Z");
  const month = new Intl.DateTimeFormat("fr-FR", { month: "long", timeZone: "UTC" }).format(date);
  return day.slice(0, 4) === today.slice(0, 4) ? `depuis ${month}` : `depuis ${month} ${day.slice(0, 4)}`;
}
const eventText = (code: string, pool: number) => `${eventLabel(code)} (bassin de ${pool} m)`;

/**
 * Per event and pool: compare the current best with the first published time (decision A).
 * Gains under 0.1 s and slower times give no "improved" sentence; a single time gives a "first" sentence.
 */
export function improvements(times: readonly PublishedTime[], today: string): Improvement[] {
  const groups = new Map<string, PublishedTime[]>();
  for (const time of times) groups.set(`${time.event_code}|${time.pool_length}`, [...(groups.get(`${time.event_code}|${time.pool_length}`) ?? []), time]);
  const result: Improvement[] = [];
  for (const [key, list] of groups) {
    const sorted = [...list].sort((a, b) => a.swum_on.localeCompare(b.swum_on) || b.time_hundredths - a.time_hundredths || a.id.localeCompare(b.id));
    const first = sorted[0], best = Math.min(...sorted.map(item => item.time_hundredths));
    const { event_code: eventCode, pool_length: pool } = first;
    if (sorted.length === 1) {
      result.push({ kind: "first", key, eventCode, pool, best, since: first.swum_on,
        sentence: `Premier temps partagé sur le ${eventText(eventCode, pool)} : ${frenchTime(best)}` });
      continue;
    }
    const delta = first.time_hundredths - best;
    if (delta >= minimumGain)
      result.push({ kind: "improved", key, eventCode, pool, delta, best, since: first.swum_on,
        sentence: `−${frenchGain(delta)} sur le ${eventText(eventCode, pool)} ${sinceMonth(first.swum_on, today)}` });
  }
  return result.sort((a, b) => (a.kind === b.kind ? 0 : a.kind === "improved" ? -1 : 1)
    || (a.kind === "improved" && b.kind === "improved" ? b.delta - a.delta : 0) || a.key.localeCompare(b.key));
}

export interface AchievedSkill { skill_code: string; achieved_on: string | null }
export interface CatalogueSkill { code: string; level: string; label: string; sort_order: number }
export const levelTitles: Record<string, string> = { beginner: "Débutant", developing: "Intermédiaire", advanced: "Avancé" };
/** Achieved skills grouped by level, in catalogue order; unknown codes are ignored. */
export function achievedByLevel(skills: readonly AchievedSkill[], catalogue: readonly CatalogueSkill[]) {
  const levels = new Map<string, { label: string; achievedOn: string | null }[]>();
  for (const item of [...catalogue].sort((a, b) => a.sort_order - b.sort_order)) {
    const skill = skills.find(row => row.skill_code === item.code);
    if (!skill) continue;
    levels.set(item.level, [...(levels.get(item.level) ?? []), { label: item.label, achievedOn: skill.achieved_on }]);
  }
  return [...levels.entries()].map(([level, items]) => ({ level, title: levelTitles[level] ?? level, items }));
}

/** One-line home summary: best improvement (or first time), achieved skills, strongest stroke. */
export function progressSummary(times: readonly PublishedTime[], bestTimes: readonly BestTime[], achieved: number, today: string) {
  const top = improvements(times, today)[0] ?? null;
  const stroke = strongestStroke(bestTimes).strongest;
  return { headline: top?.sentence ?? null, achieved, strongest: stroke ? strokes[stroke.stroke] : null, hasData: times.length > 0 || achieved > 0 };
}
