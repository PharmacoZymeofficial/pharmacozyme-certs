# Verify Portal Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Recipients find their certificate through a guided 3-step flow (program, name, result). Name search tolerates titles, dots and spacing. The portal is restyled to the PZ master design system.

**Architecture:**
- Name matching moves into a pure `lib/nameMatch.ts`, used by `/api/search-name`. When a program is chosen, that database's participants are matched in memory.
- One `components/find/*` flow, driven by a pure reducer in `lib/findFlow.ts` with URL state, replaces the duplicated General/Official search and card components.
- Design tokens, fonts and a local icon set land first, so every later task uses `pz-*` names.

**Tech Stack:** Next 16 (App Router), React 19, Tailwind v4 `@theme`, Firestore Admin, vitest (node env).

**Spec:** `docs/superpowers/specs/2026-11-26-verify-portal-redesign-design.md` (read with `../PZ-MASTER-DESIGN-SYSTEM.md`, Part 2).

## Global Constraints

- No new npm dependencies. Only fonts: Montserrat (700/800/900), Poppins (400/500/600), Fredoka.
- No background video, glass blur, gradient text, emoji icons, ALL CAPS labels, or card inside a card.
- Colours only via `pz-*` tokens. Never white on lime, never lime on white. Gold `#C9960A` only on the certificate page edge/seal.
- One lime (main) button in view per screen. Tap targets ≥ 44px. Text ≥ 15px. Inputs 16px, 52px tall.
- 390px phone first: 16px side margins, no horizontal scroll. PC content max 1320px.
- Public search results never include email or any field not returned today.
- Existing URLs keep working: `/verify?certId=`, `/verify?id=`, `/verify/[certId]`, `/certificate?certId=`, `/claim/[id]`.
- `prefers-reduced-motion`: no movement. Every screen works in light and dark.
- Read `node_modules/next/dist/docs/` for `next/font` and `useSearchParams` before Tasks 3 and 6 (`AGENTS.md`).

## Review Focus

1. **Name formatting.** "ansa saleem" must find "Dr.Ansa Saleem", "Dr  Ansa   Saleem" and "ANSA SALEEM". Pinned in Task 1 and Task 2.
2. **Pending participants.** A participant with no `certificateId` must not appear as a result. Pinned in Task 1 (`rankParticipants`).
3. **QR links.** A `?certId=` link must open straight on the result, never on step 1. Pinned in Task 4 (`initFlow`).
4. **Big programs.** A program with 800 participants must still return at most 20 rows, and only the public keys. Pinned in Task 1 and Task 2.
5. **Empty picker.** Zero live programs, or every cover failing to load, must show a helpful empty state or fallback tile, never a blank area. Pinned in Task 5's manual check.

---

### Task 1: Name matching library

**Files:**
- Create: `lib/nameMatch.ts`
- Test: `tests/nameMatch.test.ts`

**Interfaces:**
- Produces:
  - `normalizeName(v: unknown): string`
  - `nameTokens(v: unknown): string[]`
  - `matchScore(query: string, candidate: string): number`: 0 means no match, higher is better.
  - `rankParticipants<T extends { name?: string; certificateId?: string }>(query: string, list: T[], limit = 20): T[]`
  - `titleVariants(query: string): string[]`

- [ ] **Step 1: Write the failing tests**

```ts
expect(normalizeName("  Dr.Ansa   SALEEM ")).toBe("ansa saleem");
expect(normalizeName("Prof. Dr. Ali Khan")).toBe("ali khan");
expect(normalizeName("Drake Ali")).toBe("drake ali");
expect(matchScore("ansa saleem", "Dr.Ansa Saleem")).toBeGreaterThan(0);
expect(matchScore("saleem ansa", "Dr Ansa Saleem")).toBeGreaterThan(0);   // order-free
expect(matchScore("ans", "Dr Ansa Saleem")).toBeGreaterThan(0);           // word prefix
expect(matchScore("ansa x", "Dr Ansa Saleem")).toBe(0);                   // every query word must match
expect(matchScore("ansa saleem", "Ansa Saleem")).toBeGreaterThan(matchScore("ansa", "Ansa Saleem"));
// rankParticipants: hides missing certificateId, caps at limit, best match first
const list = [{ name: "Ansa Saleem", certificateId: "A" }, { name: "Dr Ansa", certificateId: "" },
              { name: "Ansa Saleemi", certificateId: "B" }];
expect(rankParticipants("ansa saleem", list).map(p => p.certificateId)).toEqual(["A", "B"]);
expect(rankParticipants("a", Array.from({ length: 50 }, (_, i) => ({ name: "Ali " + i, certificateId: String(i) })), 20)).toHaveLength(20);
expect(titleVariants("Ansa Saleem")).toEqual(expect.arrayContaining(["Dr Ansa Saleem", "Dr. Ansa Saleem", "Dr.Ansa Saleem"]));
expect(titleVariants("Dr Ansa")).not.toContain("Dr Dr Ansa");
```

