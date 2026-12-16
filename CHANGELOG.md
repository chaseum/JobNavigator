# Changelog

All notable changes to JobNavigator are documented here.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added
- **Résumé Library and Career Evidence** (`/profile`): onboarding is now "upload the résumés you already have", not "fill in a dossier". Drop in several historical résumé PDFs at once; the text is extracted in the request and the structuring runs as one background job. Each document is a `ResumeSource`, and `CandidateFactSource` records which uploads support each canonical fact, so every fact shows *Used in: resume-swe-2025.pdf*. Reconciliation is deterministic and never asks a model to decide: a compatible duplicate attaches its source and fills only empty fields, a newer résumé's extra bullets join the same canonical role, and a field two résumés state differently (a graduation date, a GPA) becomes a **conflict** you resolve yourself — the stored value is never overwritten. Entries are matched on normalised employer, title, school, degree, project and skill names rather than raw text, and an achievement is only ever compared with its own parent's. Imported facts stay unverified, with select-all bulk confirmation; **Add Fact** stays for whatever your résumés never said.
- **Role-family base résumés**: Software Engineering, Product / Technical PM and Data / ML (plus any you add in Settings › Advanced). A family base is a *view* of the same verified Career Evidence — which experience, projects and skills lead — not a second copy of the truth and never new wording. A job is classified into a family deterministically from its structured analysis, with a reason and an override on the job's Workspace, and its tailored résumé derives from that family's base. Classification is deliberately no part of Candidate Fit.
- **Jake's Resume template** (`backend/resume/templates/jakes`): Jake Gutierrez's MIT-licensed layout, vendored verbatim from [jakegut/resume](https://github.com/jakegut/resume) with its license and `SOURCE.md` (author, repository, Overleaf link, revision), and parameterised through the existing deterministic Jinja/LaTeX renderer. It is the default generated layout; an explicit template setting is kept. A regression test renders a realistic résumé, compiles it and asserts the headings, contact, experience and skills survive PDF text extraction.
- **Candidate fact database and Profile** (`/profile`): employment, internships, projects, research, skills with usage evidence, education, certifications, achievements, publications and links as typed rows with provenance ids (`experience_7`, `achievement_12`). Résumé import (PDF, base résumé or Persona) creates unverified facts that nothing uses until you verify them.
- **Structured LLM output**: `call_structured` validates every model reply against a pydantic schema: Ollama `format` at temperature 0, OpenAI `json_schema`, a forced Claude tool call. It has no silent fallback to another provider.
- **Role Match** (a job's Workspace, `/jobs/:id`): requirement extraction, evidence mapping to verified facts, a deterministic 0–100 score with visible components and configurable weights, a MATCHED / PARTIAL / MISSING / UNKNOWN matrix, and gap analysis with add-context. Uncited or dangling citations earn nothing; work authorization comes only from the user's answers.
- **LaTeX résumé pipeline**: a résumé plan from facts, bullet rewrites that cite `source_fact_ids`, machine checks plus a second model audit (unsupported claims block the PDF), a fixed template rendered and compiled locally, and Parser Health on the extracted PDF text. Includes a claim-by-claim diff review (accept, reject, regenerate, edit), immutable accepted versions, and output folders under `generated/`.
- **Overleaf**: `.tex`, PDF and ZIP export; optional Git-remote push and pull, with the token taken from the environment only.
- **Extension**: Role Match in the popup after Save Job; on application pages of saved jobs it uploads the accepted résumé, reuses Answer Bank answers, adds a label-only semantic field-mapping fallback, outlines fields needing review, offers "Save answer for future applications", and records the application. It never submits.
- **Answer Bank** (`/answer-bank`): equivalent wordings share one entry (aliases, intent, verified, last used). Protected questions (authorization, sponsorship, EEO, salary, attestations) are refused by the drafting endpoints unless the user saved a verified answer.
- **Dashboard** (`/dashboard`) and Settings › Copilot (weights, résumé template and policies, autofill fallback, Overleaf, and a per-feature *Where your data goes*).

### Changed
- **Each keyword job board runs in its own killable process.** LinkedIn, Indeed, Google and ZipRecruiter were one `scrape_jobs()` call wrapped in a thread, which gave no kill boundary — and `python-jobspy` 1.1.82 can hang paginating Indeed, stranding the whole search. Every board now runs as its own subprocess under a timeout (Settings › Advanced › Job board timeout, default 150 s); a board that hangs, crashes or 403s costs only itself and the rows the others returned are still stored.
- **Scraping no longer depends on the legacy CV scorer.** The post-scrape scoring sweep is contained on every path, so a scorer that raises or has no provider configured can no longer fail a successful search.
- Parser Health folds typographic quotes before comparing, so TeX rendering a typed `'` as `’` stops reading as a lost bullet.
- The backend image adds `texlive-latex-extra` and `texlive-fonts-extra` for the packages Jake's template loads, keeping `glyphtounicode` / `pdfgentounicode` so generated text stays extractable.
- Default LLM provider is **Ollama** on fresh installs, with no model assumed. `ollama_base_url` / `OLLAMA_BASE_URL` configure the endpoint, and Docker adds `host.docker.internal`.
- Applications have twelve stages (Saved → Analyzed → Résumé drafted → Ready to apply → Applied → OA → Recruiter screen → Interview → Final → Offer → Rejected / Withdrawn) and record the résumé version, the match score at application time, and the answers used. "Save as applied" on an application the extension prepared moves it to Applied instead of refusing a duplicate, and it finds the job by URL when company or title differ.
- 
- **Location and work-arrangement search** (base by @volkotyk, #10): every job gets a parsed country, region and city plus remote / hybrid / on-site flags; the Jobs tab has Location and Work filters with counts that narrow each other, and a badge on the row. A posting open in several places answers every one of them. The board's own location text is never rewritten.
- **Every handler we own now emits location, multi-location and arrangement from what the board returns:** Greenhouse splits multi-location names and reads offices; Workday reads `remoteType` and the detail's additional locations with no extra request; the generic page scraper reads the location line of each job card (Stripe, Coinbase, Brex, Cursor, ServiceNow, Bloomberg, IBM, Databricks, Apple, PayPal); Phenom multi-location and RemoteType; TalentBrew; Oracle HCM and Rippling secondary locations; a small Amazon handler. A normal company pass also fills these fields on postings scraped before, so existing rows catch up without a re-fetch.
- **Location menu** lists the busiest country first and its regions and cities by count; a city that is also its region's name is one entry.
- **Amazon handler:** the search page's `country[]` filter is translated to the key the JSON feed honours (`normalized_country_code[]`), so a US-filtered URL no longer returns the world.
- **Location parser hardened on a corpus of 642 real posting strings** (checked in as a golden-file test): lists, foreign city-region-country triples, hyphen triples, metro names, addresses, office labels, "Washington State", Georgia the country, a city gazetteer for "City, CA"; a held-out code must fit exactly one candidate country, so a cross-border posting never files a US city under Canada.
- **Codex CLI provider** (by @funstuie-bit, #8): use a ChatGPT subscription for scoring, tailoring, letters, autofill and email through `codex exec`. One-time `docker compose exec backend codex login --device-auth`; token usage is logged, cost counts as $0.
- Follow-up hardening: a login pre-check that names the fix instead of a 15-second 401 storm, `turn.failed` surfaced as the error (a usage-limit hit fails over to the fallback provider without retrying), a 5-minute timeout on both subscription CLIs, and at most two concurrent Codex processes on the shared login file.

- **Add a job to the feed from the Log modal** (by @volkotyk, #9): the Applications › Log modal's Status now offers New and Saved beside the stages; those write a feed job only (`POST /jobs/manual`, deduplicated against existing rows), and a ✦ Tailor trigger beside each base résumé saves the row and starts a tailored copy.

### Fixed
- **Extension: autofill could select the wrong option.** Options were matched by substring, so "male" matched "Female", "asian" matched "Caucasian", and a "no" to sponsorship matched "Yes, now or in the future" when that option came first. Matching is now whole words and skips negated phrases. Reload the extension to pick it up.
- **Auto-scoring and the daily digest on fresh installs** (by @volkotyk, #11): `cv_scores` is created as `json` on a new database, and comparing it with a `jsonb` literal aborted every auto-score pass after a scrape and every digest; both compare as text now. Run errors no longer store or return the failed SQL statement and its parameters.
- **Cover letters for hand-logged jobs** (by @volkotyk, #7): a job logged from Applications has no stored description, and generation refused it. The letter worker now resolves the text the way tailoring does (description, then a live fetch saved to the job, then the cached page); logging an application queues that fetch; the description backfill covers applied jobs.

## [2.0.0] — 2026-09-06

The new dashboard is the app at `http://localhost`; the previous one stays at `/classic` for one more release and old `/v2/…` links redirect. Upgrade: `git pull`, `docker compose up --build -d`.

### Security (extension 2.0.0)
- **Extension 2.0.0:** the header rules that let the Job Feed frame a posting (removing `X-Frame-Options` and `Content-Security-Policy`) applied to every page in the browser. They now apply only to sub-frames opened by the dashboard's own host, never to the dashboard's own responses (its cached-page reader is sandboxed by a CSP header), and follow the server URL set in the popup; top-level pages and frames opened by any other site keep their headers. Remove and reinstall the extension to pick it up.
- **Extension:** a "Posting preview" toggle in the popup (on by default) turns the frame rules off entirely; the feed then falls back to Open and cached snapshots. The presence marker the feed reads is set only on the dashboard's own host.
- **Extension:** messages are accepted only from the extension's own popup and content scripts, and other extensions can no longer connect to it. Structured autofill skips fields the user cannot see (hidden, zero-size or off-screen), so a page cannot collect the Persona through an invisible form.
- **Classic UI:** the cached-page iframes carry a real `sandbox` attribute instead of relying on the response header alone.
- **Compose:** the backend's port 8000 binds to loopback only; everything else goes through Caddy on port 80.

### 1 · Dashboard redesign
- **Built from primitives.** Every screen is composed from one layer of ~50 components painted from semantic tokens; a lint blocks any hand-written colour, font, radius or shadow.
- **Jobs** — feed with detail pane and full report, collapsible analysis rail, keyboard shortcuts, bulk actions with undo.
- **Activity states** — a report is never hidden by a run: rescoring and tailoring show in the report band ("Scoring 2 résumés · Tailoring from PM"), on the tabs, as ghost tabs for résumés without a report yet, and as a busy ✦ on the card; a tailored copy appears the moment the tailor ends, before its chained score.
- **Companies** — tiers A/B/C, health with acknowledge, per-company résumés and scoring depth.
- **Applications** — stage stepper, interviews, prep handover for an AI chat.
- **Résumés** — shelf, editor, tailoring review with per-change decline.
- **Cover Letters** — list and editor with voice and length presets.
- **Stats** — funnel, Sankey, timeline, LLM cost, run history.
- **Settings** — grouped sections, validated fields, autosave.
- **Feel** — one-settle rendering (no popping counters), warm-started rail counts, pollers that survive navigation and reload, optimistic lists, plain-language copy throughout.

### 2 · Extension AI-powered redesign
- Structured ATS autofill, field by field, from the Persona and Q&A bank.
- In-field AI drafts for free-text questions from the Navigator button.

### 3 · Themes and appearance
- **Appearance:** Light, Dark or System (follows the OS).
- **Themes:** Paper (default), Green Paper, Stone, V1 Style, Windows 98 — colours, fonts and shapes, both appearances, switched live with no reload or flash.
- **Windows 98** is a full recreation: bevels, title bars with window controls, Explorer-style rail, progress-bar loaders, 98 dropdowns and scrollbars. **Stone** is achromatic with Geist. **V1 Style** brings back the softer type of the old dashboard, with violet AI actions.

### 4 · OpenRouter and model management
- OpenRouter as a provider (every vendor with one key).
- Live model search for OpenAI, Anthropic and OpenRouter; a model catalog you can extend.
- Scoring-only provider/model override with automatic fallback.

### 5 · New aggregator: freehire.me
- Seventh discovery tier over freehire.me's open API; salary from its structured enrichment; preview runs and per-job filter reasons like every other source.

### 6 · Persona import
- Fill the Persona from a base résumé or a PDF in one step: contact details, résumé content and current company (overwrites previous values).

### 7 · Cron helper
- Schedule fields explain themselves as you type ("weekdays at 09:00 UTC · next Mon 07 Sep 09:00 (your time)") with presets: Hourly, Every 6 hours, Daily, Weekdays, Weekly, Monthly.
- Presets use day names so cron and APScheduler agree; the default H-1B refresh now runs on Sunday as intended.

### 8 · First run and shell
- Welcome tour on the first visit; sign-in works before any key is set.
- Rail health dot for "backend unreachable" and "last scrape run failed".
- Only one menu or select open at a time, app-wide.

### 9 · H-1B, health and pricing
- One visa cache with an h1bdata.info fallback.
- Scrape health alerts per company and search.
- Live LLM pricing on the Stats cost table; info popovers on board headers.

### 10 · Backend and reliability
- **Validation everywhere:** types, limits, ids, bulk updates and status transitions on every router; bad input never 500s and never leaks a stack trace.
- **Dedup:** the identity hash folds trailing slash, `www.`, scheme and parameter order; stored URLs untouched; one-shot backfill for existing rows.
- **Runs:** status reflects LLM outages; stale runs recovered on startup; seed migrations isolated per statement; per-source outcomes on search runs.
- **Settings:** validated on save with the scheduler reconfigured in place.
- **Tracked links:** secure tokens; `tel:` / `mailto:` links no longer rewritten.
- **Security:** résumé template names whitelisted; embedded pages sandboxed; auth endpoints rate-limited; `nosniff`, `frame-ancestors` and referrer headers; Telegram token kept out of logs; container log rotation. Backups still contain the settings table (API keys included): local, git-ignored, treat as secrets.
- **PDF export:** print rules stop a last line spilling onto a blank second page.
- **Fixes:** Ashby department filter; blank-key first-run sign-in.

### 11 · Testing
- Backend 2,175 tests (from ~770): contract, dedup property, concurrency, failure-injection and security suites; coverage 79 %.
- Frontend Vitest in Docker (160 tests) and a repeatable Playwright e2e suite (16 cases).
- Pixel and computed-style design gates; every theme step shipped with the default theme proven pixel-identical.

## [1.1.0] — 2026-08-16

### Added
- **Application Autofill** — generate a first-person answer to any free-text
  application question on any job site, straight from the Chrome extension.
  Focus a textarea, long text input, or rich-text editor and click the Navigator
  button; the answer is grounded in your **Persona** (contact, work
  authorization, preferences, résumé content) plus your saved **Q&A bank** — no
  résumé text is fed in. Review it in a popover with a live character counter and
  a length picker, then **Insert**, **Copy**, or **Save to bank** for reuse. The
  field button morphs pill → loader → check in place as the answer generates.
- Backend: `POST /api/autofill/answer` (persona-grounded, prompt-cached) and
  `POST /api/persona/qa-bank` (append to the reusable Q&A bank).
- Settings → AI: an **Application Autofill** section — LLM provider/model,
  default answer length, and an editable prompt.

## [1.0.0] — 2026-08-15

First stable release. Self-hosted job-hunt automation: scrape boards and career
pages, score jobs against your résumés with Claude, tailor résumés and cover
letters, capture LinkedIn roles via a Chrome extension, monitor Gmail for
replies, and manage it all from a React dashboard.

### Added
- **Discovery:** 6 scraping tiers — JobSpy (LinkedIn/Indeed/ZipRecruiter/Google),
  Levels.fyi, LinkedIn collections, Jobright.ai, direct career pages (auto-detects
  Workday, Greenhouse, Ashby, Lever, Oracle HCM, SmartRecruiters, Rippling, and
  more), and the "Navigator" Chrome extension. Two-layer dedup.
- **AI:** per-résumé scoring (5-criteria rubric, apply recommendations), grounded
  résumé tailoring and cover-letter generation, click-tracking tracer links.
- **Tracking:** Kanban application board, status-transition history, Gmail
  response monitoring, Telegram alerts/digests.
- **Dashboard:** React + Tailwind (dark mode), keyboard-driven Job Feed, editable
  settings (LLM providers/models, rubric, filters) — only secrets live in `.env`.

[Unreleased]: https://github.com/vesaias/JobNavigator/compare/v1.1.0...HEAD
[1.1.0]: https://github.com/vesaias/JobNavigator/compare/v1.0.0...v1.1.0
[1.0.0]: https://github.com/vesaias/JobNavigator/releases/tag/v1.0.0
