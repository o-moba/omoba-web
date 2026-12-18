# Face Studio

The creator library links to `/creators/faces` in markets with the Ekza feature.
The seven starters in `src/lib/face-defaults.json` mirror the original slots of
OMOBA's `client/assets/faces/defaults.json`. Keep these snapshots in sync.
The [SDK format](https://github.com/ekza-space/ekza-bevy-sdk/tree/v0.10.0#animated-avatar-faces)
defines the authoritative frame, brush and byte limits. The browser uses
Canvas to approximate the glow. Desktop OMOBA renders the downloaded file
through the SDK. Save a download before replacing a draft or leaving the page.

Only explicit submit and status requests contact the account service.
The server requires a player session, a valid CSRF token on POST and explicit
permission. GET and POST use the existing account proxy at
`/api/me/face-submissions` with `?permission=omoba-v1` on POST. The API
enforces the market boundary, validation, per-owner quota and digest deduplication.
An approval makes the art eligible for inclusion in a future build.
The game repository describes operator review in `docs/animated-faces.md`.

Run `node --test tests/faces.test.mjs` and `npm run typecheck`. With the portal
running on loopback port 3010, run `node tests/faces.e2e.mjs` for the local
editing and export check. It does not submit any content.
