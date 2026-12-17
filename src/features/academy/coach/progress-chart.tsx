import { formatSwimTime } from "../performance/rules";
import { progressPoints, type ResultPoint } from "./rules";

const W = 320, H = 140;
/** Simple SVG line: oldest on the left, faster times higher; the best time is ringed. */
export function ProgressChart({ results, label }: { results: ResultPoint[]; label: string }) {
  const points = progressPoints(results, W, H);
  if (points.length < 2) return <p className="cw-empty">Il faut au moins deux temps sur cette épreuve pour tracer la progression.</p>;
  const best = points.find(point => point.best)!;
  const path = points.map((point, index) => `${index ? "L" : "M"}${point.x},${point.y}`).join(" ");
  const first = points[0], last = points.at(-1)!;
  return <figure className="cw-chart">
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Progression ${label} : du ${first.swum_on} (${formatSwimTime(first.time_hundredths)}) au ${last.swum_on} (${formatSwimTime(last.time_hundredths)}), meilleur temps ${formatSwimTime(best.time_hundredths)}`}>
      <line x1="16" y1={H - 16} x2={W - 16} y2={H - 16} className="cw-chart-axis"/>
      <path d={path} className="cw-chart-line"/>
      {points.map(point => <circle key={point.swum_on + point.time_hundredths + point.x} cx={point.x} cy={point.y} r={point.best ? 6 : 3.5}
        className={point.best ? "cw-chart-best" : "cw-chart-dot"}><title>{`${point.swum_on} · ${formatSwimTime(point.time_hundredths)}`}</title></circle>)}
    </svg>
    <figcaption>Meilleur temps : <strong>{formatSwimTime(best.time_hundredths)}</strong> le {best.swum_on} · {points.length} temps</figcaption>
  </figure>;
}
