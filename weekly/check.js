// 10c · checks a weekly content file before upload
// usage: node check.js <new-week.json> <index.html> [older week files ...]
const fs = require("fs");
const [, , file, html, ...older] = process.argv;
if (!file || !html) { console.log("usage: node check.js <new-week.json> <index.html> [older week files ...]"); process.exit(2); }
const E = [], W = [], err = m => E.push(m), warn = m => W.push(m);
let d; try { d = JSON.parse(fs.readFileSync(file, "utf8")); } catch (e) { console.log("ERROR: not valid JSON: " + e.message); process.exit(1); }
const H = fs.readFileSync(html, "utf8"), O = older.map(f => JSON.parse(fs.readFileSync(f, "utf8")));
const words = s => String(s).trim().split(/\s+/).filter(Boolean).length;
const strs = a => Array.isArray(a) && a.length > 0 && a.every(x => typeof x === "string" && x.trim());
function okQ(q, where) {
  if (!Array.isArray(q) || typeof q[1] !== "string" || !q[1].trim()) return err(`${where}: question text missing`);
  if (q[0] === "t") { if (!["T", "F", "N"].includes(q[2])) err(`${where}: t needs "T", "F" or "N"`); }
  else if (q[0] === "m") { if (!strs(q[2]) || q[2].length < 3) err(`${where}: m needs 3 options`); else if (!Number.isInteger(q[3]) || q[3] < 0 || q[3] >= q[2].length) err(`${where}: m answer index wrong`); else if (new Set(q[2]).size !== q[2].length) err(`${where}: m options not different`); }
  else if (q[0] === "s") { if (!strs(q[2])) err(`${where}: s needs accepted answers`); }
  else err(`${where}: unknown kind ${q[0]}`);
}
// week key and id prefix
if (!/^\d{4}-W\d{2}$/.test(d.wk || "")) err("wk must look like 2026-W50");
const pre = d.wk ? "w" + d.wk.slice(2, 4) + d.wk.slice(6) : "w";
// ids unique
const oldIds = new Set([...H.matchAll(/\bid: "([a-z0-9]+)"/g)].map(m => m[1]));
O.forEach(o => ["r", "l", "s"].forEach(k => (o[k] || []).forEach(it => oldIds.add(it.id))));
const ids = [];
["r", "l", "s"].forEach(k => (d[k] || []).forEach((it, i) => { const w = `${k}[${i}]`; if (!it || typeof it.id !== "string") return err(`${w}: id missing`);
  if (!it.id.startsWith(pre)) err(`${w}: id must start with ${pre}`); if (oldIds.has(it.id) || ids.includes(it.id)) err(`${w}: id ${it.id} already used`); ids.push(it.id);
  if (typeof it.t !== "string" || !it.t.trim()) err(`${w}: title missing`); }));
