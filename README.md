# ReqLens

**Upload your requirements, user stories and test cases and see, in seconds, which requirements can't be tested as written, which contradict each other, and which have no test, all in the browser.**

[![CI](https://github.com/Harigovindbn/reqlens/actions/workflows/ci.yml/badge.svg)](https://github.com/Harigovindbn/reqlens/actions/workflows/ci.yml)

**Live demo:** https://harigovindbn.github.io/reqlens/ (opens with a sample project; your files never leave the browser)

![ReqLens on the sample loan-portal project](docs/screenshot.png)

## The business problem

PMI's survey of over 2,000 practitioners found that **nearly half of unsuccessful projects miss their goals because of poor requirements management**. Requirement defects are also the most expensive kind: one widely cited IBM estimate puts fixing a defect found in testing at about 15 times the cost of fixing it in design.

Most business analysts still write requirements in Word, Excel or Jira and review them by hand, the night before sign-off. The tools that check quality and traceability automatically (IBM DOORS, Jama Connect, QVscribe) are expensive enterprise licences, so most teams have none. The result is familiar:

- "The page should load fast" reaches development, and nobody can say whether 3 seconds passes.
- Two stakeholders write "within 3 seconds" and "within 10 seconds" for the same thing, and it is found in UAT.
- A "Must" requirement has no test case, and nobody notices until go-live.

ReqLens does the first review pass automatically, so the BA spends refinement time on decisions instead of proof-reading.

## What it does

| Step | What happens |
| --- | --- |
| **1. Upload** | Drop CSV or Excel exports: a BRD sheet, a Jira backlog, a test-case list, or one workbook with a sheet for each. Columns such as `ID`, `Requirement`, `Summary`, `Acceptance Criteria`, `Covers` or `Linked requirements` are recognised automatically. Nothing is uploaded to a server. |
| **2. Quality review** | Every requirement and user story is checked against the quality characteristics of **ISO/IEC/IEEE 29148** (unambiguous, verifiable, singular, complete, implementation-free) and INVEST for stories. There are 13 rules, including vague terms ("fast", "user-friendly"), quality requirements with no measurable target, escape clauses ("if possible"), TBD placeholders, several obligations in one sentence, weak modals ("should", "may"), passive voice with no actor, open lists ("etc."), stories without a role or benefit, and stories without acceptance criteria. Each finding shows the offending words, why it matters, how to fix it, and a **suggested rewrite** with `[brackets]` for the values to agree. |
| **3. Conflicts and duplicates** | Similar requirements (TF-IDF cosine similarity) that state different numbers for the same unit are flagged as **conflicts** ("3 s vs 10 s", "50% vs 40%"), as are pairs where one says "shall" and the other "shall not". Near-identical requirements are flagged as **duplicates**. |
| **4. Traceability matrix** | Builds requirement → user story → test case links, counting tests attached to a story. It lists **untested requirements** (high priority first), **orphan stories and tests** (work with no requirement behind it, often scope creep), and **broken links** to IDs that no longer exist. For untested requirements it **suggests the closest unlinked story or test** by wording. |
| **5. Change impact** | Pick a requirement to see the stories to update, the tests to re-run, and any related or conflicting requirements. |
| **6. Fix first** | A short, ranked action list: conflicts to resolve, untested Must requirements, requirements to rewrite, stories missing criteria, duplicates to merge. |
| **7. Export** | An Excel review pack (Summary, Review, Traceability, Conflicts & duplicates sheets) or CSV files, ready for the refinement meeting or stakeholder sign-off. |

![Requirement review with explanation and suggested rewrite](docs/review.png)

## How accurate is it?

The checker was measured on two labelled sets, where the planted or reviewer-identified issues are recorded in `sample/labels.json` and `sample/holdout_labels.json`.

| Set | What it is | Precision | Recall |
| --- | --- | ---: | ---: |
| Sample project | 42 requirements + 20 stories for a bank's loan portal; rules were developed against it | 94% (34/36) | 100% (34/34) |
| **Held-out set, first run** | 30 requirements for an e-commerce returns service, written and labelled *after* the rules were frozen | **100%** (20/20) | **74%** (20/27) |
| Held-out set after fixes | same set, after fixing the two gaps it exposed | 100% (21/21) | 78% (21/27) |

The held-out first run is the honest figure: **when ReqLens flags something, it is almost always a real issue, but it misses about a quarter of what a careful reviewer would raise.** It is a first-pass assistant, not a replacement for the BA. The first run also missed a conflict ("5 business days" vs "14 days") because "business days" was not parsed as a unit. That is now fixed, and so is "highly available/reliable" not counting as vague.

Known misses, kept visible on purpose:
- Several actions listed with commas ("calculate the refund, deduct the fee and post the credit note") are only caught when the verbs are in the built-in list.
- Context-dependent vagueness ("personal data shall be **protected**", "**useful** insights") is not detected.
- Two false alarms on the sample: "shall **never** approve…" is a valid hard rule but is flagged as an absolute, and a fraud-check requirement is flagged for a missing measurable target.

On the sample project, ReqLens reports **12 of 42 requirements with no test (9 of them "Must")**, **2 conflicts**, **1 duplicate**, **3 stories without acceptance criteria**, **1 orphan story, 3 orphan tests and 1 broken link**. All of these match the planted answers, and the suggested links correctly propose the unlinked test "Lock account after five failed logins" for REQ-010.

## Try it

- **Online:** open the live demo and drop your files in.
- **Locally:** download the repo and open `index.html` (no build, no install). Run `npm start` for a local server.
- **Sample files:** `sample/requirements.csv`, `sample/stories.csv` and `sample/tests.csv` show the expected shape. Any column names close to these work.

## How it works

- `engine.js` contains all logic: CSV parsing, column and table detection, the 13 rules, rewrite suggestions, TF-IDF similarity for duplicates, conflicts and suggested links, the traceability graph, impact analysis and exports. It runs unchanged in the browser and in Node.
- `app.js` and `index.html` are a minimal, light, single-page interface. Excel reading and writing uses SheetJS.
- `tests/engine.test.js` has 12 Node tests. They include the accuracy thresholds on both labelled sets and the exact traceability answers, so a rule change that hurts accuracy fails CI.
- `sample/make_sample.py` and `sample/holdout.py` regenerate the datasets and labels.

```
npm test
```

## Business analysis deliverables this supports

Requirements review before sign-off, a requirements traceability matrix (RTM), change-impact analysis for change requests, UAT readiness (every Must requirement has a test), backlog refinement (stories with acceptance criteria) and scope control (orphan work).

## How this was built

I designed and directed this project and built it with Claude (Anthropic's AI assistant) as a coding partner. The labelled datasets, the held-out evaluation and the accuracy figures above come from the tests in this repository and can be reproduced with `npm test`.

Harigovind B Nair · [LinkedIn](https://www.linkedin.com/in/harigovind-balan-nair-7b99b0373)
