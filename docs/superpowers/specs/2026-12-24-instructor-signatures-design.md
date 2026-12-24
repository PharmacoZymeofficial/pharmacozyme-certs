# Easy instructor signatures: short design

Date: 2026-12-24. Status: approved by the owner on 2026-12-24.
Adds to `2026-12-24-automatic-certificates-design.md`; everything there still holds.

## Why

Making certificates by hand takes too long, and every course has its own instructor and signature.
Staff should set a teacher up once, in about a minute, and never think about signatures again.

## Goals

- Staff add a teacher from a plain photo of a signature on white paper.
- They see it on a sample certificate before saving.
- A course never gets a wrong or missing signature.

## Not in this work

- Teachers uploading their own signature.
- Uploading signatures inside PZ Academy.
- New templates per teacher. One template per kind stays.

## Failure even if it works

- The wrong teacher's signature on a certificate.
- Someone quietly swapping a signature in use.
- A signature picture reaching a public page, a log or the public GitHub repo.

## Decided by the owner

- The owner or staff upload signatures; teachers only send a picture.
- Uploading happens in the certificate app, with a shortcut from PZ Academy.

## Approaches

- **A. Upload in the certificate app, shortcut from PZ Academy (chosen).** Signatures stay in one place and most of it exists. Cost: staff need a login for both apps.
- **B. Upload on the academy's course screen.** One login, but signature pictures would travel between the apps, with more to build and protect.
- **A private link for each teacher.** Less work for staff, but more to build, and a misdirected link could bring in a fake signature.

## Part 1: certificate app (Automatic page, Signatures card)

- **Photo cleaning.** Accepts PNG or JPG. In the browser: remove the light paper background, crop to the ink, shrink to fit the existing limits (PNG, 300 KB, 3000 px a side). The original photo is never uploaded or stored. A picture that is already see-through is only cropped. If no ink is found, or most of the picture still counts as ink, say so in plain words and ask for a clearer photo.
- **Warnings, not blocks.** Say so when the ink is small enough to look blurry in print. Always show the hint "only the signature: no name, no line".
- **Sample before saving.** Show the cleaned signature and name on the chosen course template, using the same drawing code as real certificates. The sample is made by an admin-only route, saves nothing and sends nothing. With no template chosen, show the cleaned signature alone.
- **Who can do what.** Any approved admin can add. Only the main admin can change or remove. The server enforces this, not only the page.
- **Same name twice.** Adding a name that already exists (ignoring titles, dots and case) is refused with "already in the list".
- **History.** Adding, changing and removing are written to the activity log with who and when, never the picture.
- **Shortcut target.** `/admin/automatic?add=<teacher name>` opens the form with the name filled in. The name is only text to check; nothing is saved until Save. After a login the admin may have to press the shortcut again.

## Part 2: PZ Academy (goes into Plan 2)

- **Link once.** A server-only table joins an academy teacher (`mentors.id`) to a signature in the certificate app. Staff pick it once per teacher. A name match may be suggested, never applied by itself: the academy has "Shaistah Zahrah Maqbool" where the certificate says "Dr. Shaistah Zahrah".
- **Filled in for them.** The course screen starts with the course's teacher (`courses.mentor_id`) as main mentor. Modules start with the main mentor and can be changed.
- **Missing signature.** Shows "missing" with an **Add signature** button that opens the shortcut in a new tab. The course cannot be turned on until it is fixed.
- **Only printed names from the certificate app are used** on certificates, so the academy's spelling cannot change them.

## When a teacher leaves

The main admin removes the signature. Finished certificates stay as they are. Courses still using it show "missing" and new certificates wait under "needs you" until another teacher is chosen.

## Safety

- Built on its own branch. Sending stays Off. Making certificates by hand is not touched.
- Tests use made-up scribbles, never a real signature, and never the live database.
- Published only with the owner's yes.

## Left to the builder

Exact cleaning thresholds, blur limit, layout within the current style.
