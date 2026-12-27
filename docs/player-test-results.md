# Player test results, 2026-12-27

Desktop Chrome, signed in to Google (Claude):

| What | Result |
|---|---|
| Drive preview: MP4 | plays, seeks |
| Drive preview: AVI (2.4 GB) | plays |
| Drive preview: MTS (2.5 GB) | plays, slow start (about 20 s) |
| Drive preview: MOV | plays |
| Thumbnail JPEG, w400 and w2048 | loads |
| `<audio>` with `drive.usercontent.google.com/download` | **fails, every format**: Google answers 403 to cross-site media requests |
| Drive API `alt=media` with the same browser headers (curl, service-account token) | 206 audio/mpeg; not yet tried in a browser |

No MPEG, TIFF or NEF files exist under Public.

iPhone (Victor): video not yet tested.
