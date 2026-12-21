# Browser play and player portal polish

The player portal retains the Arena/Armory navy/cobalt brand, complete OMOBA
logo, local fonts, locale/market/legal controls, and existing account BFF.
Overview, history, match reports and statistics now emphasize actual player
results. Team scores and damage totals are derived from saved participants;
interrupted/abandoned or missing-winner results remain neutral. Query changes
hide the prior request's rows while same-query background refreshes retain data.

## Browser practice package

`/play` starts the real WASM practice package on demand. This first browser
renderer uses the game's existing authoritative local simulation and seven
standard classes, not the native client's UDP/account/filesystem stack. It is
WebGL 2 3D practice with bots, with keyboard, mouse and touch controls. On touch devices, launch opens the same-origin game page directly so Safari can install the game from its web manifest. The portal requires the webgl2-3d renderer marker and rejects previous sprite bundles. It does not join online matchmaking,
settle results, earn XP/rating, or write account state.

Build the companion game branch with its existing Rust/Trunk tools and assigned
shared cache, then import the complete bounded distribution:

```sh
# In omoba-bevy, with an assigned existing shared Cargo cache:
CARGO_TARGET_DIR=/Volumes/Orico/omoba-build-cache/target-b scripts/build-web.sh

# In omoba-web:
npm run game:import -- /absolute/path/to/omoba-bevy/builds/browser-practice
npm run game:check
OMOBA_MARKET=ru npm run build
```

`public/game/` is generated and ignored. Deployment packaging must include this
directory, as the existing standalone start script does. Merely checking out
the portal branch does not compile the game. The page reports an unavailable
artifact and offers native downloads rather than pretending a missing build is
playable. No CI or deployment configuration was changed by this work.

The importer verifies entry/mode, explicit non-networked/non-ranked flags,
file budgets, WASM magic and every SHA-256. Replacing a distribution first
verifies the destination and removes only obsolete files owned by that verified
build. An unrelated or modified file blocks replacement.

## Identity and framing

The existing VK ID and game-pairing flows accept the allowlisted `/play` return
destination. The server passes only the public display name of a linked account
or an unlinked VK ticket to the outer page. An unlinked VK identity may practise
without being misrepresented as a career account.

The frame receives no token, device key, profile ID or account data. Its fixed
entry is `/game/index.html`; readiness/error messages require the exact current
frame source and same origin. Only `/game/*` allows same-origin embedding; other
pages retain frame denial. Missing game files return 404 instead of portal HTML.

## Verification and limits

Portal unit/security checks, typecheck and production build passed. The existing
legal table was also compared with the companion game's `scripts/markets.py`.
`tests/portal-release.http.mjs` checks the real BFF against an isolated synthetic
Account API, including linked/new VK callbacks, HttpOnly state, return-to-play,
foreign-state rejection, embedding headers and actual WASM MIME/magic.

```sh
node tests/portal-release.fixture.mjs
# In a second terminal, run the portal with loopback test configuration:
OMOBA_MARKET=ru OMOBA_VKID_CLIENT_ID=51234567 OMOBA_ALLOW_INSECURE_LOCAL=1 \
OMOBA_PORTAL_ORIGIN=http://127.0.0.1:3018 \
OMOBA_ACCOUNT_API_URL=http://127.0.0.1:40558 PORT=3018 npm start
# In a third terminal:
REQUIRE_BROWSER_GAME=1 node tests/portal-release.http.mjs
```

The test client ID is synthetic; these checks never contact VK. Actual provider
configuration and a real user's login are separate acceptance steps. Production
Chrome and in-app-browser checks used English at one desktop viewport,
1280 x 720. Fixture profiles/results are visibly named Preview. No production
database, additional UI device/language matrix, touch controls, long-session
load test, completed browser match or online/ranked browser game was accepted.

Online browser play needs a reviewed browser transport/admission bridge to the
UDP lobby/workers, account-bound admission and reconnection proof, and an
authorized server rollout. The local package does not claim to provide them.

## Verdant explorer acceptance

The Global editor at `/creators/map` enables the 3D link only for packages
advertising `mapExplorer: 1`. The editor passes a requirement and optional
instance, never a user-controlled asset URL. The selected model can be
submitted through My uploads in Hub. Hub holds the creator session. The
portal does not receive a Hub token or write to the Registry.

