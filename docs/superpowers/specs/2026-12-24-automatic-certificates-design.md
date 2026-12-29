# Automatic certificates from PZ Academy: design

Date: 2026-12-24. Status: approved by the owner on 2026-12-24.
Two apps: the certificate app (this repo, "cert app") and `pz-academy-platform` ("academy").
Cert app branch: `auto-certificates`. Academy migration number: 0180 (0179 is reserved by the `pass-launch-offers` branch; check again before writing).

## Why

Certificates are made by hand today: names are typed or copied into a sheet, then generated in an admin's browser.
The academy already knows who finished what. It should hand that over, and the certificate should reach the student without anyone doing anything.

## Goals

1. A student who finishes gets the right certificate by email, with a PDF in Drive and a row in a Sheet.
2. Templates are set up once per kind of certificate, never per course.
3. Each student gets each certificate once.
4. Anything that fails is visible and can be tried again.

## Not in this release

- Live batches (second release: one "Approve and send" click; reuses everything here).
- Sending Certificates of Excellence and Master titles. Their fixed templates are set up in this release; sending comes with live batches, because the winners are live students.
- PZ Academy Pass certificates. The student chooses when to spend one, so they stay manual.
- Checking that videos were really watched.
- New template artwork. The owner will redesign later; templates can be swapped at any time (see "Changing a template").

## Failure even if it works

- A certificate for someone who has not finished, or a real email during testing.
- The same student emailed twice for one certificate.
- A certificate with a missing signature, a blank title, or text running off the page.
- A leaked signature image, email address or secret.

## Decided by the owner

- Recorded students: fully automatic. Live students: wait for one approval click.
- One fixed template per kind, used by every program: full course completion, module completion, workshop, webinar, excellence, master title, and more kinds later.
- Quiz winners get a Certificate of Excellence and the Master title.
- Only the details change: student name, titles, module number, mentor, signature.
- The mentor's signature is uploaded beforehand.
- A module certificate is signed by that module's mentor. The full course certificate is signed by one main mentor chosen for the course.
- Course and module certificates say "Completion".
- Test with a test student only, until the owner says go.

## Approaches considered

- **A. Academy sends, cert app makes (chosen).** The academy has the rules and a frequent timer. The cert app keeps control of its own data. Cost: one new protected address in the cert app.
- **B. Cert app asks the academy who finished.** Its Vercel plan only allows a daily timer, and the academy would have to publish student data at an address.
- **C. Academy writes straight into the cert database.** Skips the cert app's ID, name search and Sheet rules, and needs PDF code in both apps.

## How it works

```
Academy                                         Cert app
timer (10 min)
 -> find new finishers
 -> add to cert_auto_jobs (unique)
 -> send one signed request  ----------------->  check signature, mode, inputs
                                                 1. record + certificate ID
                                                 2. PDF
                                                 3. Drive
                                                 4. email
                                                 5. Sheet row
 <- save the result          <-----------------  result of each step
```

### 1. Kinds of certificate

| Kind | For | Earned (recorded student) |
|---|---|---|
| `course_completion` | `courses.type = course` | every lesson of the course done |
| `module_completion` | each module of a course | every lesson of that module done |
| `workshop` | `courses.type = workshop` (including workshops made from a module) | every lesson done |
| `webinar` | `courses.type = webinar` | every lesson done, and paid certificate access |
| `excellence` (second release) | live batches with quizzes | top N on the batch's overall quiz ranking (now 10) |
| `master` (second release) | live batches with quizzes | top N on the same ranking (now 1) |

Quiz winners use the rules the academy already has (`coeTopN`, `masterTopN`), changeable per batch, with ties at the cut all kept. First place gets both certificates. They need no minimum attendance, as today. The ranking can change until the last class, so winners can only be approved once the batch is final. The monthly quiz rankings for recorded students give no certificate.

A full course student earns each module certificate along the way, then the course one. A module-only student earns only their modules' certificates.
Other kinds (Ambassadors, Mentors, MED-Q and so on) can have a fixed template too. The academy has no finish rule for them, so an admin still picks the names in the cert app; the generator preselects the fixed template.

### 2. Cert app: signatures and templates

**Signatures page (admin).** Name, title, and a transparent PNG (max 300 KB). Stored in Firestore `certSigners/{id}`, server-only. No public route returns an image. The academy may read only id, name, title and "has a signature".

**Fixed templates page (admin).** One slot per kind, stored in `certSettings/autoTemplates` as kind -> template id. A slot is refused if its template lacks a field the kind needs:

