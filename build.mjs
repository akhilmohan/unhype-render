// Builds the HTML compositions for one render job. No AI, no network: the job's JSON goes into fixed templates.
// slides.html: 1080x1350 slides, one per second (snapshots at n + 0.5 s become the carousel JPGs).
// reel.html:   1080x1920, for Reels, TikTok and Shorts: opens on the lead headline (the hook, also the cover), then the stories,
//              then a question card that asks for comments, then the end card. Each slide fades in, except the first.
const COLORS = { global: "#14213d", kerala: "#1f7a4d", india: "#c2571a", latam: "#8a2c7a", indonesia: "#b3261e" };
const LOCAL = { kerala: "കേരളം" };
// Cover and end slides are navy. A region colour that is navy too (Global) would vanish there, so those slides use the amber accent instead.
const COVER_BG = "#14213d";
const onDark = c => (c.toLowerCase() === COVER_BG ? "#f2b84b" : c);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
// How a top 5's cover looks: "title" (the lead headline alone), "list", "lead", "date" or "number".
export const COVER_STYLE = "number";
const LOCALE = { English: "en-GB", Malayalam: "ml-IN", Spanish: "es-MX", Indonesian: "id-ID" };
const TZ = { global: "UTC", kerala: "Asia/Kolkata", india: "Asia/Kolkata", latam: "America/Mexico_City", indonesia: "Asia/Jakarta" };
const TO_KNOW = {
  English: { morning: "stories to know this morning", noon: "stories to know this afternoon", night: "stories to know tonight" },
  Malayalam: { morning: "ഈ രാവിലെ അറിയേണ്ട വാർത്തകൾ", noon: "ഈ ഉച്ചയ്ക്ക് അറിയേണ്ട വാർത്തകൾ", night: "ഇന്ന് രാത്രി അറിയേണ്ട വാർത്തകൾ" },
  Spanish: { morning: "noticias para saber esta mañana", noon: "noticias para saber esta tarde", night: "noticias para saber esta noche" },
  Indonesian: { morning: "berita yang perlu diketahui pagi ini", noon: "berita yang perlu diketahui siang ini", night: "berita yang perlu diketahui malam ini" },
};
// Reel labels and the question card's fallback (used when the engine sends no question, or the lead story is sensitive).
const FACTS = { English: "The facts", Malayalam: "വസ്തുതകൾ", Spanish: "Los hechos", Indonesian: "Faktanya" };
const ASK = { English: "Which story should we follow next?", Malayalam: "ഏത് വാർത്തയാണ് ഞങ്ങൾ തുടർന്ന് അറിയിക്കേണ്ടത്?", Spanish: "¿Qué noticia quieres que sigamos?", Indonesian: "Berita mana yang perlu kami ikuti?" };
const HINT = { English: "Tell us in the comments", Malayalam: "കമന്റിൽ പറയൂ", Spanish: "Cuéntanos en los comentarios", Indonesian: "Tulis di kolom komentar" };
// The reel's last card asks viewers to follow, on screen and in the voice.
const FOLLOW = { English: "Follow for news without the hype", Malayalam: "ഹൈപ്പില്ലാത്ത വാർത്തകൾക്കായി ഫോളോ ചെയ്യൂ", Spanish: "Síguenos para noticias sin exageraciones", Indonesian: "Ikuti untuk berita tanpa sensasi" };
const SECS = { cover: 3, story: 4, list: 7, question: 3.5, end: 2.5, point: 5, verdict: 4.5 };
const dayLine = (d) => { try { return new Intl.DateTimeFormat(LOCALE[d.lang] || "en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(d.date + "T12:00:00Z")); } catch { return d.date; } };
// One size for every headline on a cover list, so the list reads evenly: smaller when the headlines are long.
const tocSize = (items, ml) => { const total = items.reduce((n, t) => n + String(t).length, 0); return ml ? (total > 260 ? 34 : 38) : (total > 280 ? 38 : 44); };
const fit = (t, big, small, limit) => (String(t).length > limit ? small : big);

// Each slide is { kind: "cover" | "story" | "list" | "end", ... }.
export function slidesFor(job, coverStyle = COVER_STYLE) {
  const d = job.data, L = d.labels;
  const tag = `unhype ${LOCAL[d.region] || d.regionName}`;
  if (job.template === "single") return [
    { kind: "cover", tag, title: d.headline, foot: L.swipe, page: "1 / 3" },
    { kind: "story", n: null, headline: d.headline, summary: d.summary, sources: d.sources, label: L.sources, page: "2 / 3" },
    { kind: "end", tag, line: L.more, page: "3 / 3" },
  ];
  if (job.template === "explainer" && Array.isArray(d.scenes)) { const pts = explainerPoints(d).slice(0, 8), n = pts.length + 2; return [
    { kind: "cover", tag, kicker: d.pillar || "", title: d.title, foot: L.swipe, page: `1 / ${n}` },
    ...pts.map((x, i) => ({ ...x, page: `${i + 2} / ${n}` })),
    { kind: "end", tag, line: L.more, page: `${n} / ${n}` },
  ]; }
  if (job.template === "explainer") { const pts = explainerPoints(d), n = pts.length + 3; return [
    { kind: "cover", tag, kicker: d.kicker, title: d.title, foot: L.swipe, page: `1 / ${n}` },
    ...pts.map((x, i) => ({ ...x, page: `${i + 2} / ${n}` })),
    { kind: "verdict", label2: d.labels2?.verdict || "", verdict: d.verdict, key: d.verdictKey, reason: d.reason, sources: d.sources, label: L.sources, page: `${n - 1} / ${n}` },
    { kind: "end", tag, line: L.more, page: `${n} / ${n}` },
  ]; }
  if (job.template === "wrap") return [
    { kind: "cover", tag, kicker: d.title, title: d.cover, foot: L.swipe, page: "1 / 2" },
    { kind: "list", title: d.title, items: d.stories.map(s => s.headline), sources: [...new Set(d.stories.flatMap(s => s.sources))], label: L.sources, page: "2 / 2", end: L.more },
  ];
  // A top 5: a number card as the hook, then the big lead with the other headlines, then one slide per story.
  const lead = coverStyle === "number" ? 1 : 0, n = d.stories.length + 2 + lead;
  const cover = { kind: "cover", tag, kicker: d.title, title: d.cover, items: d.stories.map(s => s.headline), day: dayLine(d), toKnow: TO_KNOW[d.lang]?.[d.kind] || "", foot: L.swipe };
  return [
    { ...cover, style: coverStyle, page: `1 / ${n}` },
    ...(lead ? [{ ...cover, style: "lead", page: `2 / ${n}` }] : []),
    ...d.stories.map((s, i) => ({ kind: "story", n: i + 1, headline: s.headline, summary: s.summary, sources: s.sources, label: L.sources, page: `${i + 2 + lead} / ${n}` })),
    { kind: "end", tag, line: L.more, page: `${n} / ${n}` },
  ];
}

// A "hype or real?" explainer: the claim, what the study found, what it doesn't show, then the verdict.
function explainerPoints(d) {
  const L = d.labels, l2 = d.labels2 || {}, base = { kind: "point", sources: d.sources, label: L.sources, page: "" };
  // A story explainer from a script: one point per card (the hook is the cover), the answer last.
  if (Array.isArray(d.scenes)) return d.scenes.slice(1).filter(x => x.t !== "chapter").map(x => ({ ...base, label2: x.lab || "",
    text: x.t === "counter" ? `${Number(x.value).toLocaleString("en-US")} ${x.unit || ""}. ${x.sub || ""}`.trim() : x.t === "bars" ? `${x.note ? x.note + ": " : ""}${(x.items || []).map(b => `${b.label} ${b.show ?? b.value}`).join(", ")}` : x.t === "year" ? `${x.year}: ${x.text}` : x.text || "" }));
  return [
    { ...base, label2: l2.claim || "", text: d.claim },
    ...(d.found || []).map(t => ({ ...base, label2: l2.found || "", text: t })),
    ...(d.limits ? [{ ...base, label2: l2.limits || "", text: d.limits }] : []),
  ];
}

// The reel's own order: hook (lead headline, also the cover), stories, question, end. No swipe hints or page numbers in a video.
export function reelSlidesFor(job) {
  const d = job.data, L = d.labels;
  const tag = `unhype ${LOCAL[d.region] || d.regionName}`;
  const question = { kind: "question", tag, text: d.question || ASK[d.lang] || ASK.English, hint: HINT[d.lang] || HINT.English, foot: "", page: "" };
  const end = { kind: "end", tag, line: L.more, follow: FOLLOW[d.lang] || FOLLOW.English, page: "" };
  if (job.template === "single") return [
    { kind: "cover", tag, title: d.headline, foot: "", page: "" },
    { kind: "story", n: null, headline: d.headline, summary: d.summary, sources: d.sources, label: L.sources, page: "" },
    // With "why it matters" on for the region, a second card says who the story affects, from the engine's line.
    ...(d.why ? [{ kind: "story", n: null, headline: d.headline, summary: d.why, facts: d.whyLabel || "", sources: d.sources, label: L.sources, page: "" }] : []),
    question, end,
  ];
  if (job.template === "explainer") return [
    { kind: "cover", tag, kicker: d.kicker, title: d.title, foot: "", page: "" },
    ...explainerPoints(d),
    { kind: "verdict", label2: d.labels2?.verdict || "", verdict: d.verdict, key: d.verdictKey, reason: d.reason, sources: d.sources, label: L.sources, page: "" },
    question, end,
  ];
  if (job.template === "wrap") return [
    { kind: "cover", tag, kicker: d.title, title: d.cover, foot: "", page: "" },
    { kind: "list", title: d.title, items: d.stories.map(s => s.headline), sources: [...new Set(d.stories.flatMap(s => s.sources))], label: L.sources, page: "", end: "" },
    question, end,
  ];
  const toKnow = TO_KNOW[d.lang]?.[d.kind] || "";
  return [
    // "5 stories to know ..." reads well in English, Spanish and Indonesian; Malayalam puts the number later, so it uses the title.
    { kind: "cover", tag, kicker: toKnow && d.lang !== "Malayalam" ? `${d.stories.length} ${toKnow}` : d.title, title: d.stories[0].headline, foot: "", page: "" },
    // On a reel, a story shows its one-line facts (the engine's "means" line) instead of the longer summary, so it reads in 4 s.
    ...d.stories.map((s, i) => ({ kind: "story", n: i + 1, headline: s.headline, summary: s.means || s.summary, facts: s.means ? d.whyLabel || FACTS[d.lang] || FACTS.English : "", sources: s.sources, label: L.sources, page: "" })),
    question, end,
  ];
}

// What the voice says on each reel slide (empty for the end card). Numbers stay as digits; the voice tools read them.
const SAY_N = { English: ["One", "Two", "Three", "Four", "Five", "Six"], Malayalam: ["ഒന്ന്", "രണ്ട്", "മൂന്ന്", "നാല്", "അഞ്ച്", "ആറ്"] };
const dot = t => (/[.?!।]$/.test(String(t).trim()) ? String(t).trim() : String(t).trim() + ".");
export function narration(slides, d) {
  const n = SAY_N[d.lang] || SAY_N.English;
  return slides.map(s => {
    if (s.kind === "cover") return d.kind === "explainer" ? `${dot(s.kicker)} ${dot(s.title)}` : d.stories && job0(d) ? dot(s.kicker || s.title) : dot(s.title);
    if (s.kind === "point") return dot(s.text);
    if (s.kind === "verdict") return `${dot(s.label2 ? s.label2 + ": " + s.verdict : s.verdict)} ${dot(s.reason)}`;
    if (s.kind === "story") return s.n ? `${n[s.n - 1] || s.n}. ${dot(s.headline)} ${dot(s.summary)}` : dot(s.summary);
    if (s.kind === "list") return s.items.map((t, i) => `${n[i] || i + 1}. ${dot(t)}`).join(" ");
    if (s.kind === "question") return `${s.text} ${dot(s.hint)}`;
    if (s.kind === "end" && s.follow) return dot(s.follow);
    return "";
  });
}
// A top 5 or a wrap (a post with several stories): the cover's voice reads only its kicker, since story 1 follows.
const job0 = d => Array.isArray(d.stories) && d.stories.length > 1;

function slideHtml(s, region, lang) {
  const ml = lang === "Malayalam";
  const color = s.kind === "story" || s.kind === "list" || s.kind === "point" || s.kind === "verdict" ? region : onDark(region);
  // White on amber is hard to read, so an amber tag gets navy text.
  const tagCss = color === region ? `background:${color}` : `background:${color};color:${COVER_BG}`;
  if (s.kind === "cover" && s.style === "lead") return `<div class="s cover"><div class="band" style="background:${color}"></div><span class="tag" style="${tagCss}">${esc(s.tag)}</span><div class="mid"><p class="kicker">${esc(s.kicker)}</p><h1 style="font-size:${fit(s.items[0], ml ? 72 : 82, ml ? 60 : 68, ml ? 60 : 70)}px">${esc(s.items[0])}</h1><span class="rule" style="background:${color}"></span><ol class="toc small" start="2">${s.items.slice(1).map((t, i) => `<li><span class="n2">${i + 2}</span><span>${esc(t)}</span></li>`).join("")}</ol></div><div class="foot"><span>${esc(s.foot)}</span><span>${esc(s.page)}</span></div></div>`;
  if (s.kind === "cover" && s.style === "date") return `<div class="s cover"><div class="band" style="background:${color}"></div><span class="tag" style="${tagCss}">${esc(s.tag)}</span><div class="mid"><p class="day">${esc(s.day)}</p><span class="rule" style="background:${color}"></span><p class="kicker big">${esc(s.kicker)}</p></div><div class="foot"><span>${esc(s.foot)}</span><span>${esc(s.page)}</span></div></div>`;
  if (s.kind === "cover" && s.style === "number") return `<div class="s cover"><div class="band" style="background:${color}"></div><span class="tag" style="${tagCss}">${esc(s.tag)}</span><div class="mid"><div class="bignum"><span class="digit" style="color:${color}">${s.items.length}</span><span class="what">${esc(s.toKnow)}</span></div><p class="dayline">${esc(s.day)}</p></div><div class="foot"><span>${esc(s.foot)}</span><span>${esc(s.page)}</span></div></div>`;
  if (s.kind === "cover" && s.style === "list") return `<div class="s cover"><div class="band" style="background:${color}"></div><span class="tag" style="${tagCss}">${esc(s.tag)}</span><div class="mid"><p class="kicker">${esc(s.kicker)}</p><ol class="toc" style="font-size:${tocSize(s.items, ml)}px">${s.items.map((t, i) => `<li><span class="num sm" style="background:${color}">${i + 1}</span><span>${esc(t)}</span></li>`).join("")}</ol></div><div class="foot"><span>${esc(s.foot)}</span><span>${esc(s.page)}</span></div></div>`;
  if (s.kind === "cover") return `<div class="s cover"><div class="band" style="background:${color}"></div><span class="tag" style="${tagCss}">${esc(s.tag)}</span><div class="mid">${s.kicker ? `<p class="kicker">${esc(s.kicker)}</p>` : ""}<h1 style="font-size:${fit(s.title, ml ? 64 : 96, ml ? 56 : 78, ml ? 30 : 70)}px">${esc(s.title)}</h1><span class="rule" style="background:${color}"></span></div><div class="foot"><span>${esc(s.foot)}</span><span>${esc(s.page)}</span></div></div>`;
  if (s.kind === "story") return `<div class="s calm"><div class="band" style="background:${color}"></div><div class="mid">${s.n ? `<span class="num" style="background:${color}">${s.n}</span>` : ""}<h2 style="font-size:${fit(s.headline, ml ? 66 : 72, ml ? 54 : 60, ml ? 60 : 55)}px">${esc(s.headline)}</h2><span class="rule" style="background:${color}"></span>${s.facts ? `<p class="facts" style="color:${color}">${esc(s.facts)}</p>` : ""}<p class="sum${s.facts ? " strong" : ""}" style="font-size:${fit(s.summary, ml ? 44 : 50, ml ? 38 : 42, 170)}px">${esc(s.summary)}</p></div><div class="foot"><span>${esc(s.label)}: ${esc(s.sources.join(", "))}</span><span>${esc(s.page)}</span></div></div>`;
  if (s.kind === "point") return `<div class="s calm"><div class="band" style="background:${color}"></div><div class="mid"><p class="facts" style="color:${color}">${esc(s.label2)}</p><span class="rule" style="background:${color}"></span><h2 style="font-size:${fit(s.text, ml ? 58 : 66, ml ? 48 : 56, ml ? 90 : 110)}px">${esc(s.text)}</h2></div><div class="foot"><span>${esc(s.label)}: ${esc(s.sources.join(", "))}</span><span>${esc(s.page)}</span></div></div>`;
  if (s.kind === "verdict") return `<div class="s calm"><div class="band" style="background:${color}"></div><div class="mid"><p class="facts" style="color:${color}">${esc(s.label2)}</p><span class="verdict v-${String(s.key || "").replace(/\W+/g, "-")}">${esc(s.verdict)}</span><p class="sum strong" style="font-size:${ml ? 42 : 48}px">${esc(s.reason)}</p></div><div class="foot"><span>${esc(s.label)}: ${esc(s.sources.join(", "))}</span><span>${esc(s.page)}</span></div></div>`;
  if (s.kind === "question") return `<div class="s cover"><div class="band" style="background:${color}"></div><span class="tag" style="${tagCss}">${esc(s.tag)}</span><div class="mid"><span class="qmark" style="color:${color}">?</span><h1 style="font-size:${fit(s.text, ml ? 68 : 80, ml ? 56 : 66, ml ? 60 : 60)}px">${esc(s.text)}</h1><span class="rule" style="background:${color}"></span><p class="dayline">${esc(s.hint)}</p></div><div class="foot"><span></span><span></span></div></div>`;
  if (s.kind === "list") return `<div class="s calm"><div class="band" style="background:${color}"></div><div class="mid"><h2 style="font-size:56px">${esc(s.title)}</h2><span class="rule" style="background:${color}"></span><ol class="list">${s.items.map((t, i) => `<li><span class="num sm" style="background:${color}">${i + 1}</span><span style="font-size:${fit(t, ml ? 34 : 38, ml ? 30 : 32, 70)}px">${esc(t)}</span></li>`).join("")}</ol></div><div class="foot"><span>${esc(s.end)}</span><span>${esc(s.page)}</span></div></div>`;
  return `<div class="s cover end"><span class="mark"></span><p class="brand">unhype</p>${s.follow ? `<p class="follow"${ml ? ' style="font-size:44px"' : ""}>${esc(s.follow)}</p>` : ""}<p class="line">${esc(s.line)}</p><span class="tag" style="${tagCss}">${esc(s.tag)}</span><div class="foot"><span>${esc(s.credit || "")}</span><span>${esc(s.page)}</span></div></div>`;
}
const CSS = (w, h) => `*{margin:0;padding:0;box-sizing:border-box}html,body{width:${w}px;height:${h}px;overflow:hidden;background:#f6f4ef}
#root{position:relative;width:${w}px;height:${h}px;font-family:"Noto Sans","Noto Sans Malayalam",sans-serif}
.clip{position:absolute;inset:0}
.s{position:absolute;inset:0;padding:${h > 1500 ? "220px 90px 260px" : "90px 84px"};display:flex;flex-direction:column;gap:34px}
.cover{background:#14213d;color:#f6f4ef}.calm{background:#f6f4ef;color:#1c2026}
.tag{align-self:flex-start;color:#fff;font-size:30px;font-weight:700;padding:8px 22px;border-radius:999px}
.kicker{font-size:36px;font-weight:600;color:#f2b84b}
h1{font-weight:800;line-height:1.25;letter-spacing:-.01em;overflow-wrap:anywhere}h2{overflow-wrap:anywhere}
h2{font-weight:800;line-height:1.3}
.sum{line-height:1.55;color:#4a515c}
.num{width:64px;height:64px;border-radius:50%;color:#fff;font-size:32px;font-weight:800;display:flex;align-items:center;justify-content:center;flex:none}
.num.sm{width:50px;height:50px;font-size:26px}
.list{list-style:none;display:flex;flex-direction:column;gap:26px}.list li{display:flex;gap:22px;align-items:flex-start;font-weight:600;line-height:1.4}
.band{position:absolute;left:0;right:0;top:0;height:22px}
.mid{flex:1;display:flex;flex-direction:column;justify-content:center;gap:34px}
.rule{display:block;width:140px;height:10px;border-radius:5px;flex:none}
.toc{list-style:none;display:flex;flex-direction:column;gap:30px}.toc li{display:flex;gap:24px;align-items:flex-start;font-weight:700;line-height:1.35;color:#f6f4ef}.toc .num{margin-top:2px}
.toc.small{font-size:32px;gap:18px}.toc.small li{font-weight:600;color:#c9cfdb}.n2{flex:none;width:40px;font-weight:800;color:#f2b84b}
.day{font-size:96px;font-weight:800;line-height:1.15;letter-spacing:-.02em}.kicker.big{font-size:52px}
.bignum{display:flex;align-items:center;gap:40px}.digit{font-size:380px;font-weight:800;line-height:.9;letter-spacing:-.04em}.what{font-size:58px;font-weight:800;line-height:1.25;max-width:520px}
.dayline{font-size:36px;color:#c9cfdb}
.qmark{font-size:220px;font-weight:800;line-height:.9}.facts{font-size:30px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;margin-bottom:-18px}.sum.strong{color:#1c2026;font-weight:600}
.foot{margin-top:auto;display:flex;justify-content:space-between;gap:24px;font-size:26px;color:#7a828e}.cover .foot{color:#c9cfdb}
.end{align-items:center;justify-content:center;text-align:center}.end .tag{align-self:center}
.mark{width:120px;height:120px;border-radius:32px;background:#1c2026;display:flex;align-items:center;justify-content:center;border:2px solid #2c3a5c}.mark:after{content:"";width:64px;height:12px;border-radius:6px;background:#c8891c}
.brand{font-size:84px;font-weight:800;letter-spacing:-.02em}.line{font-size:40px;color:#c9cfdb}.verdict{display:inline-block;align-self:flex-start;font-size:88px;font-weight:800;line-height:1.1;padding:18px 40px;border-radius:28px;color:#fff;background:#4a515c;margin:18px 0 36px}.v-real{background:#1f7a4d}.v-partly-real{background:#9a5b00}.v-hype{background:#b3261e}.follow{font-size:52px;font-weight:700;line-height:1.25;margin:36px 0 20px;max-width:880px}
.end .foot{position:absolute;left:84px;right:84px;bottom:${h > 1500 ? 260 : 90}px}`;

function composition(slides, d, w, h, per, fade) {
  // per: seconds per slide, or a function of the slide that gives its seconds.
  const color = (/^#[0-9a-f]{6}$/i.test(d.color || "") && d.color) || COLORS[d.region] || "#14213d", secs = slides.map(s => (typeof per === "function" ? per(s) : per));
  const starts = secs.map((_, i) => secs.slice(0, i).reduce((a, b) => a + b, 0)), total = secs.reduce((a, b) => a + b, 0);
  const clips = slides.map((s, i) => `<div id="s${i}" class="clip" data-start="${starts[i]}" data-duration="${secs[i]}" data-track-index="0">${slideHtml(s, color, d.lang)}</div>`).join("\n");
  // No fade on the first slide: frame 1 must be the cover, because Instagram and Facebook use it as the thumbnail.
  const anim = fade ? slides.map((_, i) => i === 0 ? "" : `tl.fromTo("#s${i}",{opacity:0},{opacity:1,duration:${fade},ease:"power1.out"},${starts[i]});`).join("") : "";
  return `<!doctype html><html lang="${d.lang === "Malayalam" ? "ml" : d.lang === "Spanish" ? "es" : d.lang === "Indonesian" ? "id" : "en"}"><head><meta charset="UTF-8"><meta name="viewport" content="width=${w}, height=${h}">
<script src="./gsap.min.js"></script><style>${CSS(w, h)}</style></head><body>
<div id="root" data-composition-id="main" data-start="0" data-duration="${total}" data-width="${w}" data-height="${h}">
${clips}
</div>
<script>window.__timelines=window.__timelines||{};const tl=gsap.timeline({paused:true});${anim}window.__timelines["main"]=tl;tl.seek(0);</script>
</body></html>`;
}
// reelSecs: seconds for each reel slide (from the voice), or none for the default pace. credit: a line for the end card.
export function buildJob(job, coverStyle, reelSecs = null, credit = "") {
  const slides = slidesFor(job, coverStyle);
  const reel = reelSlidesFor(job).map(sl => (sl.kind === "end" && credit ? { ...sl, credit } : sl));
  return {
    slides,
    reelSlides: reel,
    slidesHtml: composition(slides, job.data, 1080, 1350, 1, 0),
    reelHtml: composition(reel, job.data, 1080, 1920, reelSecs ? (sl => reelSecs[reel.indexOf(sl)]) : (sl => SECS[sl.kind] || 4), 0.4),
  };
}
export { SECS };
