# Certificate setup wizard and better designs: design

Date: 2026-12-29. Status: approved by the owner on 2026-12-29.
Adds to `2026-12-24-automatic-certificates-design.md`; everything there still holds unless this page says otherwise.

## Why

Setting up a certificate today means using several screens and a drag-and-drop editor, and the wording is part of the design picture, so nobody can change it. The owner wants a complete, step-by-step setup that people without technical skills can use, with ready wording to choose from, and wants every certificate to look its best.

## Goals

- Someone who has never used the app sets up one kind of certificate in a few minutes, without help and without dragging anything.
- They always see the real certificate before saving.
- All six designs read well, fit long names and titles, and look like one family.

## Not in this work

- Wording for each course or event. It is chosen once per kind.
- Making new designs, or changing colours and positions, in the wizard. The template editor stays for that.
- Anything in PZ Academy (Plan 2), "Total Training Hours", and Urdu wording.

## Failure even if it works

- Text on a real certificate that nobody saw in a sample.
- Two lines of text touching, or a name running off its line.
- Changing the wording alters certificates already made.
- Going through the wizard sends something to a student.

## Decided by the owner

- One wording per kind, with ready lines to switch between and "Write my own".
- The app prints the wording. It is not part of the picture.
- The ready lines below. The first one is preselected.
- "Certificate of Participation" for webinars and workshops, "Completion" for courses and modules.

## Approaches

- **A. The app prints the wording (chosen).** Any line, own text, changed in seconds. Cost: all six designs are reworked once.
- **B. A finished picture per wording.** Simple, but about 20 pictures, no own text, and a new picture for each new line.
- **C. The existing template editor.** Mostly there, but too hard for non-technical staff.

## Ready lines

The course or event name is printed under the line. For a module it is the course's name; the module's number and title are in the side panel.

| Kind | Lines |
|---|---|
| Course | Has successfully completed the course / Has met all the requirements of the course / Has completed every lesson of the course |
| Module | Has successfully completed this module of / Has met all the requirements of this module of / Has completed every lesson of this module of |
| Webinar | Participated in the webinar / Attended the webinar / Took an active part in the webinar |
| Workshop | Participated in the workshop / Attended the workshop / Took an active part in the workshop |
| Excellence | For excellent performance in the quiz series of / For outstanding quiz results in / For being among the top performers in the quizzes of |
| Master | For the best performance in the quiz series of / For the highest achievement in the quizzes of / For top performance in the quizzes of |

Webinar and workshop also have an optional ending under the name, on by default: "demonstrating dedication to accuracy and clinical excellence".

## Part 1: the wizard (Automatic page)

The "Fixed templates" card becomes a list of the six kinds. Each shows Ready or Not set up, the wording in use, and one button: **Set up** or **Change**.

```
Webinar     Ready         "Participated in the webinar"      [ Change ]
Workshop    Not set up                                       [ Set up ]
```

The button opens the wizard. Back and Next at the bottom, step names at the top, nothing saved until the end.

1. **Design.** Pictures of the designs made for this kind, with the one in use selected. If there is only one, it is already selected.
2. **Wording.** The ready lines, "Write my own", and the ending where there is one. The certificate beside it (above it on a phone) redraws after each choice.
3. **Signature.** Whose signature to show in the sample, and "Add a signature" using the existing form. It says plainly: "The real signature is chosen for each course in PZ Academy."
4. **Check and save.** Two samples, one with short text and one with very long text. Then **Save**. It repeats: "Nothing is sent to students. Certificates already made stay the same."

**Own text:** one line, 3 to 90 characters, letters the font can print. If it does not fit, the wizard says "Too long, please shorten it" and Save stays off. The server checks the same things.

**Closing the wizard halfway** (or the browser tab) asks first when something was changed.

**Who can do what.** Only the main admin can save. Other admins can open the wizard and look at samples, and can add a signature as today.

**Old dropdowns** stay under "Advanced", so any other template can still be chosen, including going back to the old course design. A template without a wording place shows "This design has its own wording".

## Part 2: how the wording is kept

- The line and the ending are two text boxes on the template with fixed ids (`wording-line`, `wording-ending`) and fixed positions. The existing drawing code already prints fixed text, so automatic certificates and ones made by hand from that template match.
- A template says which kind it was designed for (`forKind`). The wizard offers only those with a `wording-line` box.
- Saving is one server step for the main admin: it checks the text, draws both samples again, and only then stores the wording and chooses the template for the kind, together or not at all. If the template was changed by someone else meanwhile, it refuses and asks to reload.
- Changes are written to the activity log with who, when, the old and the new wording.
- **Templates in use are protected.** Today any admin can move boxes on, replace or delete any template. For a template chosen for automatic certificates, only the main admin can. The server enforces this.
- A finished certificate keeps its PDF. If someone makes an old certificate again by hand, it gets the wording in use that day.

## Part 3: better designs

For all six:
- The old sentences come out of the pictures. The course and module sentence was not correct English ("and therefore awarded").
- One order everywhere: presented to, name, line, course or event, ending, date, signatures, QR code.
- Names shrink to stay on their line, however long.
- Fixed text is printed by the app or kept as real text, so it is sharp at any size.
- Under the QR code: the certificate ID, and "cert.pharmacozyme.com", so it can be checked without scanning.
- QR codes have even squares and are large enough to scan from paper.

For some:
- **Module:** larger module title; the number sits clearly beside "MODULE".
- **Excellence and Master:** a "proudly presented to" line above the name, and the issue date in small text under the batch.
- **Course, module, webinar, workshop:** they come from pictures. If the owner supplies the original PDFs they are rebuilt from those, like Excellence and Master. If not, they are kept as good as the pictures allow. The work does not wait for this.

Each design is checked with short, long and very long text, one and two digit module numbers, and every ready line. The owner approves the samples before they go live.

## Safety

- Built on a branch. Sending stays Off. Published only with the owner's yes, then the six designs are added and chosen, then live samples are checked.
- The current live course template is kept for switching back.
- Real signatures and the stamp stay out of the public repo. Design pictures are shown only to signed-in admins.
- Tests use made-up names and scribbles, never the live database.

## Calls made while writing (the owner can change them)

- Webinars and workshops start with "Participated in".
- Only the main admin saves wording, and templates in use are locked for other admins.
- The site address under the QR code, and the date on Excellence and Master, are additions.
- The certificate picture in the wizard is the real PDF drawn in the page, which needs one new, widely used library (`pdfjs-dist`), so it also works on phones.

## Left to the builder

Layout within the current style, redraw delay, exact text sizes.
