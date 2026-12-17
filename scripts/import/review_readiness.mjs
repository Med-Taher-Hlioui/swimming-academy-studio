import { readFileSync, writeFileSync } from "node:fs";
import { dirname, isAbsolute, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { runInNewContext } from "node:vm";

// The same pure assessment functions drive the browser and the private report.
export function readiness(review) {
  const script = readFileSync(new URL("./owner_review.js", import.meta.url), "utf8");
  const context = { structuredClone };
  runInNewContext(script, context);
  return context.SharkReview.summarize(review);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [reviewPath, outputPath] = process.argv.slice(2);
  if (!reviewPath || !outputPath) throw Error("Supply a private review JSON and private output path.");
  const privateRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../../.local-dev");
  const outputRelative = relative(privateRoot, resolve(outputPath));
  if (!outputRelative || outputRelative.startsWith("..") || isAbsolute(outputRelative))
    throw Error("Readiness output must stay inside .local-dev.");
  const review = JSON.parse(readFileSync(reviewPath, "utf8").replace(/^\uFEFF/, ""));
  const report = readiness(review);
  writeFileSync(outputPath, JSON.stringify(report, null, 2), "utf8");
  console.log(JSON.stringify({ ready: report.ready, blocked: report.blocked,
    needsReview: report.needsReview, sourceRows: report.sourceRows, evidence: report.sourcePaymentEvidence }));
}
