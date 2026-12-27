---
name: project-v1-launch
description: 2026-12-27 v1 went live; decisions and open items
metadata:
  type: project
---

2026-12-27: v1 live at albums.vaisnava.org (gallery.vaisnava.org redirects).

Decisions (Victor): one shared set for every member; Drive's own player for video; files stay
link-open; audio with play-next; Google or emailed-link sign-in; gallery before any metadata catalogue
(the catalogue is a later, second project). Audio is streamed through the site with the service
account because Google refused direct downloads with a public key.

**Why the Public folder is shared with the service account:** link access alone makes Drive omit
`parents` on `files.get`, and every folder answered 404.

Open:
- Untested: emailed link end to end, iPhone video and locked-screen play-next.
- Viewer: scroll lock ineffective, silent to screen readers, focus returns to first thumbnail,
  stops at page end, no link back to page 1.
- Player: no auto-skip after two failures, no back-to-folder link.
- Shortcut folders do not play as one list.
- Preview deployments cannot sign in (production `BETTER_AUTH_URL`) and share production Redis.
