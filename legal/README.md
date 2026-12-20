# Legal documents

The documents a market's portal publishes (LR-04, LR-06), one folder per market and
version: `legal/<market>/<version>/{privacy,terms,offer}.md`, served at `/privacy`,
`/terms` and `/offer`. Which version is live comes from the market's legal table
(`src/lib/market-profile.mjs` `MARKET_LEGAL`, the same `version` as the game's
`scripts/markets.py` and `shared/src/market.rs`): the page always shows the version the
game asks players to accept, and refuses to render a file whose front matter says
otherwise. The RU edition is included in the repository. The international
portal uses `OMOBA_GLOBAL_LEGAL_VERSION` to select the approved edition at
`legal/global/<version>/{privacy,terms}.md`.

`ru/0-draft/` holds the Russian drafts: a visible «Проект — требует проверки юристом»
banner, no effective date, and `{{…}}` fields (highlighted on the page) for what the
owner still has to fill in: operator, requisites, e-mail, retention periods counsel
decides.

`ru/1/` holds the published RU edition: `privacy.md` and `terms.md` since 2026-11-05 (owner-approved without counsel review; the RKN registry number is added once the operator's notification is registered), and `offer.md`. `ru/0-draft/` stays as the record.

`ru/1/offer.md` is the published offer (edition 1, effective 2026-11-05, owner-approved
without counsel review so YooKassa can moderate the shop). The offer has its own edition,
`offerVersion` in the legal table: players accept it at payment, not in the game, so a new
offer edition does not make the game ask for acceptance again.

## Publishing the counsel-approved texts

1. Copy the approved texts into a new folder, for example `ru/1/`, and set the front
   matter: `version: 1`, `status: final`, `effective: YYYY-MM-DD`, and
   `review: <reviewer>, <date>` (shown under the title). Fill in every `{{…}}`.
2. Change `version` to `1` in the RU legal table in all three places:
   `src/lib/market-profile.mjs` here, and `scripts/markets.py` and
   `shared/src/market.rs` in the game. A new version makes the game ask every player
   to accept again.
3. Record the counsel review (date and reviewer) in the game's `docs/markets.md`
   (RU release runbook, step 1).
4. Keep the old folders: they are the record of what players accepted.
5. `npm test` checks that every document parses, carries the market's version and still
   covers every data category (`tests/legal.test.mjs`).

For `global`, add the approved English privacy policy and terms with the same
final version, provide the effective date, and set `OMOBA_GLOBAL_LEGAL_VERSION`
in the international deployment. Verify that `/privacy` and `/terms` render the
selected edition without signing in. The footer and sign-in form use these links.
Before adding email sign-in to the RU public service, update the RU edition to
describe the login address, one-time codes, regional IP checks and the actual
mail processor. Keep the approved Russian texts and editions in `legal/ru`.

## Format

Front matter between `---` lines: `title`, `version`, `status` (`draft` or `final`),
`effective` (empty for a draft) and an optional `review`. The body is a small Markdown
subset: `##` and `###` headings (an optional `{#anchor}` at the end), `- ` and `1. ` list
items (one line each), `> ` notes, pipe tables and paragraphs. Inline: `**bold**`,
`` `code` ``, `[text](https://…)`, `[text](mailto:…)`, `[text](/page)` and `{{field}}`.
Anything else fails the tests and the page (`src/lib/legal.mjs`), so a typo never ships.

Keep payment-method details out of the privacy policy and the user agreement: they
belong in the offer, which store builds never link (LR-67, LR-68).

`/delete` (account deletion, O-15) is not a versioned document: it is a translated page
(`src/components/deletion.tsx`) that restates the privacy policy's requests section
(`#requests`). When the counsel-approved policy changes that procedure or its deadline,
change the page's strings (`src/lib/deletion-translations.ts`) with it.

## Global edition 2

This pair supersedes the standalone international game privacy notice (version 1)
when activated. Its presence in this tree does not enable accounts. Before rollout,
confirm the operator's review, the actual publication date, regional processing
locations, age requirements and the 30-day removal and notification procedure.
Publish both pages before enabling sign-in. Use the same
`OMOBA_GLOBAL_LEGAL_VERSION=2` for the Global portal, Account API and native
release build. Leave the RU configuration unchanged. Never reuse an edition
number after a published text changes.
