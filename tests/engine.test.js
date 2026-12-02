const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const R = require("../engine.js");

const S = p => fs.readFileSync(path.join(__dirname, "..", "sample", p), "utf8");
const load = (file, kind) => R.toItems(R.parseCSV(S(file)), kind);
const sample = () => ({ requirements: load("requirements.csv", "requirements"), stories: load("stories.csv", "stories"), tests: load("tests.csv", "tests") });

function score(analysis, labels) {
  let tp = 0, fp = 0, fn = 0;
  for (const r of analysis.reviewed) {
    const got = new Set(r.issues.map(i => i.rule)), exp = new Set(labels.issues[r.id] || []);
    got.forEach(g => (exp.has(g) ? tp++ : fp++));
    exp.forEach(e => { if (!got.has(e)) fn++; });
  }
  return { tp, fp, fn, precision: tp / (tp + fp), recall: tp / (tp + fn) };
}

test("parses CSV with quotes, commas and semicolons", () => {
  const t = R.parseCSV('ID;Requirement\nREQ-1;"The system shall, if asked, say ""hi"""\n');
  assert.equal(t.rows.length, 1);
  assert.equal(t.rows[0].Requirement, 'The system shall, if asked, say "hi"');
});

test("recognises requirements, stories and tests from their columns", () => {
  for (const [f, kind] of [["requirements.csv", "requirements"], ["stories.csv", "stories"], ["tests.csv", "tests"]]) {
    const t = R.parseCSV(S(f));
    assert.equal(R.classifyTable(t.headers, t.rows, "upload.csv"), kind, f);
  }
});

test("flags classic requirement smells with evidence", () => {
  const c = R.checkItem({ kind: "requirements", text: "The report should be generated quickly, if possible, etc.", type: "", acceptance: null });
  const rules = c.issues.map(i => i.rule);
  for (const r of ["VAGUE", "WEAK_MODAL", "ESCAPE", "OPEN_ENDED", "PASSIVE"]) assert.ok(rules.includes(r), r);
  assert.ok(c.score < 50);
  assert.match(c.rewrite, /shall/);
  assert.doesNotMatch(c.rewrite, /if possible/i);
});

test("a well-written requirement passes clean", () => {
  const c = R.checkItem({ kind: "requirements", text: "The system shall lock the account after 5 failed login attempts.", type: "Functional", acceptance: null });
  assert.deepEqual(c.issues, []);
  assert.equal(c.score, 100);
});

test("measurable quality requirements are not flagged", () => {
  const c = R.checkItem({ kind: "requirements", text: "The portal shall return results within 2 seconds for 95% of requests.", type: "Non-functional", acceptance: null });
  assert.deepEqual(c.issues, []);
});

test("sample project: detection accuracy on the labelled set", () => {
  const labels = JSON.parse(S("labels.json"));
  const s = score(R.analyze(sample()), labels);
  assert.ok(s.precision >= 0.9, `precision ${s.precision}`);
  assert.ok(s.recall >= 0.9, `recall ${s.recall}`);
});

test("held-out set (different domain): no false alarms, most issues found", () => {
  const labels = JSON.parse(S("holdout_labels.json"));
  const a = R.analyze({ requirements: load("holdout_requirements.csv", "requirements") });
  const s = score(a, labels);
  assert.ok(s.precision >= 0.95, `precision ${s.precision}`);
  assert.ok(s.recall >= 0.7, `recall ${s.recall}`);
  assert.deepEqual(a.similar.conflicts.map(c => [c.a, c.b]), labels.conflicts);
});

test("finds the planted conflicts and duplicate", () => {
  const labels = JSON.parse(S("labels.json"));
  const a = R.analyze(sample());
  assert.deepEqual(a.similar.conflicts.map(c => [c.a, c.b]), labels.conflicts);
  assert.deepEqual(a.similar.duplicates.map(c => [c.a, c.b]), labels.duplicates);
});

test("traceability: untested requirements, orphans and broken links", () => {
  const labels = JSON.parse(S("labels.json"));
  const a = R.analyze(sample());
  assert.deepEqual(a.trace.rows.filter(r => !r.covered).map(r => r.id), labels.untested);
  assert.deepEqual(a.trace.orphanStories, labels.orphan_stories);
  assert.deepEqual(a.trace.orphanTests, labels.orphan_tests);
  assert.deepEqual(a.trace.brokenLinks.map(b => [b.from, b.to]), labels.broken_links);
  for (const [req, cand] of labels.expected_suggestions)
    assert.ok(a.trace.suggestions.some(s => s.requirement === req && s.candidate === cand), `${req} -> ${cand}`);
});

test("coverage counts tests linked through a user story", () => {
  const a = R.analyze(sample());
  const row = a.trace.rows.find(r => r.id === "REQ-022");
  assert.deepEqual(row.stories, ["US-008"]);
  assert.ok(row.tests.includes("TC-012"));
});

test("change impact lists downstream stories, tests and related requirements", () => {
  const a = R.analyze(sample());
  const imp = R.impact("REQ-020", a);
  assert.deepEqual(imp.stories, ["US-009"]);
  assert.deepEqual(imp.tests, ["TC-013"]);
  assert.ok(imp.related.some(r => r.id === "REQ-021" && /conflict/.test(r.why)));
});

test("exports review and traceability rows", () => {
  const a = R.analyze(sample());
  const csv = R.toCSV(R.traceRows(a));
  assert.match(csv.split("\n")[0], /^Requirement,Text,Priority,Stories,Tests,Status$/);
  assert.equal(csv.split("\n").length, 43);
  assert.ok(R.reviewRows(a).some(r => r["ISO 29148 characteristic"].includes("Verifiable")));
});
