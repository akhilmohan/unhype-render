import { drawings, composeArt } from "./art.mjs";
// The "punch" reel look: no narration, a hook that is on screen from the first frame, quick cuts, bold moving text
// and an upbeat bed. Used when the engine sends data.look === "punch". Carousel slides still come from build.mjs.
const W = 1080, H = 1920, BG = "#101a33";
const ACCENT = { global: "#f5b942", kerala: "#f5b942", india: "#ff8a3d", latam: "#e46bd6", indonesia: "#ff7a6b" };
const LOCAL = { kerala: "കേരളം" };
const P = {
  English: { facts: "THE FACTS", why: "WHY IT MATTERS", comment: "Tell us in the comments", follow: "Follow for news without the hype", yes: "YES", no: "NO", guess: "Guess before the end", yourGuess: "Your guess?", right: "Did you guess right?", commentRH: "Comment REAL or HYPE", hype: "HYPE", real: "REAL", stories: "stories to know", sources: "Sources" },
  Malayalam: { facts: "വസ്തുതകൾ", why: "എന്തുകൊണ്ട് പ്രധാനം", comment: "കമന്റിൽ പറയൂ", follow: "ഹൈപ്പില്ലാത്ത വാർത്തകൾക്കായി ഫോളോ ചെയ്യൂ", yes: "അതെ", no: "അല്ല", guess: "അവസാനത്തിന് മുമ്പ് ഊഹിക്കൂ", yourGuess: "നിങ്ങളുടെ ഊഹം?", right: "ഊഹം ശരിയായോ?", commentRH: "കമന്റിൽ സത്യം അല്ലെങ്കിൽ ഹൈപ്പ് എന്ന് എഴുതൂ", hype: "ഹൈപ്പ്", real: "സത്യം", stories: "വാർത്തകൾ", sources: "ഉറവിടങ്ങൾ" },
};
const NEEDLE = { hype: -62, "too early to say": -12, "partly real": 30, real: 62 };
const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const norm = w => String(w).toLowerCase().replace(/[^\p{L}\p{M}\p{N}%$]/gu, "");
// Font size by length, so long lines (and Malayalam, which runs wider) still fit.
function size(t, kind, ml) {
  const n = String(t || "").length, k = ml ? (kind === "mid" ? 0.9 : 0.8) : 1;
  const steps = { big: [[12, 160], [20, 128], [32, 100], [48, 84], [999, 70]], mid: [[30, 88], [55, 76], [85, 66], [130, 58], [999, 52]] }[kind];
  return Math.round(steps.find(([m]) => n <= m)[1] * k);
}
function words(t, key, cls) {
  const keys = String(key || "").split(/\s+/).map(norm).filter(w => w.length > 1);
  return String(t || "").split(/\s+/).filter(Boolean).map(w => `<span class="w ${cls}${keys.length && keys.includes(norm(w)) ? " hi" : ""}">${esc(w)}</span>`).join(" ");
}
const yesNo = (q, lang) => lang === "English" && /^(do|does|did|is|are|was|were|should|would|will|can|could|has|have)\b/i.test(String(q || "").trim());
// A first number worth slamming on screen, from the headline or the summary.
function numberHook(d) {
  const m = `${d.headline} ${d.summary}`.match(/(?:[$£€₹]\s?\d[\d,.]*\s?(?:m|bn|million|billion|crore|lakh|k)?|\d[\d,.]*\s?(?:%|per cent|percent|crore|lakh|million|billion))/i);
  return m ? m[0].toUpperCase().replace(/\s+/g, " ") : "";
}