- [ ] **Step 2: Run `npx vitest run tests/nameMatch.test.ts`.** Expected: FAIL (module not found).
- [ ] **Step 3: Implement.**
  - Normalising: lowercase, replace `[.,'"()\-_]` with a space, collapse whitespace, then strip leading titles `dr|prof|mr|mrs|ms|miss` repeatedly.
  - Scoring: each query token must be a prefix of a distinct candidate token. Score = sum of matched-token lengths, plus 100 when the normalised strings are equal.
  - Ranking: sort by score, ties by name.
  - `titleVariants`: title-cases the query, then for queries not already starting with a title adds "Dr ", "Dr. " and "Dr." prefixes. Keep this consistent with `normName_` in `apps-script.js`, but it is a separate copy: Apps Script can't import.
- [ ] **Step 4: Run the tests.** Expected: PASS.
- [ ] **Step 5: Commit:** `feat(search): order- and title-insensitive name matching`

### Task 2: Use the matcher in `/api/search-name`

**Files:**
- Modify: `app/api/search-name/route.ts` (scoped branch ~L100-145; global variant loop)
- Create: `lib/publicResult.ts` (the result-shaping function, so it can be tested)
- Test: `tests/publicResult.test.ts`

**Interfaces:**
- Consumes: `rankParticipants` and `titleVariants` from Task 1.
- Produces: `toPublicResult(p: ParticipantDoc, db: DbDoc, docId: string): PublicSearchResult`. Its keys are exactly the ones today's route returns: `id, uniqueCertId, recipientName, category, subCategory, topic, certType, issueDate, status, driveLink`.

- [ ] **Step 1: Write the failing test.** `toPublicResult` output keys equal that exact list. A participant doc carrying `email` and `customFields` must not leak either.
- [ ] **Step 2: Run it.** Expected: FAIL.
- [ ] **Step 3: Implement `toPublicResult`, then change the route:**
  - **`databaseId` given:** a single `participants` read using `.select("name","certificateId","status","issueDate","createdAt","driveLink")`, then `rankParticipants(name, docs, 20)`, then `toPublicResult`.
  - **No `databaseId`:** keep the prefix queries, but iterate `titleVariants(name)` instead of `nameVariants(name)`, then re-rank the merged results with `rankParticipants`.
  - Rate limit and the 2-character minimum stay as they are.
- [ ] **Step 4: Run `npx vitest run` and `npx tsc --noEmit`.** Expected: all pass.
- [ ] **Step 5: Manual check against prod data with `npm run dev`.** `GET /api/search-name?name=ansa%20saleem&databaseId=<PPC B3 COP id>` should return Dr Ansa Saleem.
- [ ] **Step 6: Commit:** `fix(search): find names regardless of titles, dots, spacing and word order`

### Task 3: Design foundation (tokens, fonts, icons, primitives)

**Files:**
- Modify: `app/globals.css` (`@theme`), `app/layout.tsx` (fonts)
- Create:
  - `components/ui/Icon.tsx`
  - `components/ui/Button.tsx`
  - `components/ui/TestTube.tsx`
  - `components/ui/Field.tsx`
- Test: `tests/testTube.test.ts` (pure helper only)

