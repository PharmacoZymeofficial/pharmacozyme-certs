# Automatic Certificates, Plan 1: Cert App Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The cert app can make, store and email one certificate when the academy sends a signed request, using fixed templates and stored signatures.

**Architecture:** New code lives in `lib/auto/` as small modules. The maker (`lib/auto/issue.ts`) is a step-by-step state machine whose outside work (Firestore, Drive, Sheet, email) is passed in, so it is tested without live services. Thin signed routes under `app/api/auto/` call it. One admin page holds signatures, template slots and the mode.

**Tech Stack:** Next.js 16 App Router, TypeScript, firebase-admin Firestore, pdf-lib + fontkit, Apps Script, Brevo, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-24-automatic-certificates-design.md`

Plan 2 (the academy: rules, tables, timer, screens) is written after this one is built, against its real interfaces. Plan 3 covers live batches.

## Global Constraints

- Read the matching guide in `node_modules/next/dist/docs/` before writing route or page code (AGENTS.md).
- Branch `auto-certificates`. Never push, merge to `main` or deploy without the owner's yes. Leave `AGENTS.md` out of commits.
- `.env.local` points at the LIVE Firestore. Tests and local checks use fakes; no local run may write to it.
- Never print secrets. Never log names, emails or signature data.
- Kinds: `course_completion`, `module_completion`, `workshop`, `webinar`, `excellence`, `master`.
- Field names, exact: `Program Title`, `Module Number`, `Module Title`, `Master Title`, `Signer Name`, `Signer Title`, `Issue Date`, `Quiz Place`, `Batch`.
- Signature: PNG, at most 300 KB. No public route returns it.
- Signed calls: HMAC-SHA256, `CERT_BRIDGE_SECRET`, refused after 5 minutes, refused when the secret is unset.
- Mode is `off`, `test` or `live`; the default and any unreadable value is `off`.
- Certificate IDs come from `newCertificateId()`. Links come from `buildCertificateUrl()`.
- Any code that writes participants calls `namesChanged(databaseId)`.
- Issue dates use the `Asia/Karachi` day, formatted like "December 24, 2026".
- Owner-facing text: short, plain words.
- Checks: `npx tsc --noEmit`, `npx vitest run`, `npm run build`.

## Review Focus

1. A student name starting with `=` or `@`: must reach the Sheet as plain text, never a formula. (Task 2)
2. A name or title the template font cannot print (Urdu, Arabic, emoji): stop with a reason, never print blanks. (Task 3)
3. The template font fails to load: retry later, never print in a substitute font. (Task 3)
4. The email service answers late or not at all: mark unsure, never send again by itself. (Task 8)
5. The admin deletes a certificate, then the academy asks again: it is not made or emailed again. (Task 8)

## Files

| File | Job |
|---|---|
| `lib/auto/types.ts` | Kinds, request parsing, keys, field values, required fields |
| `lib/fitText.ts` | Shrink and wrap text to a width |
| `lib/certificateRender.ts` | Signature drawing, fitting, strict mode |
| `lib/auto/signers.ts`, `lib/auto/settings.ts` | Stored signatures; mode, slots, sender |
| `lib/emailSend.ts` | Email HTML and Brevo sending, shared |
| `lib/auto/bridgeAuth.ts` | Signed request check |
| `lib/auto/prepare.ts` | Program lists and Sheet tabs |
| `lib/auto/issue.ts`, `lib/auto/issueDeps.ts` | The maker; its real services |
| `app/api/auto/{options,prepare,sample,issue}/route.ts` | Signed routes |
| `app/api/admin/auto/{signers,settings}/route.ts`, `app/admin/automatic/page.tsx` | Admin screen |

---

### Task 1: Bring in the Sheet row fix

**Files:** merge of `fix/sheet-row-matching`; no conflicts expected.

- [ ] **Step 1:** `git merge --no-ff fix/sheet-row-matching -m "merge: sheet row matching fix"`
- [ ] **Step 2:** Run `npx vitest run` and `npx tsc --noEmit`. Expected: all pass, including `tests/appsScriptRowMatch.test.ts`.

### Task 2: Kinds, requests and field values

**Files:** Create `lib/auto/types.ts`. Test `tests/autoTypes.test.ts`.

**Interfaces, produces:**
```ts
export const AUTO_KINDS: readonly ["course_completion","module_completion","workshop","webinar","excellence","master"];
export type AutoKind = (typeof AUTO_KINDS)[number];
export interface IssueRequest {
  kind: AutoKind; courseId: string; personId: string; programTitle: string;
  module: { id: string; number: number; title: string } | null;
  masterTitle: string; quizPlace: string; batch: string; // "" when unused
  studentName: string; email: string; signerId: string;
  allowResend: boolean; // an admin chose to resend an unsure email
}
export function parseIssueRequest(v: unknown): { ok: true; value: IssueRequest } | { ok: false; reason: string };
export function issueKey(r: Pick<IssueRequest, "kind" | "courseId" | "personId" | "module">): string;
export function programDocId(kind: AutoKind, courseId: string, moduleId: string | null): string;
export function programInfo(kind: AutoKind, programTitle: string, moduleNumber: number | null): { name: string; tab: string; subCategory: "Courses" | "Workshops" | "Webinars" };
export function autoFieldValues(r: IssueRequest, signer: { name: string; title: string }, issueDate: string): Record<string, string>;
export function missingTemplateFields(kind: AutoKind, positions: RenderPositions | undefined): string[];
export function issueDateText(now: Date): string;
```

- [ ] **Step 1: Write failing tests**
  - `parseIssueRequest` accepts a full module request; rejects an unknown kind, a bad email, a blank name, `module_completion` without a module, `master` without `masterTitle`, and ids containing `/`.
  - `studentName: "  =HYPERLINK(1)  Sara\u0000  Khan "` becomes `"HYPERLINK(1) Sara Khan"`; `"@Sara"` becomes `"Sara"`. The same cleaning applies to every printed text. Email is trimmed and lowercased.
  - Lengths: name 120, titles 200; longer is rejected.
  - `issueKey` is the same for two calls, and differs by person, course, module and kind; it matches `/^a_[0-9a-f]{40}$/`.
  - `programDocId("module_completion","c1","m1") === "auto_c1_module_completion_m1"`; without a module, `"auto_c1_workshop"`.
  - `programInfo("module_completion","Pharmacovigilance",3)` is `{ name: "Pharmacovigilance - Module 3 - COP", tab: "Module 3", subCategory: "Courses" }`. Course: tab `Course`, ends `COP`. Excellence: tab `Excellence`, ends `COE`. Master: tab `Master`, ends `MOP`.
  - `missingTemplateFields` returns the spec's table: for `module_completion` with an empty template, `["Program Title","Module Number","Module Title","Signer Name","Signature"]`; matching ignores case and outer spaces.
  - `issueDateText(new Date("2026-12-24T20:00:00Z")) === "December 25, 2026"`.
- [ ] **Step 2:** Run `npx vitest run tests/autoTypes.test.ts`. Expected: FAIL, module not found.
- [ ] **Step 3:** Implement. Key is SHA-256 of `kind|courseId|moduleId|personId`, first 40 hex characters.
- [ ] **Step 4:** Run again. Expected: PASS. Commit `feat(auto): certificate kinds and request rules`.

### Task 3: Signatures and fitted text on the PDF

**Files:** Create `lib/fitText.ts`. Modify `lib/certificateRender.ts`. Test `tests/fitText.test.ts`, `tests/certificateRenderAuto.test.ts`.

**Interfaces, produces:**
```ts
export function fitText(text: string, widthAt: (line: string, size: number) => number,
  o: { maxWidth: number; size: number }): { lines: string[]; size: number } | null;
