// The unhype renderer. Pulls render jobs from the engine, draws each one with HyperFrames, uploads the files.
// Needs ENGINE_URL. On GitHub Actions it signs in with GitHub's own workflow token (no stored secret);
// on a laptop, set RENDER_KEY instead.
import { buildJob, narration, reelSlidesFor, SECS } from "./build.mjs";
import { punchReel, punchNarration } from "./punch.mjs";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const ENGINE = (process.env.ENGINE_URL || "").replace(/\/$/, "");
const KEY = process.env.RENDER_KEY || "";
const OIDC_URL = process.env.ACTIONS_ID_TOKEN_REQUEST_URL, OIDC_TOKEN = process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN;
if (!/^https:\/\//.test(ENGINE) || !(KEY || (OIDC_URL && OIDC_TOKEN))) { console.error("Set ENGINE_URL (https), and RENDER_KEY when not on GitHub Actions."); process.exit(1); }
const MUSIC_DIR = path.join(path.dirname(new URL(import.meta.url).pathname), "music");
function pickTrack(id, sub = "") {
  const dir = path.join(MUSIC_DIR, sub), tracks = fs.readdirSync(dir).filter(f => f.endsWith(".m4a")).sort();
  let h = 0; for (const c of String(id)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return path.join(dir, tracks[h % tracks.length]);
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

// Voices: Kokoro for English, the IIT Madras HQ voices for Malayalam. The engine says which genders are switched on
// for the region (job.data.voice); one is picked at random per reel. Any failure means a reel with music only.
const VOICE_DIR = process.env.VOICE_DIR || "";
const VOICE_LANGS = { English: "", Malayalam: "Voice: IIT Madras TTS (CC BY 4.0)" };
async function speakReel(job, work) {
  const d = job.data, v = d.voice || {};
  const genders = ["male", "female"].filter(g => v[g]);
  if (!VOICE_DIR || !fs.existsSync(path.join(VOICE_DIR, "READY")) || !genders.length || !(d.lang in VOICE_LANGS)) return null;
  const gender = genders[Math.floor(Math.random() * genders.length)];
  try {
    const slides = reelSlidesFor(job), lines = narration(slides, d);
    const dir = path.join(work, "voice"); fs.mkdirSync(dir, { recursive: true });
    const segs = lines.map((text, i) => ({ id: "s" + i, text })).filter(x => x.text);
    fs.writeFileSync(path.join(dir, "segments.json"), JSON.stringify(segs));
    const out = execFileSync(path.join(VOICE_DIR, "py", "bin", "python"), [path.resolve("voice/tts.py"), "--lang", d.lang, "--gender", gender,
      "--segments", path.join(dir, "segments.json"), "--out", dir, "--iitm", path.join(VOICE_DIR, "iitm"), "--kokoro", path.join(VOICE_DIR, "kokoro")],
      { env: { ...process.env, PYTHONPATH: path.resolve("voice/stubs") }, stdio: ["ignore", "pipe", "inherit"], timeout: 15 * 60e3 }).toString().trim().split("\n").pop();
    const len = JSON.parse(out);
    // Each slide: a short pause, its line, then a beat before the next slide. Silent slides keep their usual time.
    const LEAD = 0.45, TAIL = 0.6;
    const secs = slides.map((sl, i) => (len["s" + i] ? Math.max(SECS[sl.kind] || 4, LEAD + len["s" + i] + TAIL) : SECS[sl.kind] || 2.5));
    // One voice track that lines up with the slides.
    const parts = [], inputs = [];
    slides.forEach((sl, i) => {
      if (len["s" + i]) { inputs.push("-i", path.join(dir, `s${i}.wav`)); parts.push({ i, n: inputs.length / 2 - 1 }); }
    });
    const starts = secs.map((_, i) => secs.slice(0, i).reduce((a, b) => a + b, 0));
    const filters = parts.map(p => `[${p.n}:a]aresample=48000,adelay=${Math.round((starts[p.i] + LEAD) * 1000)}:all=1[d${p.n}]`).join(";");
    const track = path.join(dir, "voice.wav");
    execFileSync("ffmpeg", ["-y", "-loglevel", "error", ...inputs, "-filter_complex", `${filters};${parts.map(p => `[d${p.n}]`).join("")}amix=inputs=${parts.length}:duration=longest:normalize=0[v]`,
      "-map", "[v]", "-ac", "1", "-ar", "48000", track]);
    console.log("voice", job.id, d.lang, gender, secs.reduce((a, b) => a + b, 0).toFixed(1) + "s");
    return { secs, track, credit: VOICE_LANGS[d.lang] };
  } catch (e) {
    console.error("voice failed, music only:", job.id, String(e.message || e).slice(0, 300));
    return null;
  }
}

// Explainers in the punch look are spoken (Kokoro's American voice for English); news reels in that look stay silent.
// Each card stays up until its line is said, and one voice track is laid over the whole reel.
async function speakPunch(job, work) {
  const d = job.data, v = d.voice || {};
  if (job.template !== "explainer" || !VOICE_DIR || !fs.existsSync(path.join(VOICE_DIR, "READY")) || !(v.female || v.male) || !(d.lang in VOICE_LANGS)) return null;
  const gender = v.female ? "female" : "male";
  try {
    const lines = punchNarration(job), base = punchReel(job).durs;
    if (lines.length !== base.length) throw new Error(`narration has ${lines.length} lines for ${base.length} cards`);
    const dir = path.join(work, "voice"); fs.mkdirSync(dir, { recursive: true });
    const segs = lines.map((text, i) => ({ id: "s" + i, text: String(text || "").trim() })).filter(x => x.text);
    fs.writeFileSync(path.join(dir, "segments.json"), JSON.stringify(segs));
    const out = execFileSync(path.join(VOICE_DIR, "py", "bin", "python"), [path.resolve("voice/tts.py"), "--lang", d.lang, "--gender", gender,
      "--segments", path.join(dir, "segments.json"), "--out", dir, "--iitm", path.join(VOICE_DIR, "iitm"), "--kokoro", path.join(VOICE_DIR, "kokoro")],
      { env: { ...process.env, PYTHONPATH: path.resolve("voice/stubs") }, stdio: ["ignore", "pipe", "inherit"], timeout: 15 * 60e3 }).toString().trim().split("\n").pop();
    const len = JSON.parse(out), LEAD = 0.35, TAIL = 0.5;
    const durs = base.map((b, i) => len["s" + i] ? +Math.max(b, LEAD + len["s" + i] + TAIL).toFixed(2) : b);
    const starts = durs.map((_, i) => durs.slice(0, i).reduce((a, b) => a + b, 0));
    const parts = [], inputs = [];
    durs.forEach((_, i) => { if (len["s" + i]) { inputs.push("-i", path.join(dir, `s${i}.wav`)); parts.push({ i, n: inputs.length / 2 - 1 }); } });
    const filters = parts.map(p => `[${p.n}:a]aresample=48000,adelay=${Math.round((starts[p.i] + LEAD) * 1000)}:all=1[d${p.n}]`).join(";");
    const track = path.join(dir, "voice.wav");
    execFileSync("ffmpeg", ["-y", "-loglevel", "error", ...inputs, "-filter_complex", `${filters};${parts.map(p => `[d${p.n}]`).join("")}amix=inputs=${parts.length}:duration=longest:normalize=0[v]`,
      "-map", "[v]", "-ac", "1", "-ar", "48000", track]);
    console.log("voice", job.id, d.lang, gender, durs.reduce((a, b) => a + b, 0).toFixed(1) + "s");
    return { durs, track, credit: VOICE_LANGS[d.lang] };
  } catch (e) {
    console.error("voice failed, music only:", job.id, String(e.message || e).slice(0, 300));
    return null;
  }
}

// A long video is drawn in parts of about a minute, each cut at a card change, then joined without re-encoding.
// Each part is its own short render, so a long video never needs one huge render and can be followed part by part.
function renderInParts(pr, work, size = 60) {
  const starts = pr.durs.map((_, i) => pr.durs.slice(0, i).reduce((a, b) => a + b, 0)), cuts = [0];
  for (const s of starts) if (s - cuts[cuts.length - 1] >= size) cuts.push(s);
  cuts.push(pr.total);
  const fr = x => (Math.round(x * 30) / 30).toFixed(3), parts = [];
  for (let i = 0; i < cuts.length - 1; i++) {
    const out = path.join(work, `part-${String(i).padStart(3, "0")}.mp4`);
    npx(["render", "--start", fr(cuts[i]), "--end", fr(cuts[i + 1]), "-o", out], path.join(work, "reel"));
    parts.push(out); console.log("part", i + 1, "of", cuts.length - 1);
  }
  fs.writeFileSync(path.join(work, "parts.txt"), parts.map(p => `file '${p}'`).join("\n"));
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", path.join(work, "parts.txt"), "-c", "copy", path.join(work, "raw.mp4")]);
}

async function renderOne(job) {
  const work = path.resolve("out", job.id.replace(/[^a-z0-9-]/gi, "_"));
  fs.rmSync(work, { recursive: true, force: true });
  // The voiceover: spoken per reel slide, and each slide stays up as long as its line takes.
  // The punch look has no voice: bold moving text over an upbeat bed (punch.mjs). Carousel slides stay as they are.
  const punch = job.data?.look === "punch";
  const voice = punch ? await speakPunch(job, work) : await speakReel(job, work);
  const built = buildJob(job, undefined, voice?.secs, voice?.credit), { slides, slidesHtml } = built;
  const pr = punch ? punchReel(voice?.durs ? { ...job, data: { ...job.data, durs: voice.durs } } : job) : null, reelHtml = pr ? pr.html : built.reelHtml;
  const long = job.data?.format === "long";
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
  if (long && pr && pr.total > 150) renderInParts(pr, work); else npx(["render", "-o", path.join(work, "raw.mp4")], path.join(work, "reel"));
  const secs = parseFloat(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", path.join(work, "raw.mp4")]).toString()) || 30;
  const track = punch ? pickTrack(job.id, "upbeat") : pickTrack(job.id);
  const fadeAt = Math.max(0, secs - 2).toFixed(2);
  // With a voice, the music sits low under it; the voice is brought to a normal loudness.
  const mix = voice
    ? ["-i", voice.track, "-filter_complex", `[1:a]aresample=48000,volume=0.16,afade=t=in:d=1,afade=t=out:st=${fadeAt}:d=2[m];[2:a]aresample=48000,loudnorm=I=-16:TP=-1.5:LRA=11[v];[m][v]amix=inputs=2:duration=first:normalize=0[a]`]
    : ["-filter_complex", `[1:a]aresample=48000,volume=${punch ? 0.85 : 0.9},afade=t=in:d=${punch ? 0.05 : 1},afade=t=out:st=${fadeAt}:d=2[a]`];
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", path.join(work, "raw.mp4"), "-stream_loop", "-1", "-i", track,
    ...mix, "-map", "0:v", "-map", "[a]", "-t", secs.toFixed(2),
    "-c:v", "libx264", "-pix_fmt", "yuv420p", "-preset", "medium", ...(long ? ["-crf", "23", "-maxrate", "1100k", "-bufsize", "2200k"] : ["-crf", "20"]), "-c:a", "aac", "-b:a", "128k", "-ar", "48000", "-movflags", "+faststart", path.join(work, "reel.mp4")]);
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