Global practice adds `?map=live` to the game entry. The same-origin scene
endpoint is gated by the Ekza market feature and returns no-store responses.
It reads approved bindings independently from credits. Missing credits omit
the artist link. They cannot promote a model. Only the game owner can activate
a reviewed model. To undo a selection the owner restores the default or
chooses an earlier eligible submission. The separate 24-hour sculpture
request has its own lifecycle.

### Local linked check

Use current game, Registry and portal release candidates with dependencies
installed. Use disposable loopback services only. Set GAME to the absolute
game source directory in each relevant shell. Build the game with
`bash scripts/build-web.sh` from that directory. Start these processes
in separate shells and stop them after the test.

From the Registry root, with PostgreSQL binaries in PG_BINDIR, run

```sh
backend/.venv/bin/python tools/check_map_placement_http.py \
  --model "$GAME/client/assets/map-props/calyx-lantern.glb" \
  --serve-port 30881 --studio-web-url http://127.0.0.1:30882
```

From Registry web, run

```sh
npm run build
HOST=127.0.0.1 PORT=30882 EKZA_STUDIO_WEB_ORIGIN= \
  EKZA_STUDIO_API_URL=http://127.0.0.1:30881/v1/studio npm start
```

From the portal, run

```sh
npm run game:import -- "$GAME/builds/browser-practice"
npm run game:check
npm run build
PORT=30883 OMOBA_MARKET=global OMOBA_FEATURE_EKZA=on \
  OMOBA_PORTAL_ORIGIN=http://127.0.0.1:30883 OMOBA_ACCOUNT_MODE=disabled \
  OMOBA_ALLOW_INSECURE_LOCAL=1 OMOBA_REGISTRY_URL=http://127.0.0.1:30881 \
  OMOBA_STUDIO_URL=http://127.0.0.1:30882 node scripts/start.mjs
```

In a second portal shell with Chrome installed, run

```sh
node tests/creator-map-linked.e2e.mjs
OMOBA_MAP_TEST_MODEL="$GAME/client/assets/map-props/calyx-lantern.glb" \
  OMOBA_MAP_EXPLORER_SCREEN=/tmp/verdant-tour.png npm run test:creator-map
```

The first test uses fixture identities, in-memory storage, real HTTP handlers,
workers and a temporary PostgreSQL database. It withdraws and resubmits the
fixture through Hub, approves and activates via the project API, and checks
both tour and practice on visibility refresh. The second test uses a mock
Registry to exercise the real 30-second timer and reject tampered model bytes.
Neither test covers hosted authentication, CDN caching or a physical device.

### Forest drafts

Filter by object category and select a point on the map or from the scope
selector. The whole group is a fallback. A point choice overrides the group,
and removing that choice restores inheritance. Drafts with per-point choices
or built-in variants export as schema 2. Plain group-only model hashes retain
schema 1. The editor validates point ownership, category and geometry on import
from local storage. Downloaded JSON is a portable record, not a publication.

Packages with `mapDraft: 1` can preview the local draft in the 3D tour. A
normal tour and practice ignore local drafts. The preview resolves saved
digests against the approved library again, with a limit of 16 distinct
target/digest pairs and eight pages per target. It also accepts built-in
variants of the same category. The engine checks fit per instance. An
incompatible model leaves the original visible.

The ten butterfly anchors follow the game's mirrored healing pickup layout.
Their four wing colors are presentation choices for the tour. They do not
create Hub requirements or alter gameplay. Public Hub activation still
operates on the reviewed requirement as a whole.

### Live map preview

With a local game package advertising `mapEditor: 1`, open
`/creators/map` and select **In-game 3D**. The game loads on demand.
Select a category and tap a placement in the scene to edit it. Choosing a
target in the inspector also moves the camera. **Shared map** temporarily
hides local overrides. **Draft** restores them without reloading the frame.

**Try in game** previews an approved model without saving it. **Save to
draft** keeps it locally. Canceling or changing the target ends the trial.
Forest presets and wing colors update the private draft directly. The
preview never submits or publishes a change.

After importing the game and building the portal, check both directions
with the local test Registry and the compiled WebAssembly client.

```sh
OMOBA_MAP_TEST_MODEL="$GAME/client/assets/map-props/calyx-lantern.glb" \
  OMOBA_MAP_EDITOR=1 npm run test:creator-map
```