export function punchReel(job) {
  // format "long" is the wide 1920 x 1080 video for YouTube; anything else is the tall phone reel.
  const long = job.data?.format === "long", W = long ? 1920 : 1080, H = long ? 1080 : 1920;
  const d = job.data, lang = d.lang === "Malayalam" ? "Malayalam" : d.lang in P ? d.lang : "English", L = P[lang] || P.English, ml = lang === "Malayalam";
  const AC = (/^#[0-9a-f]{6}$/i.test(d.punchColor || "") && d.punchColor) || ACCENT[d.region] || "#f5b942";
  const tag = `unhype ${LOCAL[d.region] || d.regionName || ""}`.trim();
  const srcs = [...new Set(d.sources || (d.stories || []).flatMap(s => s.sources || []))].slice(0, 3);
  const scenes = [], A = [];
  let t = 0;
  // A drawing to put above the next scene's text: set art just before add(); add uses it once.
  let art = null;
  const DR = drawings(AC), drawn = (name, text = "") => { const sp = String(name || "").toLowerCase().trim(), x = sp ? DR[sp] || composeArt(sp, DR, AC) : null; return x ? { ...x, h: long ? (String(text).length > 140 ? 380 : 480) : String(text).length > 120 ? 180 : String(text).length > 85 ? 240 : String(text).length > 60 ? 270 : 300 } : null; };
  const add = (dur, html, anim, say = "") => { const i = scenes.length, p = art; art = null; dur = +(d.durs?.[i] || dur);
    if (p) html = long ? `<div class="art"><div class="artin" style="height:${p.h}px">${p.svg}</div></div><div class="col">${html}</div>` : `<div class="art"><div class="artin" style="height:${p.h}px">${p.svg}</div></div>` + html;
    else if (long) html = `<div class="col">${html}</div>`;
    scenes.push({ at: +t.toFixed(2), dur, html, say }); A.push(anim(`#c${i}`, t, i) + (p ? p.anim.replaceAll("{c}", `#c${i}`).replaceAll("{a}", String(+t.toFixed(2))) : "")); t += dur; };
  const enter = (id, at) => `enter("${id} .sc",${at});`;
  const question = () => {
    const q = d.question || (ml ? "ഈ വാർത്ത നിങ്ങളെ ബാധിക്കുമോ?" : "What do you think?");
    const pills = yesNo(q, lang);
    add(d.qDur || 3.2, `<div class="mid" style="font-size:${size(q, "mid", ml)}px">${words(q, "", "q")}</div>${pills ? `<div><span class="pill yes">${L.yes}</span><span class="pill no">${L.no}</span></div>` : ""}<div class="sub">${esc(d.comment || L.comment)}</div>`,
      (c, a) => `${enter(c, a)}pop("${c} .q",${a + 0.1},0.06);${pills ? `tl.fromTo("${c} .pill",{scale:0},{scale:1,duration:.35,stagger:.15,ease:"back.out(3)"},${a + 0.8});tl.to("${c} .pill",{y:-16,duration:.25,yoyo:true,repeat:3,stagger:.12},${a + 1.4});` : ""}fade("${c} .sub",${a + 1.1});`);
  };
  const end = () => d.tagline
    ? add(d.endDur || 3.0, `<div class="big" style="font-size:150px">unhype</div><div class="mid ac" style="font-size:${ml ? 56 : 68}px">${esc(d.tagline)}</div><div class="sub">${esc(d.follow || L.follow)}</div>`,
      (c, a) => `${enter(c, a)}slam("${c} .big",${a + 0.05});fade("${c} .mid",${a + 0.5});fade("${c} .sub",${a + 1.0});`)
    : add(d.endDur || 2.4, `<div class="big" style="font-size:150px">unhype</div><div class="mid" style="font-size:${ml ? 52 : 64}px">${esc(d.follow || L.follow)}</div><div class="sub">${esc(String(d.labels?.more || "").replace(/^.*?(unhype\.app\S*).*$/, "$1"))}</div>`,
    (c, a) => `${enter(c, a)}slam("${c} .big",${a + 0.05});fade("${c} .mid",${a + 0.5});fade("${c} .sub",${a + 0.8});`);
  // The first scene is fully on screen at 0 s (it is the thumbnail); it only pulses.
  const hook = (dur, html) => add(dur, html, (c, a) => `tl.fromTo("${c} .sc",{scale:1.07},{scale:1,duration:.5,ease:"power3.out"},0);shake("${c} .sc",0.45);`);

  if (Array.isArray(d.scenes) && d.scenes.length) {
    // A data or story explainer: a list of scenes the engine writes (hook, text, bars, counter, year, verdict).
    d.scenes.forEach((x, i) => {
      art = drawn(x.draw, x.text || x.big || "");
      if (i === 0 || x.t === "hook") return hook(x.dur || 2.4, `${x.lab ? `<div class="lab">${esc(x.lab)}</div>` : ""}<div class="big ac" style="font-size:${size(x.big, "big", ml)}px">${esc(x.big)}</div>${x.sub ? `<div class="sub">${esc(x.sub)}</div>` : ""}`);
      if (x.t === "bars") {
        const items = (x.items || []).slice(0, 10), max = Math.max(...items.map(b => +b.value || 0), 1);
        return add(x.dur || Math.max(5, 2 + items.length * 0.45), `${x.lab ? `<div class="lab">${esc(x.lab)}</div>` : ""}<div class="bars">${items.map(b => `<div class="bl"><span class="bn">${esc(b.label)}</span><span class="bt"><span class="bb" style="width:${Math.max(3, 100 * (+b.value || 0) / max).toFixed(1)}%"></span></span><span class="bv">${esc(b.show ?? b.value)}</span></div>`).join("")}</div>${x.note ? `<div class="sub">${esc(x.note)}</div>` : ""}`,
          (c, a) => `${enter(c, a)}tl.fromTo("${c} .bl",{opacity:0,x:-30},{opacity:1,x:0,duration:.25,stagger:.35},${a + 0.2});tl.fromTo("${c} .bb",{scaleX:0},{scaleX:1,duration:.5,stagger:.35,ease:"power2.out"},${a + 0.3});${x.note ? `fade("${c} > .sc > .sub",${a + 0.6 + items.length * 0.35});` : ""}`);
      }
      if (x.t === "counter") {
        const v = +x.value || 0, steps = 14;
        return add(x.dur || 3.2, `${x.lab ? `<div class="lab">${esc(x.lab)}</div>` : ""}<div class="row"><span class="num ac cn">0</span>${x.unit ? `<span class="mid" style="font-size:${ml ? 56 : 76}px">${esc(x.unit)}</span>` : ""}</div>${x.sub ? `<div class="sub">${esc(x.sub)}</div>` : ""}`,
          (c, a) => `${enter(c, a)}${Array.from({ length: steps }, (_, k) => `tl.set("${c} .cn",{textContent:"${Math.round(v * (k + 1) / steps).toLocaleString("en-US")}"},${(a + 0.2 + k * 0.07).toFixed(2)});`).join("")}${x.sub ? `fade("${c} .sub",${a + 1.4});` : ""}`);
      }
      if (x.t === "chapter") return add(x.dur || 2.6, `<div class="lab">${esc(x.lab || "")}</div><div class="big" style="font-size:${size(x.text, "big", ml)}px">${words(x.text, "", "ch")}</div>`,
        (c, a) => `${enter(c, a)}pop("${c} .ch",${a + 0.1},0.06);`);
      if (x.t === "reveal") return add(x.dur || 3.6, `${x.lab ? `<div class="lab">${esc(x.lab)}</div>` : ""}<div class="mid ac" style="font-size:${size(x.text, "mid", ml) + 4}px">${words(x.text, "", "r")}</div>`,
        (c, a) => `${enter(c, a)}pop("${c} .r",${a + 0.15},0.06);`);
      if (x.t === "year") return add(x.dur || 3.0, `${x.lab ? `<div class="lab">${esc(x.lab)}</div>` : ""}<div class="num ac" style="font-size:190px">${esc(x.year)}</div><div class="mid" style="font-size:${size(x.text, "mid", ml)}px">${words(x.text, x.key, "a")}</div>`,
        (c, a) => `${enter(c, a)}slam("${c} .num",${a + 0.05});pop("${c} .a",${a + 0.35},0.04);`);
      if (x.t === "verdict") return add(x.dur || 3.6, `${x.lab ? `<div class="lab">${esc(x.lab)}</div>` : ""}<div class="stamp v-real" style="font-size:${size(x.text, "big", ml) * 0.6 | 0}px">${esc(x.text)}</div>${x.sub ? `<div class="sub" style="text-align:center">${esc(x.sub)}</div>` : ""}`,
        (c, a) => `${enter(c, a)}tl.fromTo("${c} .stamp",{scale:3,opacity:0,rotation:-20},{scale:1,opacity:1,rotation:-6,duration:.28,ease:"power4.in"},${a + 0.3});shake("${c} .sc",${a + 0.58});${x.sub ? `fade("${c} .sub",${a + 1});` : ""}`);
      // text
      add(x.dur || 3.6, `${x.lab ? `<div class="lab">${esc(x.lab)}</div>` : ""}<div class="mid" style="font-size:${size(x.text, "mid", ml)}px">${words(x.text, x.key, "b")}</div>${x.sub ? `<div class="sub">${esc(x.sub)}</div>` : ""}`,
        (c, a) => `${enter(c, a)}pop("${c} .b",${a + 0.1},0.04);${x.sub ? `fade("${c} .sub",${a + 1.2});` : ""}`);
    });
    question(); end();
  } else if (job.template === "explainer") {
    if (d.pillar && d.openQ) hook(2.2, `<div class="big ac" style="font-size:${size(d.openQ, "big", ml)}px">${esc(d.openQ)}</div><div class="sub">${esc(L.guess)}</div>`);
    else hook(1.8, `<div class="big" style="font-size:${ml ? 120 : 170}px">${esc(L.real)}</div><div class="big" style="font-size:${ml ? 90 : 120}px">${ml ? "അതോ" : "OR"}</div><div class="big ac" style="font-size:${ml ? 120 : 170}px">${esc(L.hype)}?</div><div class="sub">${esc(d.openQ || L.guess)}</div>`);
    const dw = d.draw || {};
    art = drawn(dw.title, d.title);
    add(3.0, `<div class="mid" style="font-size:${size(d.title, "mid", ml) + 6}px">${words(d.title, "", "a")}</div>`, (c, a) => `${enter(c, a)}pop("${c} .a",${a + 0.1});`);
    const card = (label, text, dur = 3.6, strike = false) => add(dur, `<div class="lab">${esc(label)}</div><div class="mid" style="font-size:${size(text, "mid", ml)}px">${strike ? `<span class="x">${esc(text)}</span>` : words(text, "", "b")}</div>`,
      (c, a) => `${enter(c, a)}${strike ? `fade("${c} .x",${a + 0.1});tl.fromTo("${c} .x",{"--s":0},{"--s":1,duration:.4,ease:"power2.out"},${a + 1.4});` : `pop("${c} .b",${a + 0.1},0.05);`}`);
    const l2 = d.labels2 || {};
    art = drawn(dw.claim, d.claim); card(l2.claim || "THE CLAIM", d.claim);
    (d.found || []).forEach((f, k) => { art = drawn((dw.found || [])[k], f); card(l2.found || "WHAT THE STUDY FOUND", f); });
    if (d.limits) { art = drawn(dw.limits, d.limits); card(l2.limits || "WHAT IT DOESN'T SHOW", d.limits, 3.6); }
    add(1.8, `<div class="mid" style="text-align:center">${esc(L.yourGuess)}</div><div class="cd" id="n3">3</div><div class="cd" id="n2">2</div><div class="cd" id="n1">1</div>`,
      (c, a) => `${enter(c, a)}${[3, 2, 1].map((n, i) => `tl.fromTo("${c} #n${n}",{scale:2,opacity:0},{scale:1,opacity:1,duration:.2},${a + 0.3 + i * 0.5});tl.to("${c} #n${n}",{opacity:0,duration:.1},${a + 0.7 + i * 0.5});`).join("")}`);
    const ang = NEEDLE[d.verdictKey] ?? 0;
    add(4.0, `<svg viewBox="0 0 900 520" width="780" style="align-self:center"><path d="M90 470 A360 360 0 0 1 810 470" fill="none" stroke="#2b3b6b" stroke-width="64"/><path d="M90 470 A360 360 0 0 1 330 130" fill="none" stroke="#d9463b" stroke-width="64"/><path d="M570 130 A360 360 0 0 1 810 470" fill="none" stroke="#1f9d63" stroke-width="64"/><g class="needle" style="transform-origin:450px 470px"><line x1="450" y1="470" x2="450" y2="150" stroke="#fff" stroke-width="18" stroke-linecap="round"/><circle cx="450" cy="470" r="34" fill="#fff"/></g><text x="70" y="515" fill="#ff8a7d" font-size="44" font-weight="900" font-family="Noto Sans, Noto Sans Malayalam">${esc(L.hype)}</text><text x="830" y="515" text-anchor="end" fill="#4fd394" font-size="44" font-weight="900" font-family="Noto Sans, Noto Sans Malayalam">${esc(L.real)}</text></svg><div class="stamp v-${String(d.verdictKey || "").replace(/\W+/g, "-")}" style="font-size:${size(d.verdict, "big", ml) * 0.72 | 0}px">${esc(d.verdict)}</div><div class="sub" style="text-align:center">${esc(d.reason)}</div>`,
      (c, a) => `${enter(c, a)}tl.fromTo("${c} .needle",{rotation:${ang > 0 ? -70 : 70}},{rotation:${ang > 0 ? -20 : 40},duration:.7,ease:"power2.inOut"},${a + 0.2});tl.to("${c} .needle",{rotation:${ang},duration:.9,ease:"elastic.out(1,.4)"},${a + 0.9});tl.fromTo("${c} .stamp",{scale:3,opacity:0,rotation:-20},{scale:1,opacity:1,rotation:-6,duration:.28,ease:"power4.in"},${a + 1.8});shake("${c} .sc",${a + 2.08});fade("${c} .sub",${a + 2.4});`);
    add(3.0, `<div class="mid">${esc(d.closeQ || L.right)}</div><div class="sub">${esc(d.closeQ ? L.comment : L.commentRH)}</div><div class="lab" style="margin-top:40px">${esc(d.follow || L.follow)}</div>`, (c, a) => `${enter(c, a)}pop("${c} .mid",${a + 0.1});fade("${c} .sub",${a + 0.6});fade("${c} .lab",${a + 1.2});`);
    end();
  } else if (job.template === "single") {
    const hk = d.hook || "";
    if (hk) hook(1.9, `<div class="lab">${esc(tag.toUpperCase())}</div><div class="big ac" style="font-size:${size(hk, "big", ml)}px">${esc(hk)}</div><div class="sub">${esc(d.headline)}</div>`);
    else hook(1.9, `<div class="lab">${esc(tag.toUpperCase())}</div><div class="big" style="font-size:${size(d.headline, "big", ml)}px">${words(d.headline, d.key, "")}</div>`);
    if (hk) add(3.2, `<div class="mid" style="font-size:${size(d.headline, "mid", ml) + 8}px">${words(d.headline, d.key, "a")}</div>`, (c, a) => `${enter(c, a)}pop("${c} .a",${a + 0.1});`);
    add(3.8, `<div class="mid" style="font-size:${size(d.summary, "mid", ml)}px">${words(d.summary, "", "b")}</div>`, (c, a) => `${enter(c, a)}pop("${c} .b",${a + 0.1},0.035);`);
    if (d.why) add(3.6, `<div class="lab">${esc(d.whyLabel || L.why)}</div><div class="mid" style="font-size:${size(d.why, "mid", ml)}px">${words(d.why, "", "b")}</div>`, (c, a) => `${enter(c, a)}pop("${c} .b",${a + 0.1},0.05);`);
    question(); end();
  } else {
    // A top 5, the daily show, or the wrap of the day.
    const st = (d.stories || []).slice(0, 10), n = st.length;
    if (d.show) hook(2.2, `<div class="lab">${esc(tag.toUpperCase())}</div><div class="mid" style="font-size:${ml ? 96 : 110}px">${esc(String(d.title || "").replace(/\s*60.*$/, ""))}</div><div class="row"><span class="num ac" style="font-size:230px">60</span><span class="mid" style="font-size:${ml ? 56 : 80}px">${esc(ml ? "സെക്കൻഡിൽ" : "SECONDS")}</span></div><div class="sub">${esc(ml ? `${n} വാർത്തകൾ, ഒരു മിനിറ്റിൽ താഴെ` : `${n} stories, under a minute`)}</div>`);
    else hook(2.0, `<div class="lab">${esc(tag.toUpperCase())}</div><div class="row"><span class="num ac">${n}</span><span class="mid" style="font-size:${ml ? 62 : 76}px">${esc(ml || d.show ? d.title : `${L.stories}`)}</span></div><div class="sub">${esc(st[0]?.headline || "")}</div>`);
    st.forEach((s, i) => add(s.means ? 3.8 : 3.0, `<div class="row"><span class="badge">${i + 1}</span><span class="lab">${i + 1} / ${n}</span></div><div class="mid" style="font-size:${size(s.headline, "mid", ml) + 6}px">${words(s.headline, s.key, "a")}</div>${s.means ? `<div class="sub fx">${d.whyLabel ? `<b>${esc(d.whyLabel)}:</b> ` : ""}${esc(s.means)}</div>` : ""}`,
      (c, a) => `${enter(c, a)}tl.fromTo("${c} .badge",{scale:0,rotation:-30},{scale:1,rotation:0,duration:.3,ease:"back.out(3)"},${a + 0.05});pop("${c} .a",${a + 0.15},0.05);${s.means ? `fade("${c} .fx",${a + 1.1});` : ""}`));
    question(); end();
  }
  const total = +t.toFixed(2);
  const CSS = `*{margin:0;padding:0;box-sizing:border-box}html,body{width:${W}px;height:${H}px;overflow:hidden;background:${BG}}
#root{position:relative;width:${W}px;height:${H}px;font-family:"Noto Sans","Noto Sans Malayalam",sans-serif;color:#fff;background:radial-gradient(1200px 900px at 20% 10%,#1d2c55 0%,${BG} 60%)}
.clip{position:absolute;inset:0}.sc{position:absolute;inset:0;padding:400px 190px 560px 90px;display:flex;flex-direction:column;justify-content:center;gap:34px}
.lab{font-size:${ml ? 36 : 40}px;font-weight:800;text-transform:uppercase;letter-spacing:${ml ? ".02em" : ".14em"};color:${AC}}.big{font-weight:900;line-height:1.05;letter-spacing:-.02em}.ac{color:${AC}}
.mid{font-size:${ml ? 70 : 84}px;font-weight:850;line-height:${ml ? 1.3 : 1.12}}.sub{font-size:${ml ? 40 : 46}px;font-weight:600;color:#c9d1e6;line-height:1.35}.sub b{color:${AC}}
.w{display:inline-block}.hi{color:${BG};background:${AC};padding:0 14px;border-radius:14px}.row{display:flex;align-items:center;gap:30px}
.num{font-size:300px;font-weight:900;line-height:.9}.badge{display:inline-flex;align-items:center;justify-content:center;width:120px;height:120px;border-radius:30px;background:${AC};color:${BG};font-size:76px;font-weight:900}
.timer{position:absolute;right:90px;top:210px;width:150px;height:150px;z-index:6}.timer span{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:52px;font-weight:900}
.art{display:flex;justify-content:center;margin-bottom:14px}.artin svg{height:100%;width:auto;max-width:720px;overflow:visible;display:block}
.bars{display:flex;flex-direction:column;gap:18px}.bl{display:flex;align-items:center;gap:18px}.bn{width:230px;font-size:${ml ? 30 : 34}px;font-weight:800;line-height:1.1}.bt{flex:1;height:40px;border-radius:10px;background:#1d2c55;overflow:hidden}.bb{display:block;height:100%;background:${AC};border-radius:10px;transform-origin:0 50%}.bv{width:150px;font-size:34px;font-weight:900;color:${AC};text-align:right}
.bar{position:absolute;left:0;top:0;height:14px;width:100%;background:${AC};transform-origin:0 50%;z-index:5}
.head{position:absolute;left:90px;right:280px;top:230px;z-index:5;display:flex;flex-direction:column;gap:6px}.brand{font-size:44px;font-weight:900;letter-spacing:-.01em;display:flex;align-items:center;gap:18px}.pil{font-size:26px;font-weight:800;color:${AC};border:3px solid ${AC};border-radius:999px;padding:2px 16px;letter-spacing:.02em}.tag{font-size:28px;font-weight:700;color:#8f9bbd;line-height:1.3}
.cd{font-size:420px;font-weight:900;color:${AC};position:absolute;left:0;right:0;text-align:center;top:1000px}
.stamp{align-self:center;border:12px solid #ff6b5a;color:#ff6b5a;font-weight:900;padding:20px 40px;border-radius:24px;transform:rotate(-6deg);text-align:center;line-height:1.1}.v-real{border-color:#4fd394;color:#4fd394}.v-partly-real{border-color:${AC};color:${AC}}
.pill{display:inline-block;font-size:96px;font-weight:900;padding:18px 60px;border-radius:999px;margin-right:30px}.yes{background:#1f9d63}.no{background:#d9463b}
.x{position:relative;display:inline}.x:after{content:"";position:absolute;left:-10px;right:-10px;top:50%;height:14px;background:#ff6b5a;transform:scaleX(var(--s,0));transform-origin:0 50%}` + (long ? `
.sc{padding:190px 150px 110px 150px;flex-direction:row;align-items:center;justify-content:center;gap:90px}.col{flex:1;display:flex;flex-direction:column;justify-content:center;gap:30px;max-width:1300px}
.art{margin:0;flex:0 0 auto;max-width:720px}.head{left:150px;right:150px;top:70px}.cd{top:380px}.bn{width:300px}.bv{width:190px}` : "");
  const clips = scenes.map((s, i) => `<div id="c${i}" class="clip" data-start="${s.at}" data-duration="${s.dur}" data-track-index="0"><div class="sc">${s.html}</div></div>`).join("\n");
  const html = `<!doctype html><html lang="${ml ? "ml" : "en"}"><head><meta charset="UTF-8"><meta name="viewport" content="width=${W}, height=${H}"><script src="./gsap.min.js"></script><style>${CSS}</style></head><body>
<div id="root" data-composition-id="main" data-start="0" data-duration="${total}" data-width="${W}" data-height="${H}"><div class="bar" id="bar"></div>${d.show ? `<div class="timer"><svg viewBox="0 0 120 120" width="150" height="150"><circle cx="60" cy="60" r="50" fill="none" stroke="#2b3b6b" stroke-width="12"/><circle id="ring" cx="60" cy="60" r="50" fill="none" stroke="${AC}" stroke-width="12" stroke-linecap="round" stroke-dasharray="314.2" stroke-dashoffset="0" transform="rotate(-90 60 60)"/></svg><span id="secs">${Math.round(total)}</span></div>` : ""}${clips}<div class="head"><div class="brand">unhype${d.pillar ? `<span class="pil">${esc(d.pillar)}</span>` : ""}</div><div class="tag">${esc(srcs.length ? `${d.labels?.sources || L.sources}: ${srcs.join(", ")}` : "")}</div></div></div>
<script>window.__timelines=window.__timelines||{};const tl=gsap.timeline({paused:true});tl.fromTo("#bar",{scaleX:0},{scaleX:1,duration:${total},ease:"none"},0);
const pop=(sel,at,st=0.07)=>tl.fromTo(sel,{y:60,opacity:0,scale:.9},{y:0,opacity:1,scale:1,duration:.28,stagger:st,ease:"back.out(2.2)"},at);
const slam=(sel,at)=>tl.fromTo(sel,{scale:2.6,opacity:0,filter:"blur(12px)"},{scale:1,opacity:1,filter:"blur(0px)",duration:.32,ease:"power4.out"},at);
const enter=(sel,at)=>tl.fromTo(sel,{xPercent:12,opacity:0},{xPercent:0,opacity:1,duration:.22,ease:"power3.out"},at);
const fade=(sel,at)=>tl.fromTo(sel,{opacity:0,y:20},{opacity:1,y:0,duration:.3},at);
const shake=(sel,at)=>tl.fromTo(sel,{x:-14},{x:0,duration:.35,ease:"elastic.out(3,.25)"},at);
${A.join("\n")}
${d.show ? `tl.fromTo("#ring",{attr:{"stroke-dashoffset":0}},{attr:{"stroke-dashoffset":314.2},duration:${total},ease:"none"},0);for(let k=1;k<${Math.round(total)};k++)tl.set("#secs",{textContent:String(${Math.round(total)}-k)},k);` : ""}
window.__timelines["main"]=tl;tl.seek(0);</script></body></html>`;
  return { html, total, durs: scenes.map(x => x.dur) };
}

// The spoken line for each scene of an explainer, in scene order (used when the region's voice is on).
// Built from the same text that is on screen, so the voice never says anything the card doesn't.
export function punchNarration(job) {
  const d = job.data, ml = d.lang === "Malayalam", L = P[ml ? "Malayalam" : "English"];
  const lines = [];
  if (Array.isArray(d.scenes) && d.scenes.length) {
    d.scenes.forEach((x, i) => lines.push(x.say || (
      i === 0 || x.t === "hook" ? [x.big, x.sub].filter(Boolean).join(" ") :
      x.t === "bars" ? (() => { const it = x.items || [], pick = it.length > 3 ? [it[0], it[Math.floor(it.length / 2)], it[it.length - 1]] : it; return [x.note, pick.map(b => `${b.label}, ${b.show ?? b.value}`).join(". ")].filter(Boolean).join(". ") + "."; })() :
      x.t === "counter" ? [`${x.value} ${String(x.unit || "").toLowerCase()}.`, x.sub].filter(Boolean).join(" ") :
      x.t === "year" ? `${x.year}. ${x.text}` :
      x.t === "verdict" ? [x.text + ".", x.sub].filter(Boolean).join(" ") : x.text || "")));
    lines.push([d.question, d.comment].filter(Boolean).join(" "), d.tagline ? `unhype. ${d.tagline}` : d.follow || L.follow);
    return lines;
  }
  if (job.template !== "explainer") return [];
  const l2 = d.labels2 || {};
  lines.push(d.openQ ? `${d.openQ} ${d.pillar ? L.guess + "." : "Real or hype?"}` : `Real or hype? ${L.guess}.`, d.title, `${l2.claim || "The claim"}: ${d.claim}`);
  (d.found || []).forEach((f, i) => lines.push(i ? f : `${l2.found || "What the study found"}: ${f}`));
  if (d.limits) lines.push(`${l2.limits || "What it doesn't show"}: ${d.limits}`);
  lines.push(L.yourGuess, `${l2.verdict || "Verdict"}: ${d.verdict}. ${d.reason || ""}`.trim(), d.closeQ ? `${d.closeQ} ${L.comment}.` : `${L.right} ${L.commentRH}.`, d.tagline ? `unhype. ${d.tagline}` : d.follow || L.follow);
  return lines;
}