// titles not repeated
const oldT = new Set([...H.matchAll(/\bt: "([^"]+)"/g)].map(m => m[1].toLowerCase())); O.forEach(o => ["r", "l", "s"].forEach(k => (o[k] || []).forEach(it => oldT.add(String(it.t).toLowerCase()))));
["r", "l", "s"].forEach(k => (d[k] || []).forEach(it => { if (it && oldT.has(String(it.t).toLowerCase())) err(`title already used: ${it.t}`); }));
// reading
const R = d.r || [], RX = R.filter(x => x.lv === 1);
if (RX.length < 2) err("r: at least 2 exam-level texts (lv: 1)");
R.forEach((it, i) => { const w = `r[${i}] ${it.t}`;
  if (!strs(it.p)) return err(`${w}: paragraphs missing`);
  if (it.lv === 1) { if (it.p.length !== 6) err(`${w}: exam level needs 6 paragraphs`); const n = words(it.p.join(" ")); if (n < 380 || n > 620) err(`${w}: ${n} words (380 to 620)`);
    it.p.forEach((p, j) => { const n = words(p); if (n < 45 || n > 120) warn(`${w}: paragraph ${"ABCDEF"[j]} has ${n} words`); });
    if (!strs(it.h) || it.h.length !== it.p.length + 1) err(`${w}: needs ${it.p.length + 1} headings (one extra)`);
    if (!Array.isArray(it.ha) || it.ha.length !== it.p.length || new Set(it.ha).size !== it.ha.length || !it.ha.every(x => Number.isInteger(x) && x >= 0 && x < (it.h || []).length)) err(`${w}: ha wrong`);
    if (!Array.isArray(it.q) || it.q.length < 12) err(`${w}: at least 12 questions`);
    const kinds = k => (it.q || []).filter(q => q[0] === k).length; if (kinds("t") < 4 || kinds("m") < 3 || kinds("s") < 3) err(`${w}: needs at least 4 t, 3 m, 3 s`);
    if (!(it.q || []).some(q => q[0] === "t" && q[2] === "N")) err(`${w}: needs at least one "not in the text" (N)`); }
  (it.q || []).forEach((q, j) => { okQ(q, `${w} q${j + 1}`);
    const m = q[0] === "s" && String(q[1]).match(/paragraph ([A-F])/); if (m) { const p = it.p["ABCDEF".indexOf(m[1])] || ""; if (!q[2].some(a => new RegExp("\\b" + a.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\b", "i").test(p))) err(`${w} q${j + 1}: "${q[2][0]}" is not in paragraph ${m[1]}`); } }); });
// listening
const L = d.l || [];
if (!L.some(x => x.lv === 1)) err("l: at least 1 exam-level listening (lv: 1)");
if (!L.some(x => !x.lv)) err("l: at least 1 practice listening");
L.forEach((it, i) => { const w = `l[${i}] ${it.t}`; if (!strs(it.x)) return err(`${w}: lines missing`);
  if (it.lv === 1 && (it.x.length < 9 || (it.q || []).length < 8)) err(`${w}: exam level needs 9 lines and 8 questions`);
  if (!it.lv && (it.q || []).length < 6) err(`${w}: practice needs 6 questions`);
  it.x.forEach((x, j) => { if (/^[^AB]:/.test(x) || /^[A-Z][a-z]+:/.test(x)) warn(`${w} line ${j + 1}: speakers must be "A:" or "B:"`); });
  (it.q || []).forEach((q, j) => okQ(q, `${w} q${j + 1}`)); });
// short texts
const S = d.s || [];
if (S.length < 2) err("s: at least 2 short texts");
S.forEach((it, i) => { const w = `s[${i}] ${it.t}`; if (typeof it.x !== "string") return err(`${w}: text missing`); const n = words(it.x); if (n < 90 || n > 180) err(`${w}: ${n} words (90 to 180)`);
  if (!Array.isArray(it.q) || it.q.length < 4) err(`${w}: 4 questions`); else it.q.forEach((q, j) => { if (!Array.isArray(q) || typeof q[0] !== "string" || !strs(q[1]) || q[1].length < 3 || !Number.isInteger(q[2]) || q[2] < 0 || q[2] >= q[1].length) err(`${w} q${j + 1}: [question, [3 options], index]`); });
  if (!Array.isArray(it.tf) || it.tf.length < 4) err(`${w}: 4 tf tasks`); else it.tf.forEach((q, j) => { okQ(q, `${w} tf${j + 1}`); if (q[0] !== "t") err(`${w} tf${j + 1}: kind must be t`); }); });
// topics
const arr = n => { const m = H.match(new RegExp("const " + n + " = \\[([^\\]]*)\\]")); return m ? [...m[1].matchAll(/"([^"]+)"/g)].map(x => x[1]) : []; };
const oldTop = new Set([...arr("SPK_TOPICS"), ...arr("JAM_TOPICS")].map(t => t.toLowerCase())); if (oldTop.size < 40) warn("could not read the topic lists from index.html"); O.forEach(o => [...(o.spk || []), ...(o.jam || [])].forEach(t => oldTop.add(t.toLowerCase())));
const strip = t => t.replace(/^[^A-Za-z]+/, "").toLowerCase();
const oldPlain = new Set([...oldTop].map(strip));
if (!Array.isArray(d.spk) || d.spk.length < 8) err("spk: at least 8 Spin & Speak topics");
if (!Array.isArray(d.jam) || d.jam.length < 12) err("jam: at least 12 Just a Minute topics");
[...(d.spk || []), ...(d.jam || [])].forEach(t => { if (typeof t !== "string" || !t.trim()) return err("empty topic"); if (oldTop.has(t.toLowerCase()) || oldPlain.has(strip(t))) err(`topic already used: ${t}`); });
// summary
console.log(`${d.wk}: ${R.length} reading (${RX.length} exam level), ${L.length} listening, ${S.length} short texts, ${(d.spk || []).length} Spin & Speak, ${(d.jam || []).length} Just a Minute`);
W.forEach(m => console.log("warning: " + m));
if (E.length) { E.forEach(m => console.log("ERROR: " + m)); process.exit(1); }
console.log("OK");
