/* ReqLens UI: loads files, runs the engine, renders the review. */
(function () {
  "use strict";
  const R = window.ReqLens;
  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const pct = x => Math.round(x * 100) + "%";
  const SEV = { high: "Blocks testing", medium: "Needs clarifying", low: "Minor" };
  let A = null, DATA = null, openRow = null;

  // ---------- loading ----------
  function fromTables(tables) {
    const data = { requirements: [], stories: [], tests: [] };
    for (const t of tables) {
      if (!t.headers.length || !t.rows.length) continue;
      const kind = R.classifyTable(t.headers, t.rows, t.name);
      data[kind].push(...R.toItems(t, kind));
    }
    return data;
  }

  function loadSample() {
    const S = window.REQLENS_SAMPLE;
    run(fromTables(["requirements", "stories", "tests"].map(k => ({ ...R.parseCSV(S[k]), name: k }))), "sample");
  }

  async function readFiles(files) {
    const tables = [];
    for (const f of files) {
      if (/\.xlsx?$/i.test(f.name)) {
        if (!window.XLSX) { alert("Excel support needs an internet connection the first time. Save the sheet as CSV instead."); continue; }
        const wb = XLSX.read(await f.arrayBuffer(), { type: "array" });
        for (const name of wb.SheetNames) {
          const rows = XLSX.utils.sheet_to_json(wb.Sheets[name], { defval: "", raw: false });
          if (rows.length) tables.push({ headers: Object.keys(rows[0]), rows: rows.map(r => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, String(v)]))), name: wb.SheetNames.length > 1 ? name : f.name });
        }
      } else {
        tables.push({ ...R.parseCSV(await f.text()), name: f.name });
      }
    }
    const data = fromTables(tables);
    if (!data.requirements.length && !data.stories.length) { alert("No requirements or user stories found. The file needs a column such as 'Requirement', 'Description' or 'Summary'."); return; }
    run(data, files.length === 1 ? files[0].name : `${files.length} files`);
  }

  // ---------- render ----------
  function run(data, source) {
    DATA = data;
    A = R.analyze(data);
    $("#banner").hidden = source !== "sample";
    renderHead(source);
    renderKpis();
    renderActions();
    renderBars();
    fillRuleFilter();
    renderRows();
    renderTrace();
    renderImpactSelect();
  }

  function renderHead(source) {
    const s = A.summary;
    const mustUntested = A.trace.rows.filter(r => !r.covered && /must|high|critical/i.test(r.priority || "")).length;
    let h;
    if (s.tests && s.untested) h = `${s.untested} of ${s.requirements} requirements have no test${mustUntested ? `, including ${mustUntested} marked Must` : ""}`;
    else if (s.conflicts) h = `${s.conflicts} pair${s.conflicts > 1 ? "s" : ""} of requirements contradict each other`;
    else h = `${s.requirements - s.clean} of ${s.requirements} requirements need rewording before they can be tested`;
    $("#headline").textContent = h;
    $("#meta").textContent = `${source === "sample" ? "Sample project" : source} · ${s.requirements} requirements · ${s.stories} user stories · ${s.tests} test cases`;
  }

  function renderKpis() {
    const s = A.summary;
    const k = (label, value, sub, bad) => `<div class="kpi${bad ? " bad" : ""}"><span>${label}</span><b class="num">${value}</b><small>${sub}</small></div>`;
    const noAc = A.reviewed.filter(r => r.issues.some(i => i.rule === "NO_AC")).length;
    $("#kpis").innerHTML = [
      k("Quality score", s.qualityScore + "/100", `${s.clean} of ${s.requirements} clean`, s.qualityScore < 70),
      k("Testable as written", pct(s.testable), "no vague or open terms", s.testable < 0.8),
      s.tests ? k("Test coverage", pct(s.coverage), `${s.untested} requirement${s.untested === 1 ? "" : "s"} untested`, s.coverage < 0.9) : k("Test coverage", "–", "upload test cases"),
      k("Conflicts", s.conflicts, `${s.duplicates} likely duplicate${s.duplicates === 1 ? "" : "s"}`, s.conflicts > 0),
      s.stories ? k("Stories without criteria", noAc, `of ${s.stories} user stories`, noAc > 0) : k("Blocking issues", s.highIssues, "high severity", s.highIssues > 0),
    ].join("");
  }

  function renderActions() {
    $("#actions").innerHTML = A.actions.length ? A.actions.map(a =>
      `<li><span class="dot ${a.level}"></span><div><b>${esc(a.title)}</b><div class="d">${esc(a.detail)}</div><div class="n">${esc(a.next)}</div></div></li>`).join("")
      : `<li><span class="dot low"></span><div><b>Nothing urgent</b><div class="d">No conflicts, gaps or blocking wording issues found.</div></div></li>`;
  }

  function renderBars() {
    const counts = A.summary.ruleCounts;
    const rules = R.RULES.filter(r => counts[r.id]).sort((a, b) => counts[b.id] - counts[a.id]);
    const max = Math.max(1, ...rules.map(r => counts[r.id]));
    $("#bars").innerHTML = rules.length ? rules.map(r =>
      `<div class="t">${esc(r.name)}<small>${r.char} · ${SEV[r.sev]}</small></div><div><div class="bar ${r.sev}" style="width:${Math.max(4, counts[r.id] / max * 100)}%"></div></div><div class="v">${counts[r.id]}</div>`).join("")
      : `<p class="muted">No wording issues found.</p>`;
  }

  function fillRuleFilter() {
    const counts = A.summary.ruleCounts;
    $("#frule").innerHTML = `<option value="">All issues</option>` + R.RULES.filter(r => counts[r.id]).map(r => `<option value="${r.id}">${esc(r.name)} (${counts[r.id]})</option>`).join("");
  }

  function highlight(text, issues) {
    let out = esc(text);
    const terms = [];
    for (const i of issues) {
      if (!i.evidence || /obligations|joined actions|words$/.test(i.evidence)) continue;
      i.evidence.split(", ").forEach(t => terms.push({ t, high: R.RULE[i.rule].sev === "high" }));
    }
    terms.sort((a, b) => b.t.length - a.t.length);
    for (const { t, high } of terms) {
      const re = new RegExp("(?<![\\w>])(" + esc(t).replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/ /g, "\\s+") + ")(?![\\w<])", "i");
      out = out.replace(re, `<mark class="${high ? "h" : ""}">$1</mark>`);
    }
    return out;
  }

  const scoreCls = s => (s >= 85 ? "s-good" : s >= 60 ? "s-mid" : "s-bad");

  function renderRows() {
    const q = $("#q").value.trim().toLowerCase(), kind = $("#fkind").value, rule = $("#frule").value, sev = $("#fsev").value;
    const list = A.reviewed.filter(r =>
      (!kind || r.kind === kind) &&
      (!q || r.id.toLowerCase().includes(q) || r.text.toLowerCase().includes(q)) &&
      (!rule || r.issues.some(i => i.rule === rule)) &&
      (!sev || (sev === "clean" ? !r.issues.length : r.issues.some(i => R.RULE[i.rule].sev === sev))));
    list.sort((a, b) => a.score - b.score || a.id.localeCompare(b.id, undefined, { numeric: true }));
    $("#rows").innerHTML = list.map(r => {
      const chips = r.issues.map(i => `<span class="chip ${R.RULE[i.rule].sev}">${esc(R.RULE[i.rule].name)}</span>`).join("") || `<span class="ok">No issues</span>`;
      const row = `<tr class="item" data-id="${esc(r.id)}" tabindex="0" aria-expanded="${openRow === r.id}"><td class="id">${esc(r.id)}</td><td>${highlight(r.text, r.issues)}</td><td><span class="score ${scoreCls(r.score)}">${r.score}</span></td><td class="hide-sm">${chips}</td></tr>`;
      if (openRow !== r.id) return row;
      const why = r.issues.map(i => { const x = R.RULE[i.rule]; return `<div class="issue"><b>${esc(x.name)}</b>${i.evidence ? ` <span class="muted">(${esc(i.evidence)})</span>` : ""} · ${esc(x.char)} · ${SEV[x.sev]}<br>${esc(x.why)} <i>${esc(x.fix)}</i></div>`; }).join("");
      const ac = r.kind === "stories" ? `<div><b>Acceptance criteria:</b> ${r.acceptance ? esc(r.acceptance) : '<span class="no">none</span>'}</div>` : "";
      const rw = r.rewrite ? `<div class="rewrite"><span>Suggested starting point (fill in the [brackets])</span>${esc(r.rewrite)}</div>` : "";
      return row + `<tr class="detail"><td></td><td colspan="3"><div class="box">${why || '<span class="ok">Meets the wording checks.</span>'}${ac}${rw}</div></td></tr>`;
    }).join("") || `<tr><td colspan="4" class="muted">Nothing matches these filters.</td></tr>`;
  }

  function renderTrace() {
    const f = $("#tfilter").value;
    const rows = A.trace.rows.filter(r => !f || (f === "no" ? !r.covered : !r.stories.length));
    const has = { s: A.summary.stories > 0, t: A.summary.tests > 0 };
    $("#trows").innerHTML = rows.map(r => `<tr><td><span class="id">${esc(r.id)}</span><div class="muted" style="font-size:13px">${esc(r.text.slice(0, 110))}${r.text.length > 110 ? "…" : ""}</div></td><td>${esc(r.priority || "–")}</td><td>${r.stories.join(", ") || (has.s ? '<span class="no">none</span>' : "–")}</td><td>${r.tests.join(", ") || (has.t ? '<span class="no">none</span>' : "–")}</td><td>${has.t ? (r.covered ? '<span class="ok">Covered</span>' : '<span class="no">Not tested</span>') : "–"}</td></tr>`).join("");
    const li = (arr, f2) => arr.length ? `<ul>${arr.map(f2).join("")}</ul>` : `<p class="muted">None</p>`;
    $("#tlists").innerHTML = `
      <div><h3>Suggested links</h3><p class="muted" style="font-size:13px">Untested requirements and the closest unlinked story or test, by wording.</p>${li(A.trace.suggestions.slice(0, 12), s => `<li>${esc(s.requirement)} → ${esc(s.candidate)} (${Math.round(s.similarity * 100)}% similar)</li>`)}</div>
      <div><h3>Orphan stories and tests</h3><p class="muted" style="font-size:13px">Work with no requirement behind it: a missing requirement, or scope creep.</p>${li([...A.trace.orphanStories, ...A.trace.orphanTests], id => `<li>${esc(id)}</li>`)}</div>
      <div><h3>Broken links</h3><p class="muted" style="font-size:13px">Links to IDs that do not exist.</p>${li(A.trace.brokenLinks, b => `<li>${esc(b.from)} → ${esc(b.to)}</li>`)}</div>`;
  }

  function renderImpactSelect() {
    $("#ireq").innerHTML = DATA.requirements.map(r => `<option value="${esc(r.id)}">${esc(r.id)} · ${esc(r.text.slice(0, 80))}</option>`).join("");
    const firstConflict = A.similar.conflicts[0];
    if (firstConflict) $("#ireq").value = firstConflict.a;
    renderImpact();
  }

  function renderImpact() {
    const id = $("#ireq").value;
    const imp = R.impact(id, A);
    if (!imp) { $("#iout").innerHTML = ""; return; }
    const find = x => [...DATA.stories, ...DATA.tests, ...DATA.requirements].find(i => i.id === x);
    const line = x => { const it = find(x); return `<li><b>${esc(x)}</b> ${it ? esc(it.text.slice(0, 90)) : ""}</li>`; };
    $("#iout").innerHTML = `<div class="impact">
      <div><h3>User stories to update (${imp.stories.length})</h3>${imp.stories.length ? `<ul>${imp.stories.map(line).join("")}</ul>` : '<p class="muted">None linked</p>'}</div>
      <div><h3>Tests to re-run (${imp.tests.length})</h3>${imp.tests.length ? `<ul>${imp.tests.map(line).join("")}</ul>` : '<p class="no">No tests: a change here would go untested</p>'}</div>
      <div><h3>Related requirements (${imp.related.length})</h3>${imp.related.length ? `<ul>${imp.related.map(r => `<li><b>${esc(r.id)}</b> ${esc(r.why)}</li>`).join("")}</ul>` : '<p class="muted">None found</p>'}</div></div>`;
  }

  // ---------- export ----------
  function download(name, content, type) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([content], { type }));
    a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  function exportXlsx() {
    if (!window.XLSX) { alert("Excel export needs an internet connection the first time; use the CSV exports instead."); return; }
    const s = A.summary;
    const wb = XLSX.utils.book_new();
    const summary = [
      ["ReqLens review", new Date().toISOString().slice(0, 10)], [], ["Requirements", s.requirements], ["User stories", s.stories], ["Test cases", s.tests],
      ["Quality score (0-100)", s.qualityScore], ["Testable as written", pct(s.testable)], ["Test coverage", s.tests ? pct(s.coverage) : "n/a"],
      ["Conflicting pairs", s.conflicts], ["Likely duplicates", s.duplicates], [], ["Fix first"], ...A.actions.map(a => [a.level.toUpperCase(), a.title, a.detail, a.next]),
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(summary), "Summary");
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(R.reviewRows(A)), "Review");
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(R.traceRows(A)), "Traceability");
    const pairs = [...A.similar.conflicts.map(c => ({ Type: "Conflict", A: c.a, B: c.b, Detail: c.reason })), ...A.similar.duplicates.map(d => ({ Type: "Duplicate", A: d.a, B: d.b, Detail: `${Math.round(d.similarity * 100)}% similar` }))];
    if (pairs.length) XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(pairs), "Conflicts & duplicates");
    XLSX.writeFile(wb, "reqlens-review.xlsx");
  }

  // ---------- events ----------
  $("#upload").onclick = () => $("#file").click();
  $("#file").onchange = e => e.target.files.length && readFiles([...e.target.files]);
  ["#q", "#fkind", "#frule", "#fsev"].forEach(s => $(s).addEventListener("input", renderRows));
  $("#tfilter").onchange = renderTrace;
  $("#ireq").onchange = renderImpact;
  $("#rows").addEventListener("click", e => { const tr = e.target.closest("tr.item"); if (!tr) return; openRow = openRow === tr.dataset.id ? null : tr.dataset.id; renderRows(); });
  $("#rows").addEventListener("keydown", e => { if (e.key === "Enter" && e.target.matches("tr.item")) e.target.click(); });
  document.querySelectorAll(".tab").forEach(t => t.onclick = () => {
    document.querySelectorAll(".tab").forEach(x => x.setAttribute("aria-selected", x === t));
    document.querySelectorAll("[data-panel]").forEach(p => { p.hidden = p.dataset.panel !== t.dataset.tab; });
  });
  $("#xlsx").onclick = exportXlsx;
  $("#csvReview").onclick = () => download("reqlens-review.csv", "\uFEFF" + R.toCSV(R.reviewRows(A)), "text/csv");
  $("#csvTrace").onclick = () => download("reqlens-traceability.csv", "\uFEFF" + R.toCSV(R.traceRows(A)), "text/csv");
  let depth = 0;
  addEventListener("dragenter", e => { e.preventDefault(); depth++; document.body.classList.add("dragging"); });
  addEventListener("dragleave", () => { if (--depth <= 0) { depth = 0; document.body.classList.remove("dragging"); } });
  addEventListener("dragover", e => e.preventDefault());
  addEventListener("drop", e => { e.preventDefault(); depth = 0; document.body.classList.remove("dragging"); if (e.dataTransfer.files.length) readFiles([...e.dataTransfer.files]); });

  loadSample();
})();
