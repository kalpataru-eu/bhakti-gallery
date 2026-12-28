---
name: project-new-design
description: 2026-12-28 redesign on feat/explorer-view; decisions and what blocks the merge
metadata:
  type: project
---

Decisions (Slavomir):
- Top-level folders are the themes; views for photos, videos and audio by theme and by year.
- Audio is bhajans, lectures and books (plus other). Festivals are a group in videos only.
- Covers for folders, photos and videos; a video carries a play button and a badge. Audio has icons only.
- Audio books are shown by title with the covers of the printed books.
- Home starts with the newest uploads (`createdTime` in Drive, not the date in the name), folders below.
- The header has no link to vaisnava.org. Sign-out and the version are in the profile menu.

The file list lives in Neon since 2026-12-28 (one gzipped row, `docs/METADATA.md`).

Open: see "In progress" in `docs/HANDOVER.md`: signed-in trial on phones.
