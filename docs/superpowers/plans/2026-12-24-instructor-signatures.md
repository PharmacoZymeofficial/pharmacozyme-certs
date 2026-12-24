# Easy Instructor Signatures Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** Staff add a teacher from a plain photo of a signature, see it on a sample certificate, and save.

**Architecture:** A pure function cleans the pixels; a thin browser wrapper reads the photo and writes the PNG. A new admin-only route draws the sample with the function that draws real automatic certificates. The existing signers route gets the new role, same-name and history rules.

**Tech Stack:** Next.js 16, React 19, Firestore Admin SDK, pdf-lib, canvas, Vitest (node).

**Spec:** `docs/superpowers/specs/2026-12-24-instructor-signatures-design.md`, Part 1. Part 2 (PZ Academy) goes into Plan 2.

**How it is run:** natively, in one session (the owner asked for "write the build steps and build it").

## Global Constraints

- Any approved admin can add. Only the main admin (`super_admin`) can change or remove. Enforced on the server.
- Stored picture: PNG, at most 300 KB, at most 3000 px a side. The original photo is never uploaded.
- The sample saves nothing and sends nothing. A signature picture is never logged and never cached.
- Tests use made-up scribbles and the fake Firestore. Never the live database, never a real signature.
- Making certificates by hand and the Off / Test / Live mode are not touched. No push, merge or deploy.
- `AGENTS.md` stays out of commits.

## Review Focus

1. A phone photo with a shadow across the paper: the shadow is removed, the ink stays. (Task 1)
2. A blank page, or a photo that is mostly dark: a plain-words refusal, not an empty or black signature. (Task 1)
3. A picture that is already see-through, with dark or white ink: only cropped, colours unchanged. (Task 1)
4. A staff account sending an `id`, or a name that differs only by "Dr", dots or case: refused. (Task 2)
5. Name or photo edited after the sample was shown: the old sample no longer counts. (Task 4, checked in the browser)

---

### Task 1: Clean a signature photo

**Files:** Create `lib/auto/cleanSignature.ts`, `tests/cleanSignature.test.ts`

**Interfaces, produces:**
- `MAX_SIGNATURE_BYTES = 300 * 1024`
- `interface Pixels { data: Uint8ClampedArray; width: number; height: number }` (RGBA)
- `cleanSignature(photo: Pixels): { ok: true; picture: Pixels } | { ok: false; reason: string }`
- `looksBlurry(width: number, height: number): boolean`: true under 150 dots per inch in the 1.4 x 0.66 inch box, so `width < 210 && height < 100`

- [x] Write failing tests: blue line on white paper is cropped to the line, blue and opaque, with clear corners; the same with a left-to-right shadow (paper 235 down to 110); a dot of an "i" is kept while single-pixel specks do not widen the crop; blank paper gives a reason; a mostly dark photo gives a reason; a see-through picture is only cropped, including white ink; `looksBlurry(100, 60)` true, `(100, 106)` and `(400, 90)` false.
- [x] Run `npx vitest run tests/cleanSignature.test.ts`: fails, module missing.
- [x] Implement. Paper colour is estimated per block (80th percentile per channel, then the brightest of the 3 x 3 neighbours, then blended between blocks), so shadows do not count as ink. Ink strength is the largest per-channel drop from the paper: clear below 0.15, solid from 0.45. Drop connected spots smaller than 0.2% of the ink. Refuse when ink is under 0.01% or over 35% of the photo. Already see-through means more than 5% of pixels have alpha under 10.
- [x] Run again: passes. Commit `feat(auto): clean a signature photo`.

### Task 2: Who may do what, same names, history

**Files:** Modify `app/api/admin/auto/signers/route.ts`, `lib/auto/signers.ts` (use `MAX_SIGNATURE_BYTES`), `lib/activity.ts`, `app/admin/history/page.tsx`, `tests/autoSettings.test.ts`

**Interfaces, produces:** activity type `"signature_changed"`; `POST /api/admin/auto/signers` answers 403 for a staff change and 409 for a name already in the list.
- Added after the security review: staff cannot bring back a removed mentor (403), `POST /api/activity-logs` refuses `signature_changed`, and names are compared without hidden characters.

- [x] Write failing tests: role `admin` can add (200), cannot change with an id (403), cannot remove (403); adding "dr. ALI" next to "Dr Ali" is 409 "already in the list"; changing s1 under its own name works; renaming onto another mentor is 409; a removed mentor's name can be added again; adding, changing and removing each write one `activity_logs` entry with the admin's name and email and no `pngBase64`.
- [x] Run: fails.
- [x] Implement with `normalizeName` from `lib/nameMatch.ts`, and add "Signatures" to the History page's types and filter.
- [x] Run: passes. Commit `feat(auto): staff can add signatures, with history`.

### Task 3: The sample route

**Files:** Modify `lib/auto/issueDeps.ts`; create `app/api/admin/auto/signers/sample/route.ts`, `tests/signerSample.test.ts`

**Interfaces:**
- `renderAutoCertificate(request, certId, issueDate, templateId, signer?: { name: string; title: string; png: Uint8Array | null })`: the given signer is used instead of the stored one.
- `POST /api/admin/auto/signers/sample` with `{ name, title, png?, id? }` answers a PDF, or `{ error }` with 400 (bad input), 409 (no template chosen yet) or 422 (cannot be drawn). Without `png`, the stored picture of `id` is used.

- [x] Write failing tests: 401 signed out with no reads; staff get a PDF with `no-store` drawn with the given name and picture; 409 without any template; 400 without a picture or with a non-PNG; nothing is written.
- [x] Run: fails. Implement using the first kind in `AUTO_KINDS` that has a slot. Run: passes.
- [x] Commit `feat(auto): sample certificate before saving a signature`.

### Task 4: The form

**Files:** Create `components/admin/automatic/SignerForm.tsx`, `components/admin/automatic/readSignature.ts`; modify `SignersCard.tsx`, `app/admin/automatic/page.tsx`

**Interfaces:** `readSignature(file: File): Promise<{ ok: true; base64: string; url: string; blurry: boolean } | { ok: false; reason: string }>`

- [x] `readSignature`: decode (long side at most 2400), clean, shrink to fit 900 x 600, then shrink by a quarter until under `MAX_SIGNATURE_BYTES`.
- [x] Form: name, title, photo (PNG or JPG), the cleaned signature on white, warning when blurry, hint "Only the signature: no name and no line under it." The main button is "See the sample", then "Save". Any edit goes back to "See the sample". When a sample cannot be made, say why and still allow Save.
- [x] Every admin sees the add form. Change and Remove stay for the main admin.
- [x] `/admin/automatic?add=<name>` fills in the name (at most 120 characters) and scrolls to the form.
- [x] Check in a real browser with made-up photos and faked API answers: light, shadowed, blank, edit after sample, phone width.
- [x] Commit `feat(auto): add a teacher from a photo`.

### Task 5: Finish

- [x] `npx vitest run`, `npx tsc --noEmit`, `npx eslint` on touched files, `npm run build`.
- [x] Update `CONTEXT.md` (Automatic certificates) and step 7 of the owner steps. Commit. Ask the owner before publishing.