// certificateRender.ts
// RenderCustomElement gains maxWidth?: number (percent of page width)
// RenderPositions gains signature?: { x: number; y: number; width: number; height: number } (percent; x,y = centre)
// RenderCertificateParams gains signaturePng?: Uint8Array; strict?: boolean
export class RenderProblem extends Error { retry: boolean }
```

- [ ] **Step 1: Write failing `fitText` tests** with `widthAt = (l, s) => l.length * s * 0.5`:
  - short text keeps its size on one line;
  - slightly long text stays on one line, no smaller than 70% of its size;
  - longer text becomes two lines split at a space, with the widest line as short as possible;
  - smallest size is `max(7, half the size)`; text that still does not fit, or one unbreakable long word, gives `null`.
- [ ] **Step 2: Write failing render tests** on a blank pdf-lib page:
  - strict: a bound field with no value throws `RenderProblem` naming the field, `retry: false`;
  - strict: `recipientName: "سارہ"` with a Latin font throws, `retry: false`;
  - strict: mocked `loadFontBytes` returning `null` for a named font throws, `retry: true`;
  - strict: a signature box without `signaturePng` throws; with a PNG the output loads and is larger;
  - strict: a 200-character title in a 40% box throws, `retry: false`;
  - not strict: existing calls without the new options still render, with no throw.
- [ ] **Step 3:** Run both. Expected: FAIL.
- [ ] **Step 4:** Implement. Check characters with `PDFFont.getCharacterSet()`. In strict mode a bound box without `maxWidth` uses 90. Two lines sit 0.6 of the size above and below `y`. Draw the signature with `scaleToFit`. In strict mode the custom element and QR `catch` blocks must rethrow.
- [ ] **Step 5:** Run both, then the whole suite. Expected: PASS. Commit `feat(render): signatures, fitted text and strict mode`.

### Task 4: Stored signatures and settings

**Files:** Create `lib/auto/signers.ts`, `lib/auto/settings.ts`, `app/api/admin/auto/signers/route.ts`, `app/api/admin/auto/settings/route.ts`. Test `tests/autoSettings.test.ts`.

**Interfaces, produces:**
```ts
export interface SignerSummary { id: string; name: string; title: string; hasSignature: boolean }
export function checkSignaturePng(bytes: Uint8Array): string | null; // plain-words problem, or null
export async function listSigners(): Promise<SignerSummary[]>; // never includes the image
export async function getSigner(id: string): Promise<{ id: string; name: string; title: string; png: Uint8Array | null } | null>;
export type AutoMode = "off" | "test" | "live";
export interface AutoSettings {
  mode: AutoMode; testEmails: string[]; sender: string;
  slots: Partial<Record<AutoKind, string>>; bySubCategory: Record<string, string>; sheetEditors: string[];
}
export function readSettings(raw: unknown): AutoSettings; // pure, safe defaults
export async function getAutoSettings(): Promise<AutoSettings>;
export function emailAllowed(s: AutoSettings, email: string): boolean;
```

- [ ] **Step 1: Write failing tests**
  - `readSettings(undefined)` gives mode `off`, no slots, `sheetEditors: ["pz.academy9@gmail.com"]`; mode `"LIVE"` or any unknown value gives `off`.
  - `emailAllowed`: off never; test only for listed emails, ignoring case and spaces; live always.
  - `checkSignaturePng`: refuses a JPEG, over 300 KB, and over 3000 pixels on a side; accepts a small PNG.
  - `listSigners` with a faked database returns no `pngBase64` key.
  - Settings `PUT` refuses a slot whose template misses required fields and names them; refuses `live` with no sender; refuses a sender missing from `BREVO_SENDERS`.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement. Collections `certSigners`, document `certSettings/automatic`. Reading needs `requireAdmin`; changing anything needs `requireSuperAdmin`. Signer image is served only by `GET /api/admin/auto/signers?id=` with `Cache-Control: no-store`. Deleting a signer is a soft hide, so old certificates can still be remade.
- [ ] **Step 4:** Run. Expected: PASS. Commit `feat(auto): stored signatures and settings`.

### Task 5: Admin screen and template editor

**Files:** Create `app/admin/automatic/page.tsx`. Modify `components/AdminSidebar.tsx`, `app/admin/templates/page.tsx`, `app/api/templates/preview/route.ts`.

- [ ] **Step 1:** Page "Automatic certificates", in the existing admin style, with three parts:
  - *Signatures:* name, title, PNG upload, picture preview, hide.
  - *Fixed templates:* one picker per kind, showing "Ready" or "Missing: Module Title, Signature"; a second list for the other program types.
  - *Sending:* Off / Test / Live, test emails, sender, Sheet editors. Live asks for confirmation: "Real students will get emails."
- [ ] **Step 2:** Template editor: "Add signature box" (move and resize, width and height sliders); a "Certificate detail" list that fills `sourceField` with the exact field names; a "Maximum width (%)" slider.
- [ ] **Step 3:** Preview draws a placeholder signature. Without test values it uses long samples, such as a 70-character title, so tight boxes show up early.
- [ ] **Step 4:** Run `npx tsc --noEmit` and `npm run build`. Expected: clean. With Firestore faked, look at both screens at phone and desktop width. Commit `feat(admin): automatic certificates screen and signature box`.

### Task 6: One shared email sender

**Files:** Create `lib/emailSend.ts`. Modify `app/api/send-email/route.ts`. Test `tests/emailSend.test.ts`.

**Interfaces, produces:**
```ts
export const BREVO_SENDERS: Record<string, { name: string; apiKey: string | undefined; statsKey: string }>;
export function escapeHtml(s: string): string;
export function buildEmailHtml(p: { name: string; certificateId: string; emailMessage: string; driveLink?: string; pdfBase64?: string; email: string; orgName: string; heading?: string }): string;
export type SendOutcome = "sent" | "limit" | "refused" | "unsure";
export async function sendCertificateEmail(p: { sender: string; toEmail: string; toName: string; subject: string; html: string; pdfBase64: string; fileName: string }): Promise<{ outcome: SendOutcome; detail: string }>;
```

- [ ] **Step 1: Write failing tests**
  - a name of `<img src=x onerror=1>` appears escaped in the HTML, including where `[Name]` is replaced in a message; the admin's own message HTML is unchanged;
  - `heading` defaults to "Certificate of Achievement";
  - outcomes with a mocked `fetch`: 201 `sent`; 402 and 429 `limit`; 400, 401, 403 `refused`; 500, a network error and a 20-second timeout `unsure`; missing API key `refused` without calling `fetch`.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Move the sender map, HTML builder and Brevo call out of the route; the route imports them and keeps its responses.
- [ ] **Step 4:** Run all tests. Expected: PASS. Commit `refactor(email): shared sender with safe names`.

### Task 7: Signed calls and program lists

**Files:** Create `lib/auto/bridgeAuth.ts`, `lib/auto/prepare.ts`, `app/api/auto/options/route.ts`, `app/api/auto/prepare/route.ts`. Modify `apps-script.js`, `.env.example`. Test `tests/bridgeAuth.test.ts`, `tests/autoPrepare.test.ts`, `tests/appsScriptAutoSheet.test.ts`.

**Interfaces, produces:**
```ts
export function signBridge(secret: string, timestamp: string, path: string, body: string): string; // hex
export async function readBridgeRequest(req: Request, now?: number): Promise<{ ok: true; body: unknown } | { ok: false; response: Response }>;
export interface PrepareRequest { courseId: string; programTitle: string; items: { kind: AutoKind; module: IssueRequest["module"] }[] }
export async function prepareProgram(r: PrepareRequest, deps: PrepareDeps): Promise<{ sheetId: string; lists: { id: string; tab: string }[] }>;
```
Headers: `x-pz-timestamp` (milliseconds), `x-pz-signature`. Signed text: `timestamp.path.body`.
`POST /api/auto/options` returns `{ mode, kinds: Record<AutoKind, { ready: boolean; missing: string[] }>, signers: SignerSummary[] }`.
Apps Script action `prepareAutoSheet({ spreadsheetId?, title, tabs, editors })` returns `{ success, spreadsheetId }`.

- [ ] **Step 1: Write failing auth tests:** a good request passes; a changed body, another path, a 6-minute-old or 6-minute-future timestamp, a missing header and an unset or under-32-character secret are all refused with 401 and no detail.
- [ ] **Step 2: Write failing prepare tests** with fake deps: the first call makes one Sheet and one list per item with `isLive: false`, `linkedSheet: true`, `autoKind`; the second call changes nothing; a new module adds one list and one tab in the same Sheet; two calls at once make one Sheet.
- [ ] **Step 3: Write failing Apps Script tests** in the style of `tests/appsScriptRowMatch.test.ts`: `setSharing` is never called; each editor is added once; missing tabs get headers; existing tabs are untouched.
- [ ] **Step 4:** Run. Expected: FAIL.
- [ ] **Step 5:** Implement. `autoPrograms/{courseId}` holds the Sheet id and a 90-second lease. Add `prepareAutoSheet` to `SHEET_WRITE_ACTIONS_`. Apps Script errors come back as HTTP 200 with `error`; treat them as failures.
- [ ] **Step 6:** Run. Expected: PASS. Commit `feat(auto): signed calls and program lists`.

### Task 8: The certificate maker

**Files:** Create `lib/auto/issue.ts`. Test `tests/autoIssue.test.ts`.

**Interfaces, produces:**
```ts
export type EmailState = "none" | "sending" | "sent" | "limit" | "unsure" | "refused";
export interface AutoRecord {
  key: string; request: IssueRequest; databaseId: string; certId: string; issueDate: string;
  driveLink: string; driveFileId: string; sheetDone: boolean; emailState: EmailState; leaseUntil: number;
}
export interface IssueResult {
  status: "done" | "retry" | "needs_you" | "email_unsure" | "refused";
  certId: string; url: string; steps: { drive: boolean; sheet: boolean; email: EmailState }; reason: string;
}
export interface IssueDeps {
  now(): Date; settings(): Promise<AutoSettings>;
  signer(id: string): Promise<{ name: string; title: string; png: Uint8Array | null } | null>;
  claim(r: IssueRequest, key: string): Promise<{ record: AutoRecord } | { busy: true } | { missingList: true }>;
  save(key: string, patch: Partial<AutoRecord>): Promise<void>;
  render(rec: AutoRecord, templateId: string): Promise<Uint8Array>;
  uploadDrive(rec: AutoRecord, pdf: Uint8Array): Promise<{ link: string; fileId: string }>;
  writeSheet(rec: AutoRecord): Promise<void>;
  sendEmail(rec: AutoRecord, pdf: Uint8Array, sender: string): Promise<{ outcome: SendOutcome; detail: string }>;
  markIssued(rec: AutoRecord, live: boolean): Promise<void>; // participant, certificate, isLive
}
export async function issueCertificate(r: IssueRequest, deps: IssueDeps): Promise<IssueResult>;
```

- [ ] **Step 1: Write failing tests** with an in-memory fake that records calls:
  - all steps succeed: order is claim, render, drive, email, sheet; `done`; one email;
  - the same request again: `done`, same `certId`, no new render, upload or email;
  - mode off, or test with an unlisted email: `refused`, and `claim` is never called;
  - no slot, no signer or no signature: `needs_you`, and `claim` is never called;
  - Drive fails: `retry`, no email; the next call keeps the `certId` and finishes;
  - Sheet fails: the email is still sent, result `retry`; the next call writes only the Sheet;
  - `emailState` is saved as `sending` before `sendEmail` is called;
  - outcome `unsure`: `email_unsure`; the next call sends nothing; with `allowResend: true` it sends once;
  - a record found in `sending` with an expired lease: `email_unsure`, nothing sent;
  - outcome `limit`: `retry`; outcome `refused`: `needs_you`;
  - busy: `retry` with reason "Already being made";
  - `RenderProblem` with `retry: false` gives `needs_you` with its message; with `retry: true` gives `retry`;
  - a finished record whose certificate was deleted by an admin still returns `done` and makes nothing;
  - `markIssued` gets `live: false` in test mode.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement. The Sheet is written after the email so one write carries the final "Emailed" value; a Sheet failure never blocks the email. Always release the lease at the end.
- [ ] **Step 4:** Run. Expected: PASS. Commit `feat(auto): certificate maker`.

### Task 9: Real services and routes

**Files:** Create `lib/auto/issueDeps.ts`, `app/api/auto/issue/route.ts`, `app/api/auto/sample/route.ts`. Test `tests/autoIssueDeps.test.ts`.

**Interfaces, consumes:** `IssueDeps`, `readBridgeRequest`, `renderCertificatePdf`, `fetchTemplatePdf`, `callAppsScript`, `sendCertificateEmail`.

- [ ] **Step 1: Write failing tests** with a faked Firestore:
  - `claim` writes `autoCertificates/{key}`, participant `{key}` and certificate `{key}` in one transaction; a second `claim` within 90 seconds is `busy`; after that it returns the same record;
  - the participant carries `autoFields`, `signerId`, `certificateId`; the certificate has the fields `CertificateGenerator.tsx` writes today, plus `auto: true`;
  - `namesChanged` is called with the list id after `claim` and after `markIssued`;
  - `uploadDrive` and `writeSheet` throw when Apps Script answers `{ error }`;
  - `markIssued(…, false)` leaves `isLive` alone; `true` sets it;
  - the issue route returns 401 for an unsigned call, with nothing read from Firestore.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement. `export const maxDuration = 60`. Subject: "Your certificate: {program title}". `sample` renders with a sample name and returns the PDF; it writes nothing. Add activity log entries with counts only.
- [ ] **Step 4:** Run. Expected: PASS. Commit `feat(auto): issue and sample routes`.

### Task 10: Remaking by hand, and wording

**Files:** Modify `components/CertificateGenerator.tsx`, `app/api/certificates/render/route.ts`, `lib/types.ts`, `lib/programLabel.ts`, `app/why/page.tsx`. Test `tests/programLabel.test.ts`, `tests/renderRoute.test.ts`.

- [ ] **Step 1: Write failing tests**
  - the render route, given `signerId`, passes that signer's PNG to the renderer;
  - `lookupBoundValue({ ...customFields, ...autoFields }, "Module Title")` still finds the value after a Sheet sync replaced `customFields` with `{}`;
  - `programLabel({ name: "Pharmacovigilance - Module 3 - COP", topic: "Pharmacovigilance" })` gives title `Pharmacovigilance` and facts `["Certificate of Completion", "Module 3"]`.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement. The generator sends both field sets and the signer id, and preselects `slots[database.autoKind]`, else `bySubCategory[database.subCategory]`. Replace "Certificate of Participation" with "Certificate of Completion" in `programLabel.ts` and `/why`.
- [ ] **Step 4:** Run `npx vitest run`, `npx tsc --noEmit`, `npm run build`. Expected: all clean. Commit `feat(auto): remake by hand and completion wording`.

### Task 11: Owner steps

**Files:** Create `docs/superpowers/plans/2026-12-24-auto-certificates-1-owner-steps.md`. Modify `CONTEXT.md`.

- [ ] **Step 1:** Plain steps, in order: share the `Landing Sheets` folder; publish; update the Google script at the same address; check `APPS_SCRIPT_SECRET`; add `CERT_BRIDGE_SECRET`; upload signatures; fill the slots; set Test mode with the test student's email.
- [ ] **Step 2:** Add a short "Automatic certificates" section to `CONTEXT.md`. Commit `docs: owner steps for automatic certificates`.
