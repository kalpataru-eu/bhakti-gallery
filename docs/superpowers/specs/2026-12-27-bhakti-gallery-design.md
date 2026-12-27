# Bhakti Gallery: design

Date: 2026-12-27. Status: approved by Victor 2026-12-27.

## Intent

A web app where people on an email list sign in and browse the photos, videos
and audio of the Google Shared Drive "Bhakti Archive (BG)", with players in the
page. Drive stays the only storage. The purpose beyond that, and the number of
users, were not stated.

## Goals

- Only listed emails get into the gallery. All of them see the same content.
- Browse the folder tree of "Bhakti Archive BG (Public)" as it is on Drive.
- Photos: thumbnail grid and a full-size viewer with previous/next.
- Videos play in Google Drive's embedded player, audio in our own.
- A new file on Drive shows up without anyone touching the app.
- Admins change the email list without a developer.

## Non-goals

- No upload, edit, delete, comments or download button.
- No video bytes through our server (audio does pass through, see Players), and no transcoding.
- No documents, archives, fonts or other non-media files.
- No search in the first version; it comes with the catalogue (Victor chose "gallery first").
- No per-user or per-group folders.
- The other top-level folders ("Private", "Upload", "Admin") are never listed.

## Anti-goals

- A file from outside the Public folder becoming visible, also through a
  shortcut or a hand-typed ID.
- A person not on the list seeing any listing.

## Accepted limit

The Public folder is shared as "anyone with the link". The email list controls
who sees the gallery, not the files: a user can pass a file's link on. Victor
accepted this on 2026-12-27.

## Facts

| Item | Value |
|---|---|
| Shared drive ID | `0ADoepFM5yEXtUk9PVA` |
| Public folder ID | `11UtL96J_VNquozEXiqGXbsvCG5dSN-QY` |
| Public folder content | about 800 videos (720 GB), 1,300 photos, 14,500 audio files |
| Old video formats | AVI, MPEG, MOV, MPEG-TS; Victor confirms Drive plays them |
| Drive API | `files.list` with `supportsAllDrives`, `includeItemsFromAllDrives` |

## Approaches

| Approach | Trade | Verdict |
|---|---|---|
| Ready-made gallery: Lukarn, PiGallery2, Immich | Nothing to write, but each streams video through its own server; Lukarn is very new and showed no audio; the others need a Drive mount | Rejected |
| Own app that streams files through our server | Files could stay private; costs bandwidth and needs converting old video | Rejected |
| Own app with Drive's embedded player | Small, cheap to host, no conversion; access control is on the gallery only | **Chosen by Victor** |

## Parts

**Sign-in.** A maintained library (Better Auth, changed in the plan from Auth.js) with two ways in: Google sign-in,
and a one-time link sent by email for addresses without a Google account
(Victor, 2026-12-27). The email must be verified and on the list, compared case-insensitively. A refused
user sees a short page saying whom to ask.

**Email list.** One Google Sheet, one email per row, edited by admins directly.
The app reads it with its service account. Removing a row locks the person out
within 5 minutes, also with a live session. If the Sheet cannot be read, the
last good copy is used; with no copy, nobody gets in.

**Drive access.** The app has its own service account with viewer access to the
Public folder only, and read-only scopes.

**Listing.** Folders are read one at a time, when opened, and cached for about
15 minutes. Long folders are paged. Before serving a folder or file, the server
checks that it descends from the Public folder. Shortcuts are followed only if
their target is inside it.

**Pages.** Folder view (subfolders, then media), photo viewer, video/audio
player page. Works on a phone. Interface in Bulgarian (Claude's call).

**Players.** Video: iframe of `https://drive.google.com/file/d/<id>/preview`.

Audio: our own player with play-next through a folder (Victor, 2026-12-27:
"play next needed"), an `<audio>` element fed by the gallery itself,
`/api/audio/<id>` (Victor approved streaming on 2026-12-27). The browser first
fetched straight from Google with a public key, which Google refuses with 403
"automated queries", as it does the direct download link. The route checks the
session and the email list and that the id is a playable recording inside the
Public folder, then passes the bytes on from Drive with the service account,
never holding the whole file. A range request gets at most 4 MB (206), so no
answer outlives the function's time limit; the player asks for the rest. On an
error the player retries once, then shows "Отвори в Drive". The browser's
download control is off (`controlsList="nodownload"`). WMA and RealAudio get an
"Open in Drive" link. Lock-screen and background playback on a phone are part
of the test.

Photos: Drive thumbnail URLs at
grid and screen size (`https://drive.google.com/thumbnail?id=<id>&sz=w<px>`,
not officially documented). Image types Drive makes no thumbnail for are hidden.

**Hosting.** Next.js on Vercel, Victor's account, the default `vercel.app`
address for the first version (Claude's call). Email links need a sending service, chosen in the plan. Secrets in 1Password, vault
`Agents`, items `bhakti-gallery.<service>`.

## Risks to check first

The plan starts by testing these on real files, before building pages:

1. Drive's player, embedded on our domain, in Chrome, Safari and on an iPhone,
   signed in to Google and not: MP4, AVI, MPEG, TS, MOV.
1b. The direct audio link in `<audio>`: MP3, M4A, WAV, AAC, OGG, files over
   100 MB, seeking, play-next with the phone locked.
2. Drive's limits on much-viewed link-open files.
3. The thumbnail URL at both sizes.

**If a player test fails** for a format or device, that file gets an "Open in
Drive" link; nothing is converted (Claude's call).

## Later, not in the first version

**A catalogue of the materials** (Victor, 2026-12-27: "we need a round to
categorize all our materials and build a meta database"). A project of its own,
with its own design. The gallery identifies everything by Drive file ID, so
catalogue data (speaker, date, place, event, topic, language) can be attached
later and add search and filters.

Switch link sharing off and have the app add each listed email as a viewer.
Embedded private files can fail where third-party cookies are blocked (Safari,
iPhone), so that needs its own test before the switch.

## Left to the builder

Visual design, caching mechanism, session length, list size per page, sorting
(default: natural order by name), tests.
