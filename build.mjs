// Builds the HTML compositions for one render job. No AI, no network: the job's JSON goes into fixed templates.
// slides.html: 1080x1350 slides, one per second (snapshots at n + 0.5 s become the carousel JPGs).
// reel.html:   1080x1920, the same slides one after another with a soft fade, for Reels, TikTok and Shorts.
const COLORS = { global: "#14213d", kerala: "#1f7a4d", india: "#c2571a", latam: "#8a2c7a", indonesia: "#b3261e" };
const LOCAL = { kerala: "കേരളം" };
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const fit = (t, big, small, limit) => (String(t).length > limit ? small : big);

// Each slide is { kind: "cover" | "story" | "list" | "end", ... }.
export function slidesFor(job) {
  const d = job.data, L = d.labels;
  const tag = `unhype ${LOCAL[d.region] || d.regionName}`;
  if (job.template === "single") return [
    { kind: "cover", tag, title: d.headline, foot: L.swipe, page: "1 / 3" },
    { kind: "story", n: null, headline: d.headline, summary: d.summary, sources: d.sources, label: L.sources, page: "2 / 3" },
    { kind: "end", tag, line: L.more, page: "3 / 3" },
  ];
  if (job.template === "wrap") return [
    { kind: "cover", tag, kicker: d.title, title: d.cover, foot: L.swipe, page: "1 / 2" },
    { kind: "list", title: d.title, items: d.stories.map(s => s.headline), sources: [...new Set(d.stories.flatMap(s => s.sources))], label: L.sources, page: "2 / 2", end: L.more },
  ];
  const n = d.stories.length + 2;
  return [
    { kind: "cover", tag, kicker: d.title, title: d.cover, foot: L.swipe, page: `1 / ${n}` },
    ...d.stories.map((s, i) => ({ kind: "story", n: i + 1, headline: s.headline, summary: s.summary, sources: s.sources, label: L.sources, page: `${i + 2} / ${n}` })),
    { kind: "end", tag, line: L.more, page: `${n} / ${n}` },
  ];
}

function slideHtml(s, color, lang) {
  const ml = lang === "Malayalam";
  if (s.kind === "cover") return `<div class="s cover"><span class="tag" style="background:${color}">${esc(s.tag)}</span>${s.kicker ? `<p class="kicker">${esc(s.kicker)}</p>` : ""}<h1 style="font-size:${fit(s.title, ml ? 76 : 88, ml ? 62 : 70, ml ? 60 : 70)}px">${esc(s.title)}</h1><div class="foot"><span>${esc(s.foot)}</span><span>${esc(s.page)}</span></div></div>`;
  if (s.kind === "story") return `<div class="s calm">${s.n ? `<span class="num" style="background:${color}">${s.n}</span>` : ""}<h2 style="font-size:${fit(s.headline, ml ? 58 : 66, ml ? 48 : 54, ml ? 70 : 80)}px">${esc(s.headline)}</h2><p class="sum" style="font-size:${fit(s.summary, ml ? 40 : 44, ml ? 34 : 38, 170)}px">${esc(s.summary)}</p><div class="foot"><span>${esc(s.label)}: ${esc(s.sources.join(", "))}</span><span>${esc(s.page)}</span></div></div>`;
  if (s.kind === "list") return `<div class="s calm"><h2 style="font-size:52px">${esc(s.title)}</h2><ol class="list">${s.items.map((t, i) => `<li><span class="num sm" style="background:${color}">${i + 1}</span><span style="font-size:${fit(t, ml ? 34 : 38, ml ? 30 : 32, 70)}px">${esc(t)}</span></li>`).join("")}</ol><div class="foot"><span>${esc(s.end)}</span><span>${esc(s.page)}</span></div></div>`;
  return `<div class="s cover end"><span class="mark"></span><p class="brand">unhype</p><p class="line">${esc(s.line)}</p><span class="tag" style="background:${color}">${esc(s.tag)}</span><div class="foot"><span></span><span>${esc(s.page)}</span></div></div>`;
}
const CSS = (w, h) => `*{margin:0;padding:0;box-sizing:border-box}html,body{width:${w}px;height:${h}px;overflow:hidden;background:#f6f4ef}
#root{position:relative;width:${w}px;height:${h}px;font-family:"Noto Sans","Noto Sans Malayalam",sans-serif}
.clip{position:absolute;inset:0}
.s{position:absolute;inset:0;padding:${h > 1500 ? "220px 90px 260px" : "90px 84px"};display:flex;flex-direction:column;gap:34px}
.cover{background:#14213d;color:#f6f4ef}.calm{background:#f6f4ef;color:#1c2026}
.tag{align-self:flex-start;color:#fff;font-size:30px;font-weight:700;padding:8px 22px;border-radius:999px}
.kicker{font-size:36px;font-weight:600;color:#f2b84b}
h1{font-weight:800;line-height:1.25;letter-spacing:-.01em}
h2{font-weight:800;line-height:1.3}
.sum{line-height:1.55;color:#4a515c}
.num{width:64px;height:64px;border-radius:50%;color:#fff;font-size:32px;font-weight:800;display:flex;align-items:center;justify-content:center;flex:none}
.num.sm{width:50px;height:50px;font-size:26px}
.list{list-style:none;display:flex;flex-direction:column;gap:26px}.list li{display:flex;gap:22px;align-items:flex-start;font-weight:600;line-height:1.4}
.foot{margin-top:auto;display:flex;justify-content:space-between;gap:24px;font-size:26px;color:#7a828e}.cover .foot{color:#c9cfdb}
.end{align-items:center;justify-content:center;text-align:center}.end .tag{align-self:center}
.mark{width:120px;height:120px;border-radius:32px;background:#1c2026;display:flex;align-items:center;justify-content:center;border:2px solid #2c3a5c}.mark:after{content:"";width:64px;height:12px;border-radius:6px;background:#c8891c}
.brand{font-size:84px;font-weight:800;letter-spacing:-.02em}.line{font-size:40px;color:#c9cfdb}
.end .foot{position:absolute;left:84px;right:84px;bottom:${h > 1500 ? 260 : 90}px}`;

function composition(slides, d, w, h, per, fade) {
  const color = COLORS[d.region] || "#14213d", total = slides.length * per;
  const clips = slides.map((s, i) => `<div id="s${i}" class="clip" data-start="${i * per}" data-duration="${per}" data-track-index="0">${slideHtml(s, color, d.lang)}</div>`).join("\n");
  const anim = fade ? slides.map((_, i) => `tl.fromTo("#s${i}",{opacity:0},{opacity:1,duration:${fade},ease:"power1.out"},${i * per});`).join("") : "";
  return `<!doctype html><html lang="${d.lang === "Malayalam" ? "ml" : d.lang === "Spanish" ? "es" : d.lang === "Indonesian" ? "id" : "en"}"><head><meta charset="UTF-8"><meta name="viewport" content="width=${w}, height=${h}">
<script src="./gsap.min.js"></script><style>${CSS(w, h)}</style></head><body>
<div id="root" data-composition-id="main" data-start="0" data-duration="${total}" data-width="${w}" data-height="${h}">
${clips}
</div>
<script>window.__timelines=window.__timelines||{};const tl=gsap.timeline({paused:true});${anim}window.__timelines["main"]=tl;tl.seek(0);</script>
</body></html>`;
}
export function buildJob(job) {
  const slides = slidesFor(job);
  return {
    slides,
    slidesHtml: composition(slides, job.data, 1080, 1350, 1, 0),
    reelHtml: composition(slides, job.data, 1080, 1920, job.template === "wrap" ? 7 : 4, 0.4),
  };
}
