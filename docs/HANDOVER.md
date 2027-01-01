# Handover: Slavomir Slavov leads development (from 2026-12-27)

Read with `docs/DEVELOPMENT.md`. Keep this file current: it is the next session's starting point.

## State
Live and working since 2026-12-28 (PR 13): Google and emailed-link sign-in for members, folder tree,
views by theme and year, search, newest uploads, audio as bhajans, lectures and books, photo viewer, Drive's
video player, audio player with play-next, installable on a phone. Merges to `main` deploy.

Since then, up to 1.21.2 (2026-12-29): own albums, playlists and hearts; begun videos and recordings; statistics; a
video's sound alone; photos, videos and audio each on one long page by date with the years at the edge
(`Scrubber.tsx`); two fingers change the size of the grid (`Pinch.tsx`) and enlarge an open photo (`ZoomPhoto.tsx`,
which then fetches the largest picture straight from Google); drawn covers and colours of the main folders, changed by
admins on `/pictures`; "Настройки" (`/settings`), kept on the device. Grid or list is on trial there, for admins only.

The views read one list of every file name, kept in the database (`docs/METADATA.md`, "The file list").
Twelve audio books are in another shared drive, behind shortcuts in "Книги/Аудио Книги". `src/lib/drive/lent.ts` names
exactly those folders, by the SHA-256 of their ids (the repository is public); everything else outside Public stays
hidden. Drive does not tell the parent of a file there, so it comes from the file list. To lend one more, add its sum.

The sound is one `<audio>` element for the whole site (`src/lib/tapped-audio.ts`), started inside the tap, as an iPhone
demands. `Listening.tsx` sits above the pages and holds the queue; `MiniPlayer.tsx` is the bar at the bottom and
`PlayerSheet.tsx` the large player it opens. `src/lib/ahead.ts` gets the next recordings (up to 10, 60 MB in all) whole
while the current one plays: a locked Android phone was seen to hold back every request of the page until it was unlocked.

Book covers are in the drive's `Admin/Covers`; `/api/cover/<name>` gives them to members only. A new one:
put `<name>.jpg` there and add the name in `src/components/BookCover.tsx`.

The site is dark unless a member picks light in the profile menu; the browser keeps the choice
(`src/lib/theme.ts`), so it is per device.

Two roles, admin and user, in the `members` table (`docs/METADATA.md`, "Members"). Admins have "Достъп" in the
profile menu (`/members`): add, remove, stop, change a role, join addresses (a pencil and a "⋯" menu at the right of each row); also "Картинки на папките" (`/pictures`) and "Статистика" (`/statistics`). The Google sheet "Bhakti Gallery — достъп" was read once,
when the table was empty, and no longer decides anything.

A developer's copy installs on a phone as a separate app with a blue icon (`src/app/manifest.ts`) and shows a blue
bar on top of every page (`src/app/layout.tsx`). It is for trials and must not touch the live site: it has its own database
and list of members, and Drive is only read. Shared are the sign-in sessions in Redis.

## Do first
1. Try audio with a locked screen, on an iPhone and on Android: long recordings may still stop there. On the iPhone also video, both pinches. On Android, Slavomir tried audio and video.
2. Test the emailed sign-in link on the live site end to end. Never confirmed.

## Then
- Search in the text of the lectures: not decided.
- Photo viewer: silent to screen readers, focus returns to the first
  thumbnail.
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
