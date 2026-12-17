// Phase 8 performance model: shared, pure rules (no server or database imports).
// Stroke codes and French labels match ESS Digital.

export const strokes = { NL: "Nage libre", DOS: "Dos", BR: "Brasse", PAP: "Papillon", "4N": "4 Nages" } as const;
export type Stroke = keyof typeof strokes;
/** Strokes compared for "strongest stroke". 4 Nages has points but is not a stroke. */
export const comparedStrokes = ["NL", "DOS", "BR", "PAP"] as const;

const distances: Record<Stroke, readonly number[]> = {
  NL: [25, 50, 100, 200, 400, 800, 1500], DOS: [25, 50, 100, 200], BR: [25, 50, 100, 200], PAP: [25, 50, 100, 200], "4N": [100, 200, 400],
};
/** Same list as public.swim_events. */
export const swimEvents = (Object.keys(distances) as Stroke[]).flatMap(stroke =>
  distances[stroke].map(distance => ({ code: `${stroke}-${distance}`, stroke, distance, shortCourseOnly: stroke === "4N" && distance === 100 })));
export const eventCodes = swimEvents.map(event => event.code);
export const eventLabel = (code: string) => {
  const event = swimEvents.find(item => item.code === code);
  return event ? `${event.distance} m ${strokes[event.stroke].toLocaleLowerCase("fr")}` : code;
};

export const poolLengths = [25, 50] as const;
export const resultContexts = ["training", "time_trial", "competition"] as const;
export type ResultContext = (typeof resultContexts)[number];
export const contextLabels: Record<ResultContext, string> = { training: "Entraînement", time_trial: "Chrono", competition: "Compétition" };

export const skillStatuses = ["not_started", "working_on", "achieved"] as const;
export type SkillStatus = (typeof skillStatuses)[number];
export const skillStatusLabels: Record<SkillStatus, string> = { not_started: "Pas commencé", working_on: "En cours", achieved: "Acquis" };

export const seasonCategories = ["POUSSINS", "BENJAMINS", "MINIMES", "CADETS", "JUNIORS", "SENIORS", "NON_DETERMINEE"] as const;
export type SeasonCategory = (typeof seasonCategories)[number];
export const categoryLabels: Record<SeasonCategory, string> = {
  POUSSINS: "Poussins", BENJAMINS: "Benjamins", MINIMES: "Minimes", CADETS: "Cadets", JUNIORS: "Juniors", SENIORS: "Seniors", NON_DETERMINEE: "Non déterminée",
};
/** Season of a date: 1 September to 31 August, written "2026-2027". */
export function seasonOf(day: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new RangeError("Invalid day");
  const year = Number(day.slice(0, 4)), first = Number(day.slice(5, 7)) >= 9 ? year : year - 1;
  return `${first}-${first + 1}`;
}

export const maxHundredths = 359_999;
/**
 * "1:05.32", "65.32", "65,32" or "32.4" → hundredths of a second. Returns null when the text is not a valid time.
 * Seconds must be under 60 when minutes are given; a single fraction digit means tenths.
 */
export function parseSwimTime(text: string): number | null {
  const match = /^\s*(?:(\d{1,2}):)?(\d{1,4})(?:[.,](\d{1,2}))?\s*$/.exec(text);
  if (!match) return null;
  const minutes = match[1] === undefined ? 0 : Number(match[1]);
  const seconds = Number(match[2]);
  if (match[1] !== undefined && (seconds >= 60 || match[2].length > 2)) return null;
  const fraction = match[3] === undefined ? 0 : Number(match[3].padEnd(2, "0"));
  const total = (minutes * 60 + seconds) * 100 + fraction;
  return total >= 1 && total <= maxHundredths ? total : null;
}
/** 6532 → "1:05.32"; 2950 → "29.50". */
export function formatSwimTime(hundredths: number): string {
  const minutes = Math.floor(hundredths / 6000), rest = hundredths % 6000;
  const seconds = Math.floor(rest / 100), fraction = String(rest % 100).padStart(2, "0");
  return minutes ? `${minutes}:${String(seconds).padStart(2, "0")}.${fraction}` : `${seconds}.${fraction}`;
}

/** World Aquatics points: floor(1000 × (base ÷ time)³). Matches private.swim_points. */
export function worldAquaticsPoints(baseHundredths: number, timeHundredths: number): number {
  if (!(baseHundredths > 0) || !(timeHundredths > 0)) throw new RangeError("Times must be positive");
  // Integer arithmetic keeps the floor exact (no floating-point drift at the boundary).
  const base = BigInt(baseHundredths), time = BigInt(timeHundredths);
  return Number((BigInt(1000) * base * base * base) / (time * time * time));
}

export interface BestTime {
  event_code: string; stroke: Stroke; distance: number; pool_length: number; time_hundredths: number;
  swum_on: string; context: ResultContext; result_id: string; points: number | null;
}
export interface StrokeScore { stroke: Stroke; points: number; eventCode: string; poolLength: number }

/**
 * Strongest stroke: for NL, DOS, BR and PAP, the highest points over all distances and pools.
 * Needs points on at least two strokes; ties keep the stroke order NL, DOS, BR, PAP.
 */
export function strongestStroke(bestTimes: readonly BestTime[]) {
  const scores: StrokeScore[] = [];
  for (const stroke of comparedStrokes) {
    const best = bestTimes.filter(item => item.stroke === stroke && item.points !== null)
      .sort((a, b) => (b.points ?? 0) - (a.points ?? 0))[0];
    if (best) scores.push({ stroke, points: best.points!, eventCode: best.event_code, poolLength: best.pool_length });
  }
  const order = (stroke: Stroke) => (comparedStrokes as readonly Stroke[]).indexOf(stroke);
  const ranked = [...scores].sort((a, b) => b.points - a.points || order(a.stroke) - order(b.stroke));
  return {
    strongest: ranked.length >= 2 ? ranked[0] : null,
    ranked,
    timesUsed: bestTimes.filter(item => item.points !== null && item.stroke !== "4N").length,
    message: ranked.length >= 2 ? null : "Pas encore assez de temps",
  };
}
