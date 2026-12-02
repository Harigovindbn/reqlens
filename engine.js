/* ReqLens engine: requirement quality rules, duplicates, conflicts, traceability, impact.
   Runs in the browser (window.ReqLens) and in Node (module.exports) so it can be unit tested.
   Rules follow the quality characteristics of ISO/IEC/IEEE 29148 (unambiguous, verifiable,
   singular, complete, implementation-free) plus INVEST checks for user stories. */
(function (root) {
  "use strict";

  // ---------- parsing ----------
  function parseCSV(text) {
    text = String(text || "").replace(/^﻿/, "");
    const first = text.split(/\r?\n/, 1)[0] || "";
    const delim = [",", ";", "\t", "|"].sort((a, b) => first.split(b).length - first.split(a).length)[0];
    const rows = [];
    let row = [], cell = "", q = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) {
        if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
        else if (c === '"') q = false;
        else cell += c;
      } else if (c === '"') q = true;
      else if (c === delim) { row.push(cell); cell = ""; }
      else if (c === "\n" || c === "\r") {
        if (c === "\r" && text[i + 1] === "\n") i++;
        row.push(cell); rows.push(row); row = []; cell = "";
      } else cell += c;
    }
    if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
    const nonEmpty = rows.filter(r => r.some(v => String(v).trim() !== ""));
    if (!nonEmpty.length) return { headers: [], rows: [] };
    const headers = nonEmpty[0].map(h => String(h).trim());
    return { headers, rows: nonEmpty.slice(1).map(r => Object.fromEntries(headers.map((h, i) => [h, (r[i] ?? "").toString().trim()]))) };
  }

  const ALIASES = {
    id: ["id", "req id", "requirement id", "req_id", "key", "issue key", "story id", "test id", "test case id", "tc id", "ref", "reference", "number", "no"],
    text: ["requirement", "requirement text", "statement", "description", "text", "summary", "user story", "story", "title", "name", "test case", "test name", "objective"],
    acceptance: ["acceptance criteria", "acceptance", "ac", "acceptance criterion", "criteria"],
    type: ["type", "category", "requirement type", "classification", "kind"],
    priority: ["priority", "moscow", "importance"],
    links: ["traces to", "trace", "traces", "linked requirement", "linked requirements", "requirement ids", "requirement id(s)", "covers", "covers requirement", "parent", "epic link", "linked issues", "links", "related requirement", "related requirements", "story ids", "linked story", "linked stories", "requirement ids"],
    steps: ["steps", "test steps", "procedure"],
    expected: ["expected result", "expected", "expected results"],
    status: ["status", "state"],
    owner: ["owner", "stakeholder", "source", "requested by"],
  };

  function norm(h) { return String(h || "").toLowerCase().replace(/[_\-]+/g, " ").replace(/\s+/g, " ").trim(); }

  function mapColumns(headers) {
    const used = new Set(), map = {};
    for (const role of ["id", "acceptance", "type", "priority", "steps", "expected", "status", "owner", "text", "links"]) {
      for (const alias of ALIASES[role]) {
        const h = headers.find(x => !used.has(x) && norm(x) === alias);
        if (h) { map[role] = h; used.add(h); break; }
      }
    }
    if (!map.text) {
      const h = headers.find(x => !used.has(x) && /descr|requirement|story|summary|text/.test(norm(x)));
      if (h) { map.text = h; used.add(h); }
    }
    return map;
  }

  /** Decide whether a table holds requirements, user stories or test cases. */
  function classifyTable(headers, rows, name = "") {
    const n = norm(name);
    if (/test/.test(n)) return "tests";
    if (/stor|backlog|epic/.test(n)) return "stories";
    if (/req|brd|srs/.test(n)) return "requirements";
    const hs = headers.map(norm).join("|");
    if (/steps|expected/.test(hs)) return "tests";
    const map = mapColumns(headers);
    const sample = rows.slice(0, 20).map(r => String(r[map.text] || "")).join(" ").toLowerCase();
    if ((sample.match(/\bas an? [a-z]/g) || []).length >= 3 || /acceptance/.test(hs)) return "stories";
    return "requirements";
  }

  const ID_RE = /\b[A-Z][A-Z0-9]{0,7}-\d{1,5}\b/g;
  function idsIn(s) { return [...new Set(String(s || "").toUpperCase().match(ID_RE) || [])]; }

  function toItems(table, kind) {
    const map = mapColumns(table.headers);
    const prefix = { requirements: "REQ", stories: "US", tests: "TC" }[kind];
    return table.rows.map((r, i) => {
      const id = (r[map.id] || `${prefix}-${String(i + 1).padStart(3, "0")}`).toString().trim().toUpperCase();
      const text = String(r[map.text] || "").trim();
      return {
        id, kind, text,
        acceptance: map.acceptance ? String(r[map.acceptance] || "").trim() : null,
        type: String(r[map.type] || "").trim(),
        priority: String(r[map.priority] || "").trim(),
        links: idsIn(r[map.links]).filter(x => x !== id),
        steps: map.steps ? String(r[map.steps] || "") : "",
        expected: map.expected ? String(r[map.expected] || "") : "",
        raw: r,
      };
    }).filter(it => it.text);
  }

  // ---------- quality rules ----------
  const VAGUE = ["highly reliable", "highly available", "in a timely manner", "in a timely fashion", "easy to use", "easy-to-use", "user-friendly", "user friendly", "easy", "easily", "simple", "simply", "fast", "quick", "quickly", "efficient", "efficiently",
    "flexible", "robust", "intuitive", "seamless", "seamlessly", "adequate", "appropriate", "reasonable", "reasonably", "approximately",
    "large", "modern", "high performance", "high-performance", "minimal", "optimal", "optimized", "sufficient", "normal", "typical",
    "state of the art", "state-of-the-art", "best", "better", "improved", "enhanced", "convenient", "attractive", "nice", "clean", "smooth",
    "responsive", "scalable", "reliable", "secure", "timely", "promptly", "real time", "real-time", "as soon as possible", "asap", "several",
    "many", "few", "some", "various", "significant", "minimize", "maximize", "user experience", "relevant", "suitable", "proper", "properly"];
  const ESCAPES = ["if possible", "where possible", "when possible", "as appropriate", "if appropriate", "if necessary", "where necessary",
    "as much as possible", "to the extent possible", "ideally", "if feasible", "where applicable", "as required", "as needed", "try to", "attempt to"];
  const TBD = /\b(tbd|tbc|tba|todo|to be (?:determined|decided|confirmed|defined)|\?\?+|xxx+)\b/i;
  const OPEN_ENDED = /\b(etc\.?|and so on|and\/or so forth|including but not limited to|among others)(?=[\s.,;)]|$)/i;
  const WEAK = /\b(should|may|might|could|can|would)\b/i;
  const STRONG = /\b(shall|must|will)\b/i;
  const PASSIVE = /\b(shall|must|will|should)\s+be\s+(\w+ed|shown|sent|kept|made|given|taken|done|written|seen|known|held|set|run)\b(?![^.]*\bby\b)/i;
  const UNIVERSAL = /\b(always|never|100\s?%|everything|nothing|under no circumstances|in all cases|without exception)\b/i;
  const DESIGN = /\b(button|drop-?down|checkbox|radio button|pop-?up|modal|tab|click|sql|database table|stored procedure|api endpoint|json|xml|react|angular|java|python|excel macro|css|html|font|colour|color)\b/i;
  const NFR_HINT = /\b(performance|response time|respond|load|latency|availability|available|uptime|throughput|concurrent|scal|secure|security|encrypt|reliab|recover|backup|capacity|accessib|usab)\w*/i;
  const MEASURE = /\b\d+(?:[.,]\d+)?\s*(?:%|percent|ms|milliseconds?|s|sec|seconds?|minutes?|mins?|hours?|hrs?|days?|weeks?|months?|years?|users?|requests?|transactions?|tps|rps|gb|mb|kb|tb|items?|records?|times|x|characters?|attempts?|clicks?|steps?|aed|usd|\$)?(?![a-z])|\bwcag\s*2\.\d\b|\b(?:aes|tls|sha)[\s-]?\d+|\biso\s?\d{4,5}\b|\bpci[\s-]?dss\b|\bgdpr\b/i;

  const RULES = [
    { id: "TBD", name: "Unresolved placeholder", char: "Complete", sev: "high",
      why: "Contains TBD/TBC or a placeholder, so the requirement cannot be built or tested yet.",
      fix: "Agree the missing value with the owner and record who decided it and when." },
    { id: "VAGUE", name: "Vague or subjective term", char: "Unambiguous", sev: "high",
      why: "Words like these mean different things to different people and can't be tested.",
      fix: "Replace each vague word with a measurable target (number, unit, condition)." },
    { id: "NO_MEASURE", name: "Quality requirement without a measurable target", char: "Verifiable", sev: "high",
      why: "A performance, availability or security requirement needs a number, unit or standard to be testable.",
      fix: "Add a threshold, e.g. '95% of requests within 2 s at 500 concurrent users'." },
    { id: "ESCAPE", name: "Escape clause", char: "Verifiable", sev: "high",
      why: "Phrases like 'if possible' let the requirement be ignored, so it can never fail a test.",
      fix: "Decide whether it is required. If it is, remove the clause; if not, drop or deprioritise it." },
    { id: "MULTIPLE", name: "More than one requirement in one statement", char: "Singular", sev: "medium",
      why: "Several obligations in one line are hard to trace and test; one can pass while another fails.",
      fix: "Split into separate requirements, one obligation each." },
    { id: "WEAK_MODAL", name: "Weak or optional wording", char: "Verifiable", sev: "medium",
      why: "'Should', 'may' or 'can' leave it unclear whether this is mandatory.",
      fix: "Use 'shall' or 'must' for mandatory behaviour; move nice-to-haves to a separate priority." },
    { id: "PASSIVE", name: "No responsible actor (passive voice)", char: "Unambiguous", sev: "medium",
      why: "Passive wording hides who or what performs the action (the system, a user, another team?).",
      fix: "Name the actor: 'The system shall…' or 'The loan officer shall…'." },
    { id: "OPEN_ENDED", name: "Open-ended list", char: "Complete", sev: "medium",
      why: "'etc.' or 'including but not limited to' leaves the scope undefined.",
      fix: "List every item explicitly, or reference the document that holds the full list." },
    { id: "NO_AC", name: "Missing acceptance criteria", char: "Verifiable", sev: "high",
      why: "Without acceptance criteria nobody can agree when it is done.",
      fix: "Add Given/When/Then criteria covering the main path and at least one failure path." },
    { id: "STORY_FORMAT", name: "User story without role or benefit", char: "Complete", sev: "low",
      why: "A story should say who needs it and why ('As a … I want … so that …').",
      fix: "Rewrite as 'As a <role>, I want <capability>, so that <benefit>'." },
    { id: "UNIVERSAL", name: "Absolute word (always, never)", char: "Verifiable", sev: "low",
      why: "Absolutes are rarely true and impossible to prove; exceptions get missed.",
      fix: "Confirm there are no exceptions, or state them explicitly." },
    { id: "DESIGN", name: "Describes the solution, not the need", char: "Implementation-free", sev: "low",
      why: "Naming UI controls or technology fixes the design too early and limits options.",
      fix: "Describe the business capability; leave buttons, screens and technology to design." },
    { id: "TOO_LONG", name: "Too long to read as one requirement", char: "Singular", sev: "low",
      why: "Statements over 40 words usually hide several requirements or conditions.",
      fix: "Shorten, or split conditions into separate requirements." },
  ];
  const RULE = Object.fromEntries(RULES.map(r => [r.id, r]));
  const WEIGHT = { high: 25, medium: 10, low: 4 };
  const SHORT = { TBD: "TBD", VAGUE: "vague term", NO_MEASURE: "no target", ESCAPE: "escape clause", MULTIPLE: "several in one", WEAK_MODAL: "weak wording",
    PASSIVE: "no actor", OPEN_ENDED: "open list", NO_AC: "no criteria", STORY_FORMAT: "story format", UNIVERSAL: "absolute", DESIGN: "solution detail", TOO_LONG: "too long" };

  function findTerms(text, terms) {
    const low = " " + text.toLowerCase().replace(/[“”]/g, '"') + " ";
    const out = [];
    for (const t of terms) {
      const re = new RegExp("(^|[^a-z])" + t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "(?=[^a-z]|$)", "i");
      if (re.test(low)) out.push(t);
    }
    // keep the longest overlapping matches only ("user friendly" over "user")
    return out.filter(t => !out.some(o => o !== t && o.includes(t)));
  }

  function isStory(text) { return /^\s*as an?\s+/i.test(text); }

  function checkItem(item) {
    const t = item.text;
    const issues = [];
    const add = (id, evidence) => issues.push({ rule: id, evidence: evidence || "" });
    const story = item.kind === "stories" || isStory(t);
    const words = t.split(/\s+/).filter(Boolean).length;

    const tbd = t.match(TBD);
    if (tbd) add("TBD", tbd[0]);

    let vague = findTerms(t, VAGUE);
    // "secure"/"reliable" etc. are fine when a standard or number backs them up
    if (MEASURE.test(t)) vague = vague.filter(v => !["secure", "reliable", "real time", "real-time", "responsive", "scalable", "fast", "quick", "quickly", "timely", "promptly"].includes(v));
    if (vague.length) add("VAGUE", vague.join(", "));

    const nfr = /non[-\s]?functional|nfr|quality|performance|security|availability|usability/i.test(item.type) || NFR_HINT.test(t);
    if (nfr && !MEASURE.test(t) && !story && item.kind !== "tests") add("NO_MEASURE", (t.match(NFR_HINT) || [""])[0]);

    const esc = findTerms(t, ESCAPES);
    if (esc.length) add("ESCAPE", esc.join(", "));

    if (!story && item.kind !== "tests") {
      const modals = (t.match(/\b(shall|must|will|should)\b/gi) || []).length;
      const andVerb = /\b(shall|must|will|should)\s+(?:[\w'’,-]+\s+){0,8}?[\w'’-]+,?\s+(?:and|or)\s+(?:also\s+)?(?:shall\s+|must\s+)?(?:send|notify|generate|create|update|delete|store|display|calculate|validate|allow|email|log|export|print|approve|reject|lock|record|save|upload|download|check|verify|archive|block|alert)\b/i.test(t);
      if (modals >= 2 || /\band\/or\b/i.test(t) || andVerb) add("MULTIPLE", modals >= 2 ? `${modals} obligations` : (t.match(/\band\/or\b/i) ? "and/or" : "joined actions"));

      if (WEAK.test(t) && !STRONG.test(t)) add("WEAK_MODAL", t.match(WEAK)[0]);
      const pas = t.match(PASSIVE);
      if (pas) add("PASSIVE", pas[0]);
      const uni = t.match(UNIVERSAL);
      if (uni) add("UNIVERSAL", uni[0]);
      const des = t.match(DESIGN);
      if (des) add("DESIGN", des[0]);
    }

    const open = t.match(OPEN_ENDED);
    if (open) add("OPEN_ENDED", open[0]);

    if (story) {
      if (!/\bso that\b|\bin order to\b/i.test(t) || !/^\s*as an?\s+\w+/i.test(t)) add("STORY_FORMAT", "");
      if (item.acceptance !== null && !String(item.acceptance || "").trim()) add("NO_AC", "");
    }
    if (words > 40) add("TOO_LONG", `${words} words`);

    const score = Math.max(0, 100 - issues.reduce((s, i) => s + WEIGHT[RULE[i.rule].sev], 0));
    return { issues, score, rewrite: suggestRewrite(item, issues) };
  }

  const VAGUE_HINT = {
    "highly reliable": "available at least [N]% of each calendar month", "highly available": "available at least [N]% of each calendar month",
    "in a timely manner": "within [N] hours", "in a timely fashion": "within [N] hours",
    "easy to use": "usable by a first-time user, who completes [task] in under [N] minutes without help", "easy-to-use": "usable by a first-time user, who completes [task] in under [N] minutes without help",
    fast: "within [N] seconds", quick: "within [N] seconds", quickly: "within [N] seconds", "user-friendly": "so that a first-time user completes [task] in under [N] minutes without help",
    "user friendly": "so that a first-time user completes [task] in under [N] minutes without help", easy: "in at most [N] steps", easily: "in at most [N] steps",
    intuitive: "without training, as shown by [N]% task success in usability testing", secure: "to [standard, e.g. TLS 1.2+ / AES-256]",
    reliable: "with [N]% availability per month", scalable: "for up to [N] concurrent users", "real time": "within [N] seconds", "real-time": "within [N] seconds",
    timely: "within [N] hours", promptly: "within [N] minutes", "as soon as possible": "within [N] minutes", asap: "within [N] minutes",
    several: "[N]", many: "[N]", few: "[N]", some: "[N]", large: "up to [N] [unit]", approximately: "[value] ± [tolerance]",
    appropriate: "[named rule]", adequate: "[named threshold]", sufficient: "[named threshold]", responsive: "within [N] ms",
  };

  function suggestRewrite(item, issues) {
    if (!issues.length) return "";
    let s = item.text.trim();
    const ids = new Set(issues.map(i => i.rule));
    if (ids.has("ESCAPE")) for (const e of ESCAPES) s = s.replace(new RegExp(",?\\s*" + e.replace(/ /g, "\\s+") + ",?", "ig"), "");
    if (ids.has("WEAK_MODAL") && !isStory(s)) s = s.replace(/\b(should|may|might|could|can|would)\b/i, "shall");
    if (ids.has("VAGUE")) {
      for (const v of issues.find(i => i.rule === "VAGUE").evidence.split(", ")) {
        const hint = VAGUE_HINT[v] || `[measurable value instead of "${v}"]`;
        s = s.replace(new RegExp("\\b" + v.replace(/[-]/g, "[- ]") + "\\b", "i"), hint);
      }
    }
    if (ids.has("PASSIVE") && !/^the\s+(system|application|portal|platform|service)\b/i.test(s))
      s = "The system shall ensure that " + (s.charAt(0).toLowerCase() + s.slice(1)).replace(/\b(shall|must|will|should)\s+be\b/i, "are");
    if (ids.has("TBD")) s = s.replace(TBD, "[value agreed by owner, with date]");
    if (ids.has("OPEN_ENDED")) s = s.replace(OPEN_ENDED, "[complete list]");
    if (ids.has("NO_MEASURE") && !s.includes("[N]")) {
      const target = /encrypt|secur|protect|privacy|confidential/i.test(s) ? " using [standard, e.g. AES-256 at rest, TLS 1.2+ in transit]"
        : /availab|uptime|reliab/i.test(s) ? " for at least [N]% of each calendar month"
        : /fraud|check|audit|log/i.test(s) ? " on [which events], within [N] seconds"
        : " within [N] seconds for [N]% of requests at [N] concurrent users";
      s = s.replace(/\.?\s*$/, target + ".");
    }
    if (ids.has("MULTIPLE")) s = "Split into separate requirements: " + s;
    if (ids.has("STORY_FORMAT")) s = "As a [role], I want " + s.replace(/^as an?\s+[^,]+,\s*i want\s*/i, "") + (/so that/i.test(s) ? "" : ", so that [benefit].");
    return s.replace(/\s{2,}/g, " ").replace(/\s+([,.])/g, "$1").trim();
  }

  // ---------- similarity ----------
  const STOP = new Set("a an the and or of to in on for with by at from as is are be been being shall must will should may can could would this that these those it its their there then than when where which who whom whose into onto over under per via within without not no all any each every user users system".split(" "));
  function stem(w) { return w.replace(/(ations?|ings?|edly|ed|es|s|ly|ment|ments)$/, "").slice(0, 12); }
  function tokens(s) { return String(s).toLowerCase().replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter(w => w.length > 2 && !STOP.has(w) && !/^\d+$/.test(w)).map(stem); }

  function tfidf(docs) {
    const df = new Map();
    const toks = docs.map(d => tokens(d));
    toks.forEach(ts => new Set(ts).forEach(t => df.set(t, (df.get(t) || 0) + 1)));
    const n = docs.length;
    return toks.map(ts => {
      const tf = new Map();
      ts.forEach(t => tf.set(t, (tf.get(t) || 0) + 1));
      const v = new Map();
      let norm2 = 0;
      tf.forEach((c, t) => { const w = c * Math.log(1 + n / (df.get(t) || 1)); v.set(t, w); norm2 += w * w; });
      return { v, norm: Math.sqrt(norm2) || 1 };
    });
  }
  function cosine(a, b) {
    let s = 0;
    const [x, y] = a.v.size < b.v.size ? [a, b] : [b, a];
    x.v.forEach((w, t) => { const u = y.v.get(t); if (u) s += w * u; });
    return s / (a.norm * b.norm);
  }

  const NUM_UNIT = /(\d+(?:[.,]\d+)?)\s*(%|percent|ms|milliseconds?|seconds?|secs?|s\b|minutes?|mins?|hours?|hrs?|(?:business |working |calendar )?days?|weeks?|months?|years?|users?|attempts?|characters?|times|mb|gb|aed|usd)/gi;
  function unitKey(u) {
    u = u.toLowerCase();
    if (/^(ms|millisecond)/.test(u)) return "ms";
    if (/^(s|sec|second)/.test(u)) return "s";
    if (/^min/.test(u)) return "min";
    if (/^(h|hr|hour)/.test(u)) return "h";
    if (/days?$/.test(u)) return "day";
    if (/^(%|percent)/.test(u)) return "%";
    return u.replace(/s$/, "");
  }
  function fmtQty(q) { if (q.u === "%") return q.v + "%"; const u = q.u === "day" ? "day" : q.u; return `${q.v} ${u}${q.v !== 1 && /^(day|min|h|user|attempt|character|time)$/.test(u) ? "s" : ""}`; }
  function numbers(s) { return [...String(s).matchAll(NUM_UNIT)].map(m => ({ v: parseFloat(m[1].replace(",", ".")), u: unitKey(m[2]) })); }

  function findDuplicatesAndConflicts(reqs, opts = {}) {
    const dupT = opts.duplicateThreshold ?? 0.6, conT = opts.conflictThreshold ?? 0.3;
    const vecs = tfidf(reqs.map(r => r.text));
    const dups = [], conflicts = [];
    for (let i = 0; i < reqs.length; i++) {
      for (let j = i + 1; j < reqs.length; j++) {
        const sim = cosine(vecs[i], vecs[j]);
        if (sim < conT) continue;
        const a = numbers(reqs[i].text), b = numbers(reqs[j].text);
        const clash = a.find(x => b.some(y => y.u === x.u) && !b.some(y => y.u === x.u && y.v === x.v));
        const neg = /\b(shall|must) not\b/i.test(reqs[i].text) !== /\b(shall|must) not\b/i.test(reqs[j].text);
        if (clash) {
          const other = b.find(y => y.u === clash.u);
          conflicts.push({ a: reqs[i].id, b: reqs[j].id, similarity: +sim.toFixed(2), reason: `${fmtQty(clash)} vs ${fmtQty(other)}` });
        } else if (neg && sim >= 0.45) {
          conflicts.push({ a: reqs[i].id, b: reqs[j].id, similarity: +sim.toFixed(2), reason: "one says 'shall', the other 'shall not'" });
        } else if (sim >= dupT) {
          dups.push({ a: reqs[i].id, b: reqs[j].id, similarity: +sim.toFixed(2) });
        }
      }
    }
    return { duplicates: dups, conflicts };
  }

  // ---------- traceability ----------
  function buildTrace(reqs, stories, tests, opts = {}) {
    const suggestT = opts.suggestThreshold ?? 0.22;
    const reqIds = new Set(reqs.map(r => r.id));
    const storyIds = new Set(stories.map(s => s.id));
    const reqToStories = new Map(reqs.map(r => [r.id, new Set()]));
    const reqToTests = new Map(reqs.map(r => [r.id, new Set()]));
    const storyToTests = new Map(stories.map(s => [s.id, new Set()]));
    const brokenLinks = [];

    for (const s of stories) for (const l of s.links) {
      if (reqIds.has(l)) reqToStories.get(l).add(s.id);
      else brokenLinks.push({ from: s.id, to: l });
    }
    for (const r of reqs) for (const l of r.links) if (storyIds.has(l)) reqToStories.get(r.id).add(l);
    for (const t of tests) for (const l of t.links) {
      if (reqIds.has(l)) reqToTests.get(l).add(t.id);
      else if (storyIds.has(l)) storyToTests.get(l).add(t.id);
      else brokenLinks.push({ from: t.id, to: l });
    }

    const rows = reqs.map(r => {
      const st = [...reqToStories.get(r.id)];
      const viaStory = st.flatMap(s => [...(storyToTests.get(s) || [])]);
      const tc = [...new Set([...reqToTests.get(r.id), ...viaStory])];
      return { id: r.id, text: r.text, priority: r.priority, stories: st, tests: tc, covered: tc.length > 0 };
    });

    const linkedStories = new Set(rows.flatMap(r => r.stories));
    const linkedTests = new Set(rows.flatMap(r => r.tests));
    const orphanStories = stories.filter(s => !linkedStories.has(s.id)).map(s => s.id);
    const orphanTests = tests.filter(t => !linkedTests.has(t.id) && !t.links.some(l => storyIds.has(l) && linkedStories.has(l))).map(t => t.id);

    // suggestions: for uncovered requirements, propose the most similar stories/tests
    const all = [...reqs, ...stories, ...tests];
    const vecs = tfidf(all.map(x => x.text + " " + (x.acceptance || "") + " " + (x.expected || "")));
    const vecOf = new Map(all.map((x, i) => [x.kind + ":" + x.id, vecs[i]]));
    const suggestions = [];
    for (const row of rows) {
      if (row.covered && row.stories.length) continue;
      const rv = vecOf.get("requirements:" + row.id);
      const cand = [...stories, ...tests]
        .map(x => ({ id: x.id, kind: x.kind, sim: cosine(rv, vecOf.get(x.kind + ":" + x.id)) }))
        .filter(c => c.sim >= suggestT && !row.stories.includes(c.id) && !row.tests.includes(c.id))
        .sort((a, b) => b.sim - a.sim).slice(0, 3);
      cand.forEach(c => suggestions.push({ requirement: row.id, candidate: c.id, kind: c.kind, similarity: +c.sim.toFixed(2) }));
    }

    const covered = rows.filter(r => r.covered).length;
    return {
      rows, orphanStories, orphanTests, brokenLinks, suggestions,
      coverage: reqs.length ? covered / reqs.length : 0,
      storyToTests: Object.fromEntries([...storyToTests].map(([k, v]) => [k, [...v]])),
    };
  }

  function impact(reqId, analysis) {
    const row = analysis.trace.rows.find(r => r.id === reqId);
    if (!row) return null;
    const related = [
      ...analysis.similar.duplicates.filter(d => d.a === reqId || d.b === reqId).map(d => ({ id: d.a === reqId ? d.b : d.a, why: `possible duplicate (${Math.round(d.similarity * 100)}% similar)` })),
      ...analysis.similar.conflicts.filter(d => d.a === reqId || d.b === reqId).map(d => ({ id: d.a === reqId ? d.b : d.a, why: `possible conflict: ${d.reason}` })),
    ];
    return { requirement: reqId, stories: row.stories, tests: row.tests, related };
  }

  // ---------- full analysis ----------
  function analyze({ requirements = [], stories = [], tests = [] }, opts = {}) {
    const reviewed = [...requirements, ...stories].map(it => ({ ...it, ...checkItem(it) }));
    const reqReviewed = reviewed.filter(r => r.kind === "requirements");
    const storyReviewed = reviewed.filter(r => r.kind === "stories");
    const similar = findDuplicatesAndConflicts(requirements, opts);
    const trace = buildTrace(requirements, stories, tests, opts);
    const ruleCounts = {};
    reviewed.forEach(r => r.issues.forEach(i => { ruleCounts[i.rule] = (ruleCounts[i.rule] || 0) + 1; }));
    const verifiabilityRules = new Set(["VAGUE", "NO_MEASURE", "ESCAPE", "TBD", "NO_AC"]);
    const mean = a => a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0;
    const summary = {
      requirements: requirements.length, stories: stories.length, tests: tests.length,
      qualityScore: Math.round(mean(reqReviewed.map(r => r.score))),
      storyScore: Math.round(mean(storyReviewed.map(r => r.score))),
      testable: reqReviewed.length ? reqReviewed.filter(r => !r.issues.some(i => verifiabilityRules.has(i.rule))).length / reqReviewed.length : 0,
      clean: reqReviewed.filter(r => !r.issues.length).length,
      highIssues: reviewed.reduce((s, r) => s + r.issues.filter(i => RULE[i.rule].sev === "high").length, 0),
      coverage: trace.coverage,
      untested: trace.rows.filter(r => !r.covered).length,
      orphanStories: trace.orphanStories.length, orphanTests: trace.orphanTests.length,
      duplicates: similar.duplicates.length, conflicts: similar.conflicts.length,
      ruleCounts,
    };
    return { summary, reviewed, similar, trace, actions: actions(summary, reviewed, similar, trace) };
  }

  function actions(sum, reviewed, similar, trace) {
    const out = [];
    const reqs = reviewed.filter(r => r.kind === "requirements");
    const worst = reqs.filter(r => r.issues.some(i => RULE[i.rule].sev === "high")).sort((a, b) => a.score - b.score);
    if (similar.conflicts.length) out.push({ level: "high", title: `Resolve ${similar.conflicts.length} conflicting requirement pair${similar.conflicts.length > 1 ? "s" : ""}`,
      detail: similar.conflicts.slice(0, 3).map(c => `${c.a} vs ${c.b} (${c.reason})`).join("; "), next: "Ask the owners to agree one value before development starts." });
    const mustUntested = trace.rows.filter(r => !r.covered && /must|high|critical|p1|1/i.test(r.priority || ""));
    if (sum.untested) out.push({ level: mustUntested.length ? "high" : "medium", title: `${sum.untested} requirement${sum.untested > 1 ? "s have" : " has"} no test case`,
      detail: (mustUntested.length ? `${mustUntested.length} of them are high priority: ${mustUntested.slice(0, 5).map(r => r.id).join(", ")}` : trace.rows.filter(r => !r.covered).slice(0, 6).map(r => r.id).join(", ")),
      next: "Ask QA to add tests, starting with the high-priority ones; check the suggested links first." });
    if (worst.length) out.push({ level: "high", title: `Rewrite ${worst.length} requirement${worst.length > 1 ? "s" : ""} that can't be tested as written`,
      detail: worst.slice(0, 5).map(r => `${r.id} (${r.issues.map(i => SHORT[i.rule] || i.rule).join(", ")})`).join("; "), next: "Use the suggested rewrites as a starting point in the next refinement session." });
    const noAc = reviewed.filter(r => r.issues.some(i => i.rule === "NO_AC"));
    if (noAc.length) out.push({ level: "medium", title: `${noAc.length} user stor${noAc.length > 1 ? "ies have" : "y has"} no acceptance criteria`, detail: noAc.slice(0, 6).map(r => r.id).join(", "), next: "Add Given/When/Then criteria before the stories enter a sprint." });
    if (similar.duplicates.length) out.push({ level: "medium", title: `Merge ${similar.duplicates.length} likely duplicate pair${similar.duplicates.length > 1 ? "s" : ""}`, detail: similar.duplicates.slice(0, 4).map(d => `${d.a} ≈ ${d.b}`).join("; "), next: "Keep one wording and retire the other, updating links." });
    if (trace.orphanTests.length || trace.orphanStories.length) out.push({ level: "low", title: `Link ${trace.orphanStories.length} orphan stor${trace.orphanStories.length === 1 ? "y" : "ies"} and ${trace.orphanTests.length} orphan test${trace.orphanTests.length === 1 ? "" : "s"}`, detail: "Work with no requirement behind it is either missing a requirement or out of scope.", next: "Confirm scope with the product owner." });
    if (trace.brokenLinks.length) out.push({ level: "low", title: `Fix ${trace.brokenLinks.length} broken link${trace.brokenLinks.length > 1 ? "s" : ""}`, detail: trace.brokenLinks.slice(0, 5).map(b => `${b.from} → ${b.to}`).join("; "), next: "These point to IDs that do not exist (renamed or deleted)." });
    return out;
  }

  // ---------- exports ----------
  function csvEscape(v) { const s = String(v ?? ""); return /[",\n;]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }
  function toCSV(rows) { if (!rows.length) return ""; const h = Object.keys(rows[0]); return [h.join(","), ...rows.map(r => h.map(k => csvEscape(r[k])).join(","))].join("\n"); }
  function reviewRows(analysis) {
    return analysis.reviewed.map(r => ({ ID: r.id, Type: r.kind === "stories" ? "User story" : "Requirement", Text: r.text, Score: r.score,
      Issues: r.issues.map(i => RULE[i.rule].name + (i.evidence ? ` (${i.evidence})` : "")).join("; "), "ISO 29148 characteristic": [...new Set(r.issues.map(i => RULE[i.rule].char))].join(", "), "Suggested rewrite": r.rewrite }));
  }
  function traceRows(analysis) {
    return analysis.trace.rows.map(r => ({ Requirement: r.id, Text: r.text, Priority: r.priority, Stories: r.stories.join(" "), Tests: r.tests.join(" "), Status: r.covered ? "Covered" : "NOT TESTED" }));
  }

  const api = { parseCSV, mapColumns, classifyTable, toItems, idsIn, checkItem, suggestRewrite, tokens, tfidf, cosine, numbers,
    findDuplicatesAndConflicts, buildTrace, impact, analyze, RULES, RULE, toCSV, reviewRows, traceRows };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.ReqLens = api;
})(typeof window !== "undefined" ? window : globalThis);
