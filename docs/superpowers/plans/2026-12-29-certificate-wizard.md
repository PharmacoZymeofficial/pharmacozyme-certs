# Certificate Setup Wizard Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A four-step wizard that sets the design and wording of each kind of automatic certificate, and six improved designs.

**Architecture:** The wording is two literal text boxes with fixed ids on the template. One browser-safe module knows the ready lines and how to put a wording on a template. A server service draws samples with an unsaved wording and saves wording and slot in one transaction. The wizard shows the server's PDF drawn on a canvas.

**Tech Stack:** Next.js 16, React 19, Firestore Admin SDK, pdf-lib, Vitest, pdfjs-dist (new).

**Spec:** `docs/superpowers/specs/2026-12-29-certificate-wizard-design.md`

Built in one session by the author of the spec (native execution), nothing published.

## Global Constraints

- Ready lines, ending and own-text limits (3 to 90 characters, one line) exactly as in the spec.
- Saving: `super_admin` only, enforced by the server. Samples: any admin.
- Sending mode is never read as permission here and never changed. No emails, no participants.
- Real signatures, the stamp and the designs never enter the repo. Tests use fakes.
- `AGENTS.md` stays out of commits.

## Review Focus

- Staff change a template in use through the old editor or either delete route: refused with 403.
- Two admins save different wordings: the second is refused with 409, not silently overwritten.
- Own text with emoji, Urdu or line breaks: refused in plain words, never printed as blanks.
- A design without a wording box: the wizard still lets it be chosen, unchanged, and says why.
- A slow sample arriving after a newer choice: ignored.

## Task 1: Wording and drawing

**Files:** Create `lib/auto/wording.ts`; modify `lib/certificateRender.ts`; tests `tests/wording.test.ts`, `tests/certificateRenderAuto.test.ts`.

**Produces:** `READY_LINES: Record<AutoKind, string[]>`, `ENDINGS: Partial<Record<AutoKind, string>>`, `LINE_ID = "wording-line"`, `ENDING_ID = "wording-ending"`, `interface Wording { line: string; ending: boolean }`, `readWording(positions): Wording | null`, `checkLine(v: unknown): { ok: true; line: string } | { ok: false; reason: string }`, `applyWording(kind, positions, wording): RenderPositions`. Renderer: `name.maxWidth?: number` (percent), `RenderCustomElement.oneLine?: boolean`.

- [ ] Tests: every kind has three lines that pass `checkLine`; tidy spaces; refuse 2 or 91 characters; `applyWording` changes only the two boxes, returns a new object, throws nothing without an ending box; turning the ending off then on restores it; long names stay inside `name.maxWidth`; a `oneLine` box shrinks, never wraps, and stops strict drawing when too long.
- [ ] Run, see them fail, implement, run, commit.

## Task 2: Lock templates in use

**Files:** Create `lib/auto/templateLock.ts`; modify `app/api/templates/route.ts`, `app/api/templates/[id]/route.ts`, `app/admin/templates/page.tsx` (show the server's reason); test `tests/templateLock.test.ts`.

**Produces:** `templateLocked(session, id): Promise<NextResponse | null>`: 403 when the id is in any slot and the role is not `super_admin`.

- [ ] Tests: PUT and DELETE on both routes, staff refused and nothing written, main admin allowed, staff allowed on other templates.
- [ ] Run, see them fail, implement, run, commit.

## Task 3: Samples and saving

**Files:** Create `lib/auto/sampleRequest.ts`, `app/api/admin/auto/designs/route.ts` (PUT), `app/api/admin/auto/designs/sample/route.ts` (POST); modify `lib/auto/issueDeps.ts`, `lib/activity.ts`, `app/admin/history/page.tsx`, `app/api/templates/route.ts` (`forKind`), `app/api/admin/auto/signers/sample/route.ts`, `next.config.ts`; test `tests/designs.test.ts`.

**Produces:** `sampleRequest(kind, size: "short" | "long"): IssueRequest`; `POST .../sample { kind, templateId, wording?, signerId?, size }` gives a PDF; `PUT .../designs { kind, templateId, wording?, was? }` gives `{ settings }`. `wording` is left out for a design with its own wording. `was` is the wording the page showed.

- [ ] Tests: sample prints the unsaved line and writes nothing; staff cannot save; save writes positions and slot together and one `wording_changed` log line; text that does not fit saves nothing (422); changed meanwhile gives 409; unsuitable template 400; mode untouched.
- [ ] Run, see them fail, implement, run, commit.

## Task 4: The wizard

**Files:** Create `components/admin/automatic/{KindsCard,CertificateWizard,PdfPicture}.tsx`; modify `app/admin/automatic/page.tsx`, `TemplatesCard.tsx` (moves under "Advanced"), `types.ts`, `package.json`.

**Consumes:** Task 1 and Task 3.

- [ ] Build steps Design, Wording, Signature, Check and save as in the spec. Radio buttons, focus on each step's title, phone layout, a question before leaving with changes.
- [ ] Browser walk-through with faked answers on desktop and phone width. Commit.

## Task 5: The six designs (outside the repo, `templates-ready/`)

- [ ] Take the sentences out, add wording boxes, "proudly presented to", site address, dates, name widths.
- [ ] Draw every kind with every ready line, short, long and very long text, and compare every QR square. Look at each picture.
- [ ] One sample file for the owner.

## Task 6: Finish

- [ ] All tests, types, lint, build. Review the whole change with fresh eyes. Update `CONTEXT.md` and the owner steps. Commit. Ask the owner before publishing.
