# Verify portal redesign: design

Date: 2026-11-26. Status: user opted out of the question round ("dive in"); the calls below are Claude's, marked as such, for the user to correct while reading the plan.

## Why

Two complaints from the owner:

1. **Non-technical recipients can't find the certificate for their specific program.**
2. **The UI doesn't feel guided.** It should also look high-end.

Root causes found in the code:

- **Name search only matches the start of the stored name.** It is a Firestore `>=`/`<=` prefix range on `recipientName` or `name`, plus four case variants (`app/api/search-name/route.ts`). A record stored as "Dr.Ansa Saleem" or "Dr Ansa Saleem" is invisible to someone typing "Ansa Saleem". Extra spaces or dots also break it. Many names in the PPC sheets carry "Dr" / "Dr.".
- **No guidance on arrival.** `/verify` opens on a 100svh autoplay video with no words, only "Search Below". The program choice is an optional custom dropdown defaulting to "All Databases". The program cards sit *below* the search, so the natural order (pick program, type name, pick result) runs backwards.
- **Duplication.** `VerifySearch.tsx` and `OfficialSearch.tsx` are two 735-line near-copies. `PublicDatabaseCards.tsx` and `OfficialDatabaseCards.tsx` are two 415-line copies. Every fix has to be made twice.

## Goals

- A recipient with only their name and their program finds their certificate in 3 obvious steps, on a phone.
- Searching "ansa saleem" finds "Dr.Ansa Saleem". Titles, dots, case and extra spaces don't matter.
- The look follows `PZ-MASTER-DESIGN-SYSTEM.md` (one level up from the repo): stage/desk, colours, Montserrat/Poppins/Fredoka, lime for the single next step, test-tube progress.
- One component serves both General (`/verify`) and Official (`/official`).

## Non-goals

- Admin pages, generation, emails, certificate PDFs (the design system excludes PDFs too).
- A full-text search index or search service. Scoped search handles it in memory (see Approaches).
- Changing the API response shape for existing QR links: `?certId=` and `/verify/[certId]` must keep working.

## Anti-goals (a failure even if it works)

- Showing an email address, or any field not shown today, in public results.
- A page that needs scrolling past decoration before the first step is visible on a 390px phone.
- More than one lime button in view.

## Constraints

- Next 16 + React 19 + Tailwind v4 (`@theme` in `app/globals.css`). Per `AGENTS.md`, read `node_modules/next/dist/docs/` before touching routing/font APIs.
- Design system rule 5: **no new libraries, fonts beyond the three, background videos or decorative requests**.
- Public routes are rate-limited (`lib/rateLimit.ts`, in-memory, per instance).

## Approaches considered

1. **Guided 3-step flow on one page, with program-scoped in-memory name matching (chosen).** Step 1 pick program, step 2 type name, step 3 tap result. When a program is picked, the server loads that one database's participant names (hundreds, not thousands) and matches word-by-word in memory, so titles and word order stop mattering. "I'm not sure which program" still uses the global search, which gains title-prefixed variants. Cheap, no data migration, and it fixes the complaint exactly where it happens.
2. **Single smart search box (Google-style) over a new normalized `searchKeys` field.** Fewer clicks for people who know what they're doing. But it needs a backfill of every certificate and participant document plus write-path changes in generation and import. It also doesn't address "not guided". Rejected for now; it can come later behind the same UI.
3. **Separate wizard pages (`/verify/program` → `/verify/name` → result).** Very guided, but it multiplies routes and breaks the one-page QR flow and back-button behaviour. Steps on one page with URL state give the same guidance. Rejected.

## Decisions (Claude's calls)

- **Pages in scope:**
  - `/verify` (General) and `/official`: the same `FindCertificate` component with a `category` prop.
  - `/certificate` + `/claim` (`ClaimContent.tsx`): restyle only.
  - Navbar and Footer.
- **Stage:**
  - A short dark-green band with the title "Find your certificate" and one line: "Pick your program, type your name, and open your verified certificate."
  - No video: it is banned by the system, and heavy.
  - No form on the stage. The steps start on the desk directly below and are visible without scrolling at 390px.
- **Steps:**
  - A 3-mark test tube shows progress: "Step 1 of 3".
  - Steps live in URL state (`?program=<dbId>&q=<name>`), so Back works and a link can be shared.
  - `?certId=` skips straight to the result, as today.
- **Program picker:**
  - A "Search programs" filter.
  - The newest program is shown big; the rest as rows grouped by `subCategory`, each with its cover thumbnail.
  - A quiet "I'm not sure which program" button searches all programs.
- **Name step:**
  - Label "Your name". Helper: "Type at least 2 letters. You can skip 'Dr'."
  - 350 ms debounce.
  - A text button, "Have a certificate ID? Enter it instead", switches to the ID field.
- **Results:**
  - Rows show name, program and issue date. The whole row taps through to the certificate.
  - Participants without a `certificateId` are hidden: they aren't issued yet.
  - Max 20 results.
- **No-match state:**
  - Tips (first name only, check spelling, try "I'm not sure which program").
  - The WhatsApp support link already in the navbar (`https://wa.me/923700199429`).
- **Icons:**
  - A small local `Icon` component with inline Lucide SVG paths (Lucide is ISC licensed) for the ~15 icons used.
  - Material Symbols stays only where the admin still uses it. The design system wants Lucide and also says no new libraries, and this satisfies both.
- **Fonts:**
  - Add Montserrat 700/800/900 via `next/font/google`. It is a system font, not a new one.
  - Trim Poppins to 400/500/600.
- **Dark theme:** tokens are defined for both themes under `prefers-color-scheme`. The design system requires dark mode.
- **Words:** every existing label, link and message on the certificate page is kept (rule 1). The verify page's hero text is new, because there was none.

## Left to the builder

Exact spacing within the system's steps, skeleton shapes, and the confetti decision. The plan does not add confetti: a lookup is not a "finish".

## Open items for the owner

- **Dead footer links.** The footer has four `href="#"` links. Keep them as they are, or remove them?
- **Dark mode on the certificate page.** Should the certificate page follow the visitor's dark mode, or stay light so it always looks like paper?
