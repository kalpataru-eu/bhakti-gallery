---
name: project-new-design
description: 2026-12-28 redesign, live since PR 13; decisions
metadata:
  type: project
---

Decisions (Slavomir):
- Top-level folders are the themes; views for photos, videos and audio by theme and by year.
- Audio is bhajans, lectures and books (plus other). Festivals are a group in videos only.
- Covers for folders, photos and videos; a video carries a play button and a badge. Audio has icons only.
- Audio books are shown by title with the covers of the printed books.
- Home starts with the newest uploads (`createdTime` in Drive, not the date in the name), folders below.
- Dark by default for everyone, whatever the system says; light is a choice in the profile menu.
- Members and two roles (admin, user) live in the database, not the Google sheet (2026-12-28): too many people can edit the shared drive. Slavomir and Victor are admins.
- One choice of type, in the header (2026-12-28, Slavomir and Victor): it stays while going through folders, and photos are shown as albums. No second row of types on a page.
- Whatever is pressed shows a turning ring until its page is there (`LinkWait`); the video player fits the window, with the folder tree on the left and the next videos on the right, under it on a phone (2026-12-28).
- A small see-through "i" on an open photo shows date, place, album and camera; nothing is shown before it is pressed. An admin types one place for a whole folder (2026-12-28).
- The access page lists admins first, then everyone by the alphabet. An admin can stop someone's access and give it back, keeping the person and the addresses (2026-12-29). One person may have several addresses, joined by an admin; only those with the same role can be joined. The role `user` is called "ученик" on the site; a third role with less access may come later (Slavomir, 2026-12-28).
- Photos, albums and videos as a grid or a list, in three sizes, chosen at the top right; the folders on the left can be hidden, and opening one closes those beside it. The browser remembers each (`src/lib/view.ts`, Slavomir, 2026-12-28).
- Links are not underlined, in menus and paths least of all (Slavomir, 2026-12-28).
- The header has no link to vaisnava.org. Sign-out and the version are in the profile menu.

Decisions of 2026-12-29 (Slavomir), live in 1.21.2:
- No solution that costs extra (Vercel or anyone): no video or photo bytes through the server.
- The test copy is for trials only; nothing done there may reach the live site.
- The dark theme's accent is warm white, not pink; hearts stay pink.
- Photos, videos and audio by date on one page with the years at the edge, as in Google Photos. On a phone all photos are of one size.
- Main folders have drawn signs on dark, saturated, plain colours; a teacher's folder has the person's photo; Гита курс and Неделни програми carry the signs of their videos; Бхаджани a mridanga. The same colour stands in the side menu.
- "Най-нови", "Продължи" and "Любими" are strips of one row on the start page.
- Grid or list is off the pages (it crowds them) and only in the settings of admins, until decided otherwise. This replaces the choice at the top right above; the sizes stay there.
- On the access page the actions stand at the right of each row: a pencil (name and photo) with a hint on hover, and a "⋯" menu with signs and words for the rest. Chosen from four proposals.

The file list lives in Neon since 2026-12-28 (one gzipped row, `docs/METADATA.md`).

Merged 2026-12-28 (PR 13) after a trial on an Android phone; the live list filled itself. Open: iPhone.