| Field name | course | module | workshop | webinar | excellence | master |
|---|---|---|---|---|---|---|
| `Program Title` | yes | yes | yes | yes | yes | optional |
| `Module Number`, `Module Title` | | yes | | | | |
| `Master Title` | | | | | | yes |
| `Signer Name`, signature image | yes | yes | yes | yes | yes | yes |
| `Signer Title`, `Issue Date` | optional | optional | optional | optional | optional | optional |
| `Quiz Place`, `Batch` | | | | | optional | optional |

`Master Title` is set once per course, prefilled "Master of [course title]". Excellence and master certificates are signed by the course's main mentor.

Student name, certificate ID and QR code already exist on every template.

**Template editor.** Add a signature image box (position and size), a pick-list of the field names above, and a maximum width for text boxes.

**`lib/certificateRender.ts`.**
- Draw the signature PNG inside its box, keeping its shape.
- Bound text shrinks to its maximum width, then wraps to two lines, down to a smallest size. If it still does not fit, the job stops as "needs you".
- Text the font cannot print also stops as "needs you". It must never print blanks or boxes.

**Regenerating by hand must give the same certificate.** Automatic values are saved on the participant as `autoFields` and `signerId`, not `customFields`, because Sheet-to-app sync replaces `customFields` with the Sheet's own columns. The browser generator and `/api/certificates/render` use both.

### 3. Cert app: program lists

- One list per course per certificate, for example "Pharmacovigilance, Module 3". Separate lists are needed because Sheet rows match on name and email, so one student cannot have two certificates in one tab.
- Created by the academy's "Turn on" step through a protected prepare call. Fixed document id `auto_{courseId}_{kind}[_{moduleId}]`, so running it twice changes nothing.
- One spreadsheet per course, one tab per certificate. Prepare also adds a tab for a module added later. This needs a small Apps Script addition.
- These spreadsheets stay private to the owner's Google account. `createNewSheet` today makes sheets editable by anyone with the link; automatic lists must not, because they hold emails.
- A list becomes public (`isLive`) with its first real certificate, never from a test.

**No more sharing Sheets by hand.** The cert app's script runs as `pharmacozymeofficial@gmail.com`; batch Sheets belong to `pz.academy9@gmail.com`, so today each one has to be shared before certificates can be made.
- Automatic Sheets are created by the cert app's script, so it already has access. The script adds `pz.academy9@gmail.com` as an editor (a setting, so it can change).
- Existing and future batch Sheets: the academy's script puts each one in `PZ Academy / Landing Sheets` in its Drive. The owner shares that folder once with `pharmacozymeofficial@gmail.com` as Editor, and Sheets inside it follow. No code needed. Certificate Sheets made by hand must be kept in that folder too.

### 4. Cert app: making one certificate

`POST /api/auto/issue` makes one certificate per request. Time limit 60 seconds.

**Request:** key, kind, course id, module id/number/title, program title, student name, email, signer id, test flag.

**Security**
- HMAC-SHA256 over timestamp and body with `CERT_BRIDGE_SECRET`; refused when older than 5 minutes; constant-time compare; refused when the secret is not set.
- Mode setting in the cert app: Off, Test, Live. It starts Off. In Test, any email not on the test list is refused before anything is written. This is the last gate, whatever the academy sends.
- Student-typed names go into HTML emails, so every value is escaped. The current email builder does not do this.

**Steps.** Progress is kept in `autoCertificates/{key}`; a retry continues from the first unfinished step.
1. One transaction creates the progress record, participant and certificate, all with fixed ids from the key. ID from `newCertificateId()` (random, so no counter, no list reads, hard to guess). Then `namesChanged(databaseId)`.
2. Render the PDF with the slot's template and signer.
3. Upload to Drive with `uploadPDF`; save the link.
4. Email with the PDF attached and the check link.
5. One Sheet row with `upsertRow`, last, so it already says whether the email went. A Sheet failure never holds back the email.

A short lease on the progress record stops two requests working on one certificate together.

**Email is sent at most once.** The record is marked "sending" before the call. A clear refusal (such as the daily limit) goes back to waiting. No clear answer becomes "email unsure" and is never resent automatically; an admin decides.

Move sending out of `app/api/send-email/route.ts` into a shared server module used by both.

### 5. Academy: who has finished

- Reuse `getBatchEligibility()` / `buildEligibility()`, including hand choices ("Make eligible" / "Not eligible") and paid or free registration rules, so refunded students drop out.
- `buildEligibility()` takes its module list from the class schedule. Add an optional input with the course's own modules, used for recorded students by the automation. Existing screens keep their results.
- Only rows with `mode = recorded` are sent.
- A student whose sign-up option cannot be read is listed as "needs you", never guessed or silently skipped.
- Each run checks only turned-on courses with new lesson completions or hand choices since the last run.
- The finish time is when the last needed lesson was completed. Before the course's turn-on time: listed as "Finished earlier", not sent. An admin can tick and send those; the list shows certificates already held by that email.
- Name: `certificate_name` typed by the student, else the registration name. Email: the registration email.

