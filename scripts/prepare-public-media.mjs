/* Local-only production derivative builder. Requires existing FFmpeg decoder/encoder paths.
 * node scripts/prepare-public-media.mjs <decoder.exe> <encoder.exe>
 * Sources resolve only through the ignored audit manifest. Originals are read-only.
 */
import fs from "node:fs/promises";
import crypto from "node:crypto";
import { spawn } from "node:child_process";
import sharp from "sharp";

const [decoder, encoder] = process.argv.slice(2);
if (!decoder || !encoder) throw new Error("Supply installed FFmpeg decoder and encoder executable paths.");
const audit = JSON.parse(await fs.readFile(".local-dev/media-audit/media-manifest.json", "utf8"));
const sourceById = new Map(audit.assets.map(asset => [asset.id, asset]));
const approval = { status: "approved", declaredBy: "academy_owner", date: "2026-11-09" };
const library = { photos: {}, videos: {} };
const measurements = { photos: [], videos: [] };

function run(executable, args) {
  return new Promise((resolve, reject) => {
    const process = spawn(executable, args, { windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
    let error = "";
    process.stderr.on("data", data => { error += data; });
    process.on("error", reject);
    process.on("close", code => code === 0 ? resolve(error) : reject(new Error(error || `Process exited ${code}`)));
  });
}

async function verifiedSource(id) {
  const asset = sourceById.get(id);
  if (!asset || asset.publicationStatus !== "approved") throw new Error(`Unapproved or missing source ${id}`);
  const bytes = await fs.readFile(asset.sourcePath);
  if (crypto.createHash("sha256").update(bytes).digest("hex") !== asset.sha256) throw new Error(`Source hash changed for ${id}`);
  return asset;
}

for (const directory of ["photos", "videos", "posters"]) await fs.mkdir(`public/media/${directory}`, { recursive: true });
await fs.mkdir(".local-dev/media-integration-review", { recursive: true });
const photoSelections = [
  ["hero", "P025", "hero-swimming-lesson", "hero", "Un encadrant et des élèves avec du matériel de flottaison dans la piscine.", "55% 62%"],
  ["technique", "P031", "program-swimming-technique", "programs", "Un encadrant montre une position des bras à un groupe de nageurs.", "50% 62%"],
  ["group", "P027", "program-group-coaching", "programs", "Un encadrant accompagne plusieurs élèves près du bord de la piscine.", "50% 65%"],
  ["story", "P015", "academy-personal-coaching", "story", "Échange entre un encadrant et un élève au bord de la piscine.", "50% 55%"],
  ["trial", "P035", "trial-swimming-session", "trial", "Un encadrant échange avec un petit groupe au bord de l’eau.", "50% 65%"],
  ["location", "P040", "location-indoor-pool", "contact", "Vue d’ensemble d’une séance de natation dans une piscine intérieure.", "50% 60%"],
];
for (const [key, id, name, section, alt, focalPoint] of photoSelections) {
  const source = await verifiedSource(id);
  const variants = [];
  for (const width of [320, 480, 640, 960]) {
    const url = `/media/photos/${name}-${width}.webp`;
    const output = await sharp(source.sourcePath).rotate().resize({ width, withoutEnlargement: true }).webp({ quality: 82, effort: 5 }).toFile(`public${url}`);
    variants.push({ url, width: output.width, height: output.height, bytes: output.size });
  }
  const full = variants.at(-1);
  library.photos[key] = { id: name, sourceReviewId: id, section, alt, focalPoint, approval, ...full, variants, fallbackUrl: full.url };
  measurements.photos.push({ id, filename: source.filename, sourceBytes: source.sizeBytes, ...library.photos[key] });
}

function encodeClip(source, start, duration, destination) {
  return new Promise((resolve, reject) => {
    const decode = spawn(decoder, ["-hide_banner", "-loglevel", "error", "-ss", String(start), "-i", source, "-t", String(duration), "-an", "-vf", "fps=30", "-pix_fmt", "yuv420p", "-f", "rawvideo", "pipe:1"], { windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
    const encode = spawn(encoder, ["-hide_banner", "-loglevel", "error", "-f", "rawvideo", "-pixel_format", "yuv420p", "-video_size", "464x832", "-framerate", "30", "-i", "pipe:0", "-an", "-c:v", "libopenh264", "-b:v", "1000k", "-pix_fmt", "yuv420p", "-movflags", "+faststart", "-y", destination], { windowsHide: true, stdio: ["pipe", "ignore", "pipe"] });
    let errors = "";
    let completed = 0;
    let failed = false;
    function fail(error) {
      if (failed) return;
      failed = true;
      decode.kill();
      encode.kill();
      reject(error);
    }
    function closed(code) {
      if (code !== 0) return fail(new Error(errors || `FFmpeg exit ${code}`));
      completed += 1;
      if (completed === 2 && !failed) resolve();
    }
    decode.stdout.pipe(encode.stdin);
    encode.stdin.on("error", fail);
    for (const process of [decode, encode]) {
      process.stderr.on("data", data => { errors += data; });
      process.on("error", fail);
      process.on("close", closed);
    }
  });
}

const videoSelections = [
  ["hero", "V015", "hero-motion-preview", 3, 10, 5, "hero", "Voir un moment de natation", "Un élève nage vers un encadrant.", "hero"],
  ["story", "V012", "academy-story-preview", 2, 10, 6, "story", "Voir un moment d’accompagnement", "Un encadrant guide la position des bras d’un élève au bord de l’eau.", "story"],
];
for (const [key, id, name, start, end, posterTime, section, playLabel, description, fallback] of videoSelections) {
  const source = await verifiedSource(id);
  const url = `/media/videos/${name}.mp4`;
  await encodeClip(source.sourcePath, start, end - start, `public${url}`);
  const posterTemp = `.local-dev/media-integration-review/${name}-poster.png`;
  await run(decoder, ["-hide_banner", "-loglevel", "error", "-ss", String(posterTime), "-i", source.sourcePath, "-frames:v", "1", "-y", posterTemp]);
  const poster = `/media/posters/${name}.webp`;
  const posterInfo = await sharp(posterTemp).webp({ quality: 82 }).toFile(`public${poster}`);
  await run(decoder, ["-hide_banner", "-loglevel", "error", "-i", `public${url}`, "-vf", "fps=4,scale=232:416", "-y", `.local-dev/media-integration-review/${name}-%03d.jpg`]);
  const probe = spawn(decoder, ["-hide_banner", "-i", `public${url}`], { windowsHide: true, stdio: ["ignore", "ignore", "pipe"] });
  let log = "";
  probe.stderr.on("data", data => { log += data; });
  await new Promise((resolve, reject) => { probe.on("close", resolve); probe.on("error", reject); });
  await fs.writeFile(`.local-dev/media-integration-review/${name}-probe.txt`, log);
  if (!log.includes("yuv420p") || !log.includes("464x832") || /Audio:/.test(log)) throw new Error(`Unexpected output format for ${id}`);
  const bytes = (await fs.stat(`public${url}`)).size;
  library.videos[key] = { id: name, sourceReviewId: id, section, url, poster, posterBytes: posterInfo.size, width: 464, height: 832, duration: end - start, bytes, approval, fallbackUrl: library.photos[fallback].url, playLabel, description };
  measurements.videos.push({ id, filename: source.filename, sourceBytes: source.sizeBytes, startSeconds: start, endSeconds: end, posterSourceSeconds: posterTime, fps: 30, codec: "H.264 / OpenH264", pixelFormat: "yuv420p", audio: false, fastStart: true, ...library.videos[key] });
}
await fs.writeFile("src/config/public-media-manifest.json", JSON.stringify(library, null, 2) + "\n");
await fs.writeFile("docs/V0.3.1-MEDIA-ASSETS.json", JSON.stringify(measurements, null, 2) + "\n");
console.log(JSON.stringify(measurements, null, 2));