**Interfaces:**
- Produces:
  - Tailwind colours: `pz-offwhite, pz-surface, pz-soft, pz-deep, pz-ink, pz-muted, pz-mid, pz-border, pz-outline, pz-pale, pz-lime, pz-lime-hover, pz-solid-deep, pz-solid-forest, pz-solid-stage, pz-solid-stage-card, pz-solid-stage-line, pz-stage-ink, pz-stage-muted, pz-gold`.
    - Values come from the design system §3; dark values go under `@media (prefers-color-scheme: dark)`.
    - Font vars: `--font-display` (Montserrat), `--font-body` (Poppins), `--font-label` (Fredoka).
  - `<Icon name={IconName} size?={20} />` with `IconName = "search"|"check"|"badge-check"|"download"|"share"|"link"|"chevron-right"|"arrow-left"|"x"|"message-circle"|"folder"|"user"|"hash"|"alert-circle"|"lock"`.
    - `aria-hidden` unless a `label` prop is given.
    - Paths copied from Lucide v0.4xx, stroke 1.75.
  - `<Button variant="main"|"second"|"second-dark"|"quiet"|"text" loading? as?="a"|"button" />`
  - `<Field label hint? error? ...inputProps />`
  - `tubeFill(step: number, total: number): number` (0-100) and `<TestTube step total label />`.

- [ ] **Step 1: Write the failing test** for `tubeFill`: `(0,3)→0`, `(1,3)→33`, `(3,3)→100`, `(5,3)→100`, `(-1,3)→0`.
- [ ] **Step 2: Run it.** Expected: FAIL.
- [ ] **Step 3: Implement.**
  - Tokens and fonts first. Keep the old `--color-*` tokens, since the admin uses them.
  - Then the primitives, per design system §6: main button 52px lime with `pz-solid-deep` text, Montserrat 800, glow `0 10px 24px -10px rgba(90,180,50,.8)`, press scale .98; focus ring 2px `pz-mid` with 2px offset.
  - Tube per §6: 24px tall, flat left / round right, lime gradient `#A6EE83→#7ED957→#5FBF3A`, one mark per step, 1s ease-out fill, no animation under reduced motion.
- [ ] **Step 4: Run `npx vitest run` and `npm run build`.** Expected: PASS, build succeeds.
- [ ] **Step 5: Commit:** `feat(ui): PZ design tokens, fonts, icon set and base primitives`

### Task 4: Flow state (pure reducer + URL sync)

**Files:**
- Create: `lib/findFlow.ts`
- Test: `tests/findFlow.test.ts`

**Interfaces:**
- Produces:
  - `type FindState = { step: "program"|"name"|"id"|"result"; programId: string|null /* null = all */; query: string; certId: string }`
  - `initFlow(params: URLSearchParams): FindState`
  - `findReducer(s: FindState, a: FindAction): FindState`, where `FindAction = {type:"pickProgram", id: string|null} | {type:"setQuery", q: string} | {type:"useId"} | {type:"submitId", certId: string} | {type:"back"}`
  - `toParams(s: FindState): URLSearchParams`
  - `stepNumber(s: FindState): 1|2|3`

- [ ] **Step 1: Write the failing tests:**
  - `initFlow` of `certId=PZ-1` and of `id=PZ-1` both give `{step:"result", certId:"PZ-1"}`.
  - `program=abc&q=ali` gives `{step:"name", programId:"abc", query:"ali"}`.
  - Empty params give `step:"program"`.
  - `back` goes from name to program, from result to the previous step, and from id to name.
  - `pickProgram(null)` gives `step:"name"`, `programId:null`.
  - The `toParams`/`initFlow` round-trip is stable.
- [ ] **Step 2: Run it.** Expected: FAIL.
- [ ] **Step 3: Implement.** Pure, with no React imports.
- [ ] **Step 4: Run it.** Expected: PASS.
- [ ] **Step 5: Commit:** `feat(verify): pure guided-flow state with URL round-trip`

### Task 5: Program picker

**Files:**
- Create: `components/find/ProgramPicker.tsx`
- Create: `lib/programGroups.ts`
- Test: `tests/programGroups.test.ts`

**Interfaces:**
- Consumes: `PublicDatabase` from `/api/databases/public?category=` (fields as returned today), `coverUrl` from `lib/coverImage`, `Icon`, `Button`.
- Produces:
  - `groupPrograms(dbs: PublicDatabase[], filter: string): { featured: PublicDatabase|null; groups: { label: string; items: PublicDatabase[] }[] }`
    - `featured` is the newest item, but only when the filter is empty.
    - Groups are keyed by `subCategory` (blank → "Other programs") and sorted A-Z.
    - The filter matches name, subCategory or topic, case-insensitively, using `normalizeName`-style folding.
  - `<ProgramPicker category onPick={(id: string|null) => void} />`

