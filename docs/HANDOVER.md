# Handover: Slavomir Slavov leads development (from 2026-12-27)

Read with `docs/DEVELOPMENT.md`. Keep this file current: it is the next session's starting point.

## State
Live and working: Google and emailed-link sign-in by permission sheet, folder browsing, photo viewer,
Drive's video player, audio player with play-next, type filter. Merges to `main` deploy.

## In progress: new design (branch `feat/explorer-view`, from 2026-12-28)
Folder tree, views by theme and year, search, audio as bhajans, lectures and books, a "newest" list on the
home page, new header and sign-in page, profile menu with the version, installable on a phone.

**Do not merge yet.** These views read a list of every file name (`src/lib/catalog.ts`), which exists in
development only. On the live site `getCatalog()` returns null: the home page and folders still open, but
Photos, Videos, Audio, search and books only say that the list is being prepared. Before merging:
1. Keep the list in the Neon database. Needs the `bhakti-gallery.neon-dev` values from Victor.
2. Decide where the book covers live. `public/covers/` is left out of this public repo on purpose; without
   it the live site would ask for pictures that are not there.
3. Try it signed in: audio with a locked screen, video on a phone, iPhone.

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
A metadata catalogue with search and filters. The database is ready and empty: see `docs/METADATA.md`.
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