### 6. Academy: storage (migration 0180)

Service-role only: RLS on, no policies.
- `cert_auto_programs`: course id (primary key), enabled, turned-on time, main signer id/name, master title.
- `cert_auto_modules`: module id (primary key), certificate on/off, printed number, signer id/name (empty = the course's main mentor).
- `cert_auto_jobs`: course, module (nullable), person, kind, printed values, status, attempts, next try, certificate ID, per-step result, plain-words error. **Unique on person + course + module + kind**, with an empty module treated as equal. Two batches of one course therefore still give one certificate.

Statuses: waiting, working, sent, needs you, email unsure, finished earlier.
Retries after 1, 5, 15 and 60 minutes, then once a day for 3 days, then "needs you".

### 7. Academy: timer and screens

- `/api/cron/certificates`, called every 10 minutes by Supabase `pg_cron`, guarded by `CRON_SECRET` like the others. It stops before the time limit; the rest wait for the next run.
- **Automatic certificates screen**, under Admin > Certificates:
  - *Courses:* main mentor, each module's mentor and printed number, a sample certificate, and the ON switch. ON is refused, with reasons, when a title, signer, signature or template is missing, or a module has no lessons. The admin confirms "All lessons are uploaded".
  - *Certificates:* needs you, waiting, sent, finished earlier, each with "Try again" or "Send".

```
Pharmacovigilance                              [ OFF ]
Main mentor   [ Dr. A          v ]  signature ok
Module 1      [ Main mentor    v ]  signature ok
Module 2      [ Dr. B          v ]  signature missing
See a sample     Cannot turn on: Dr. B has no signature.
```

- The student's Certificates page also reads sent jobs, because its copy of the cert app's list is up to 6 hours old.
- The academy's rule is to use a Stitch screen or ask the owner before building a new screen.

## Changing a template

Since 2026-12-29: see `2026-12-29-certificate-wizard-design.md` for the setup wizard and wording.

Pick another template in the slot. New certificates use it at once. Certificates already made keep their PDF. Current artwork can be used to start, once it has the fields above.

## Wording

"Certificate of Completion" replaces "Certificate of Participation" on `/why`, in `lib/programLabel.ts` (COP code) and in the academy's certificate page and labels. The COP code itself stays.

Changed on 2026-12-29 (owner): webinars and workshops say "Certificate of Participation", as their designs do: in the automatic email, in `lib/programLabel.ts` and in the academy. Courses and modules keep "Completion".

The owner's Master design has the word MASTER printed in. The field `Master Subject` prints the line under it: "Master of Pharmacology" gives "OF PHARMACOLOGY". A master template needs `Master Title` or `Master Subject`. On the Excellence and Master designs the academy sends `Batch` as "Batch 3 of 2026".

## Before going live

0. Share the `Landing Sheets` folder once (see part 3). Useful today, before anything is built.
1. Publish the waiting cert app work (branch `why-certificates-page`, latest commit `102a0c0`). It closes a live leak of holders' emails. Do this first, on its own.
2. Publish `fix/sheet-row-matching` and redeploy the Apps Script. Automatic Sheet rows depend on it.
3. Confirm `APPS_SCRIPT_SECRET` is set in both places; the script accepts anyone when it is not.
4. Paste migration 0180.
5. Set `CERT_BRIDGE_SECRET` in both Vercel projects and redeploy both.
6. Upload signatures, fill the template slots, set the sender.
7. Paste the timer SQL.

## Testing

- Unit tests: finish rules (full, module-only, unreadable option, hand choices, Pass), uniqueness, signature checks, mode gate, retry from each step, email at most once, text fitting, escaping.
- Local runs never write to the live Firestore; use fakes.
- In Test mode with the owner's test student: a module certificate, a course certificate, the same request twice, a forced Drive failure.
- Go live with one course, watch it, then turn on others.

## Build order

1. Cert app: signatures, template fields, slots.
2. Cert app: server-side making, email module, protected calls.
3. Academy: rules, tables, timer, screens.
4. Wording, testing, first course.
5. Second release: live batches, with completion, excellence and master certificates behind one "Approve and send" click per batch.

## Still to be chosen (settings, not design)

- The sender: `info@pzacademy.pharmacozyme.com` or `info@pharmacozyme.com` (both already set up in the code).
- The first course.

## Left to the builder

File layout, exact smallest text size, batch size per run, lease length, screen details within the existing style.