- [ ] **Step 1: Write the failing tests** for `groupPrograms`: newest becomes `featured`; filter "cop" keeps only matching items and sets `featured: null`; blank subCategory goes to "Other programs"; empty input gives `{featured:null, groups:[]}`.
- [ ] **Step 2: Run it.** Expected: FAIL.
- [ ] **Step 3: Implement.**
  - `groupPrograms` first, then the component.
  - Layout: kicker "Step 1 of 3" (Fredoka); title "Which program was your certificate for?"; filter field "Search programs"; featured card (16:9 cover, no text over it); grouped rows (16px corners, 52px+, thumbnail, name, "{participantCount} certificates" in Fredoka); quiet button "I'm not sure which program", which calls `onPick(null)`.
  - Loading state: skeleton rows. Error state: "Programs didn't load." plus a "Try again" button. Zero programs: "No programs are open for verification yet." plus the WhatsApp text link.
  - Cover load failure falls back to a `pz-pale` tile with the `folder` icon.
- [ ] **Step 4: Run `npx vitest run`.** Expected: PASS. Manually check 0 programs, a failed cover, and 390px width.
- [ ] **Step 5: Commit:** `feat(verify): program picker with search, groups and featured program`

### Task 6: Name step, ID step, results, and the `FindCertificate` shell

**Files:**
- Create:
  - `components/find/NameStep.tsx`
  - `components/find/IdStep.tsx`
  - `components/find/ResultRows.tsx`
  - `components/find/FindCertificate.tsx`
- Modify: `app/verify/page.tsx`, `app/official/page.tsx`
- Delete (after `grep` shows no other importers): `components/VerifySearch.tsx`, `components/OfficialSearch.tsx`, `components/PublicDatabaseCards.tsx`, `components/OfficialDatabaseCards.tsx`

**Interfaces:**
- Consumes: Task 4 (`initFlow`, `findReducer`, `toParams`, `stepNumber`); Task 5 (`ProgramPicker`); Task 3 primitives; `/api/search-name?name=&databaseId=&category=`; `/api/verify?certId=&category=` (unchanged, including `mismatch` handling via `CrossCategoryHint`); `VerificationResult`.
- Produces: `<FindCertificate category: "General"|"Official" />`

- [ ] **Step 1: Build `FindCertificate`.**
  - State: `useReducer(findReducer, initFlow(searchParams))`.
  - On every state change: `router.replace("?" + toParams(s), { scroll: false })`.
  - Render: `<TestTube step={stepNumber(s)} total={3} label={`Step ${n} of 3`} />`, then the active step.
  - A "Back" text button with `arrow-left` on steps 2-3.
- [ ] **Step 2: Build `NameStep`.**
  - Title "Type your name". Shows the chosen program name with a "Change" text button.
  - Field label "Your name", hint "Type at least 2 letters. You can skip 'Dr'."
  - 350 ms debounce, then fetch. An `AbortController` cancels any stale request.
  - Text button: "Have a certificate ID? Enter it instead".
- [ ] **Step 3: Build `ResultRows`.**
  - Each row is a full-width link to `/certificate?certId=<id>`: name (Montserrat 800), program and issue date (Poppins), `chevron-right`.
  - Heading: "{n} matches. Tap yours."
  - No-match block, in this order: "No certificate found for “{q}”."; tips list (try only your first name / check the spelling / your certificate may be under a different program); quiet button "Search all programs" (only when a program is selected); WhatsApp link "Ask us on WhatsApp".
  - Error: "Search didn't work. Try again." Rate-limit (429): "Too many searches. Wait a minute and try again."
- [ ] **Step 4: Build `IdStep`.**
  - Field "Certificate ID", placeholder "e.g. PZ-PPC-B3-COP-064". Value is uppercased and trimmed.
  - Main button "Verify certificate".
  - The result renders `VerificationResult` (restyled in Task 7). Category mismatch renders `CrossCategoryHint`.
