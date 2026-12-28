# Handover: Slavomir Slavov leads development (from 2026-12-27)

Read with `docs/DEVELOPMENT.md`. Keep this file current: it is the next session's starting point.

## State
Live and working: Google and emailed-link sign-in by permission sheet, folder browsing, photo viewer,
Drive's video player, audio player with play-next, type filter. Merges to `main` deploy.

## In progress: new design (branch `feat/explorer-view`, from 2026-12-28)
Folder tree, views by theme and year, search, audio as bhajans, lectures and books, a "newest" list on the
home page, new header and sign-in page, profile menu with the version, installable on a phone.

The views read one list of every file name, kept in the database (`docs/METADATA.md`, "The file list").
**Do not merge before** trying it signed in: audio with a locked screen, video on a phone, iPhone.

The database variables are set on Vercel for production (Victor, 2026-12-28).
After the merge the list is empty until someone opens the site; it is then built in about a minute.
Book covers are in the drive's `Admin/Covers`; `/api/cover/<name>` gives them to members only. A new one:
put `<name>.jpg` there and add the name in `src/components/BookCover.tsx`.

## Do first
1. Confirm a merge of yours reaches the live site (GitHub shows the Vercel check on the commit).
2. Play audio on the live site, desktop and iPhone including locked screen. Never confirmed signed in.
3. Test the emailed sign-in link end to end. Never confirmed.

## Then
- Photo viewer: scroll lock does not work, silent to screen readers, focus returns to the first
  thumbnail, stops at the page end, no link back to page 1.
- Audio player: no auto-skip after two failures, no back-to-folder link.
- Shortcut folders do not play as one list.

## Later (second project)
A metadata catalogue with search and filters. The database holds only the file list so far: see `docs/METADATA.md`.
Design it before building.

## What needs Victor
You have the code, merging and the local values. You do not have these accounts:
- Vercel (live logs, environment variables, domains): a new or changed variable is added by him.
- Google Cloud project `bhakti-gallery-519015` (OAuth client, service account).
- Cloudflare DNS, Upstash, Resend, the Neon dashboard.
Without logs, reproduce a live fault locally. If a change needs a new variable, add its name to
`.env.example`, say so in the pull request and ask him before merging.

## Working with Claude
- Tell it the goal in your own words; Bulgarian is fine.
- At the end of a session ask it to note decisions and open items in `.claude/memory/` and to update
  this file.
