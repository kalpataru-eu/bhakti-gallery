# Handover: Slavomir Slavov leads development (from 2026-12-27)

Read with `docs/DEVELOPMENT.md`. Keep this file current: it is the next session's starting point.

## State
Live and working since 2026-12-28 (PR 13): Google and emailed-link sign-in for members, folder tree,
views by theme and year, search, newest uploads, audio as bhajans, lectures and books, photo viewer, Drive's
video player, audio player with play-next, installable on a phone. Merges to `main` deploy.

The views read one list of every file name, kept in the database (`docs/METADATA.md`, "The file list").
Book covers are in the drive's `Admin/Covers`; `/api/cover/<name>` gives them to members only. A new one:
put `<name>.jpg` there and add the name in `src/components/BookCover.tsx`.

The site is dark unless a member picks light in the profile menu; the browser keeps the choice
(`src/lib/theme.ts`), so it is per device.

Two roles, admin and user, in the `members` table (`docs/METADATA.md`, "Members"). Admins have "Достъп" in the
profile menu (`/members`): add, remove, change a role. The Google sheet "Bhakti Gallery — достъп" was read once,
when the table was empty, and no longer decides anything.

A developer's copy installs on a phone as a separate app with a blue icon (`src/app/manifest.ts`) and shows a blue
bar on top of every page (`src/app/layout.tsx`).

## Do first
1. Try an iPhone: audio with a locked screen, video. On Android, Slavomir tried both.
2. Test the emailed sign-in link on the live site end to end. Never confirmed.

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