- [ ] **Step 5: Rewrite the pages.**
  - `app/verify/page.tsx` and `app/official/page.tsx` become: Navbar, then a stage band, then `<FindCertificate category=…/>`, then Footer.
  - Stage band: `pz-solid-stage`, title "Find your certificate" (Official page: "Find your official certificate"), lead "Pick your program, type your name, and open your verified certificate."
  - Remove the video and the scroll indicator. Keep the `FontLoadGate` and `Suspense` wrappers.
- [ ] **Step 6: Delete the four old components.**
  - Confirm with `grep -rn "VerifySearch\|OfficialSearch\|PublicDatabaseCards\|OfficialDatabaseCards" app components` that nothing else imports them.
  - Delete `public/videos/hero-*.mp4` only if nothing else references them.
- [ ] **Step 7: Run `npx vitest run`, `npx tsc --noEmit`, `npm run build`.** Expected: all pass. Manual run in dev:
  - Program → name → tap result → certificate page.
  - Browser Back walks back through the steps.
  - `/verify?certId=<real id>` opens on the result.
  - `/verify/<real id>` redirects and opens on the result.
  - At 390px, step 1 is visible without scrolling.
- [ ] **Step 8: Commit:** `feat(verify): guided find-your-certificate flow for General and Official`

### Task 7: Verification result, certificate page, navbar, footer

**Files:**
- Modify:
  - `components/VerificationResult.tsx`
  - `app/claim/ClaimContent.tsx`
  - `app/certificate/page.tsx` (fallback spinner)
  - `components/Navbar.tsx`
  - `components/Footer.tsx`
  - `components/verify/shared/CrossCategoryHint.tsx`

**Interfaces:**
- Consumes: Task 3 primitives and tokens. Props are unchanged on every file, so callers don't change.

- [ ] **Step 1: List every word, link and state** in the six files before editing (design system §12 step 1). Keep that list in the PR description.
- [ ] **Step 2: Restyle `VerificationResult`.**
  - Verified: `pz-pale` badge "Verified" with `badge-check`; name in Montserrat 900; program, ID (monospace) and issue date as label/value rows with thin lines, not boxes.
  - Main button "View certificate" goes to `/certificate?certId=`. Second button "Download PDF" appears when there is a `driveLink`. Text button copies the link.
  - Error/loading per §6 Messages.
- [ ] **Step 3: Restyle `ClaimContent`.**
  - Same words and actions (Download, Download PDF, the verify link, Share Link).
  - Desk layout: the certificate preview gets a thin gold `pz-gold` edge; the seal is the only other gold.
  - Exactly one lime button: "Download PDF".
  - The not-found state keeps "Certificate Not Found" and its `/verify` link.
- [ ] **Step 4: Restyle the navbar.** 80px, `pz-offwhite`. PharmacoZyme logo links to `https://pharmacozyme.com`. Pills: "Verification" (`/verify`) and "Official" (`/official`); the current one is forest with white text. "Support" (WhatsApp) is a text button. Phone: logo plus the same three items as 44px icon+label pills. No hamburger: there are only three items.
- [ ] **Step 5: Restyle the footer.** Deep green, logo, "Educating with Innovation", WhatsApp +92 370 0199429, copyright in `pz-stage-muted`. Keep the four existing `href="#"` links untouched (open item in the spec).
- [ ] **Step 6: Run `npm run build`.** Manual pass on every screen at 390px and 1440px, light and dark, plus reduced motion, against design system §13. Fix what fails.
- [ ] **Step 7: Commit:** `style(verify): result, certificate page, navbar and footer on the PZ design system`

### Task 8: Final verification

- [ ] **Step 1:** Run `npx vitest run`, `npx tsc --noEmit`, `npm run lint` (no new problems versus `main`), and `npm run build`.
- [ ] **Step 2:** Run Lighthouse (mobile) on `/verify` in a production build. Accessibility ≥ 95. LCP must be no worse than `main`; it should improve, since the video is gone.
- [ ] **Step 3:** Run the Review Focus list by hand against prod data: "ansa saleem" in PPC B3 COP, a pending participant, a QR `?certId=` link, the biggest program, and a program with no cover.
- [ ] **Step 4:** Update `CONTEXT.md` (Verifying section) to describe the scoped in-memory search and the new components.
