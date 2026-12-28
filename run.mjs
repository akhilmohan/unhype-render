// The unhype renderer. Pulls render jobs from the engine, draws each one with HyperFrames, uploads the files.
// Needs ENGINE_URL. On GitHub Actions it signs in with GitHub's own workflow token (no stored secret);
// on a laptop, set RENDER_KEY instead.
import { buildJob } from "./build.mjs";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const ENGINE = (process.env.ENGINE_URL || "").replace(/\/$/, "");
const KEY = process.env.RENDER_KEY || "";
const OIDC_URL = process.env.ACTIONS_ID_TOKEN_REQUEST_URL, OIDC_TOKEN = process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN;
if (!/^https:\/\//.test(ENGINE) || !(KEY || (OIDC_URL && OIDC_TOKEN))) { console.error("Set ENGINE_URL (https), and RENDER_KEY when not on GitHub Actions."); process.exit(1); }
const MUSIC_DIR = path.join(path.dirname(new URL(import.meta.url).pathname), "music");
function pickTrack(id) {
  const tracks = fs.readdirSync(MUSIC_DIR).filter(f => f.endsWith(".m4a")).sort();
  let h = 0; for (const c of String(id)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return path.join(MUSIC_DIR, tracks[h % tracks.length]);
}
let cached = null, cachedAt = 0;
async function bearer() {
  if (KEY) return KEY;
  if (cached && Date.now() - cachedAt < 120e3) return cached;
  const r = await fetch(OIDC_URL + "&audience=unhype-render", { headers: { authorization: "Bearer " + OIDC_TOKEN } });
  if (!r.ok) throw new Error("could not get GitHub's workflow token: " + r.status);
  cached = (await r.json()).value; cachedAt = Date.now();
  return cached;
}
const HF = ["--yes", "hyperframes@0.10.79"];
const GSAP = path.resolve("node_modules/gsap/dist/gsap.min.js");

async function api(p, opts = {}, tries = 3) {
  let r;
  try { r = await fetch(ENGINE + p, { ...opts, headers: { authorization: "Bearer " + await bearer(), ...(opts.headers || {}) } }); }
  catch (e) { if (tries > 1) { await new Promise(ok => setTimeout(ok, 2000)); return api(p, opts, tries - 1); } throw e; }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`${p}: ${j.error || r.status}`);
  return j;
}
function project(dir, html) {
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "index.html"), html);
  fs.copyFileSync(GSAP, path.join(dir, "gsap.min.js"));
}
const npx = (args, cwd) => execFileSync("npx", [...HF, ...args], { cwd, stdio: ["ignore", "inherit", "inherit"], env: { ...process.env, HYPERFRAMES_SKIP_SKILLS: "1" } });

async function renderOne(job) {
  const work = path.resolve("out", job.id.replace(/[^a-z0-9-]/gi, "_"));
  fs.rmSync(work, { recursive: true, force: true });
  const { slides, slidesHtml, reelHtml } = buildJob(job);
  project(path.join(work, "slides"), slidesHtml);
  project(path.join(work, "reel"), reelHtml);
  // Carousel slides: one PNG per slide, then JPG (Instagram takes JPG only).
  const at = slides.map((_, i) => (i + 0.5).toFixed(1)).join(",");
  npx(["snapshot", "--at", at, "--out", path.join(work, "png")], path.join(work, "slides"));
  // HyperFrames also adds an end-of-timeline frame; keep only the frames asked for, in order.
  const want = slides.map((_, i) => (i + 0.5).toFixed(1));
  const byTime = Object.fromEntries(fs.readdirSync(path.join(work, "png")).map(f => [f.match(/-at-([\d.]+)s\.png$/)?.[1], f]).filter(([t]) => t));
  const pngs = want.map(t => byTime[t] || byTime[String(parseFloat(t))]).filter(Boolean);
  if (pngs.length !== slides.length) throw new Error(`expected ${slides.length} frames, got ${pngs.length}`);
  const files = [];
  pngs.forEach((f, i) => {
    const name = `slide-${String(i + 1).padStart(2, "0")}.jpg`;
    execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", path.join(work, "png", f), "-q:v", "2", path.join(work, name)]);
    files.push(name);
  });
  // A tall cover picture for the reel (its first slide, 1 s in), set as the reel's cover on Instagram and Facebook.
  npx(["snapshot", "--at", "1.0", "--out", path.join(work, "cover")], path.join(work, "reel"));
  const coverPng = fs.readdirSync(path.join(work, "cover")).filter(f => /-at-1(\.0)?s\.png$/.test(f))[0];
  if (coverPng) {
    execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", path.join(work, "cover", coverPng), "-q:v", "2", path.join(work, "cover.jpg")]);
    files.push("cover.jpg");
  }
  // The reel, with one of our own calm background tracks (music/), picked by the job id so reels take turns.
  npx(["render", "-o", path.join(work, "raw.mp4")], path.join(work, "reel"));
  const secs = parseFloat(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", path.join(work, "raw.mp4")]).toString()) || 30;
  const track = pickTrack(job.id);
  const fadeAt = Math.max(0, secs - 2).toFixed(2);
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", path.join(work, "raw.mp4"), "-stream_loop", "-1", "-i", track,
    "-filter_complex", `[1:a]aresample=48000,volume=0.9,afade=t=in:d=1,afade=t=out:st=${fadeAt}:d=2[a]`, "-map", "0:v", "-map", "[a]", "-t", secs.toFixed(2),
    "-c:v", "libx264", "-pix_fmt", "yuv420p", "-preset", "medium", "-crf", "20", "-c:a", "aac", "-b:a", "128k", "-ar", "48000", "-movflags", "+faststart", path.join(work, "reel.mp4")]);
  files.push("reel.mp4");
  for (const name of files) {
    const body = fs.readFileSync(path.join(work, name));
    await api(`/render/file?job=${encodeURIComponent(job.id)}&name=${name}`, { method: "PUT", body, headers: { "content-type": name.endsWith(".mp4") ? "video/mp4" : "image/jpeg" } });
  }
  await api("/render/done", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ job: job.id, files }) });
  console.log("done", job.id, files.length, "files");
}

const { jobs } = await api("/render/jobs?limit=" + (process.env.LIMIT || 10));
console.log(jobs.length, "jobs");
for (const job of jobs) {
  try { await renderOne(job); }
  catch (e) {
    console.error("failed", job.id, e.message);
    await api("/render/done", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ job: job.id, error: String(e.message).slice(0, 280) }) }).catch(() => {});
  }
}
