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
- The header has no link to vaisnava.org. Sign-out and the version are in the profile menu.

The file list lives in Neon since 2026-12-28 (one gzipped row, `docs/METADATA.md`).

Merged 2026-12-28 (PR 13) after a trial on an Android phone; the live list filled itself. Open: iPhone.
