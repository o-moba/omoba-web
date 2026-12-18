// Build market of this web app: which storefront rules, services and sign-in one
// deployment of the player portal serves. Mirrors the game's `shared/src/market.rs`
// exactly: the same variable names, values, presets and override semantics.
//
// - `global` (unset or empty `OMOBA_MARKET`): Europe and the rest of the world,
//   today's product: the Ekza ecosystem and paid Hero Supporter cosmetics (Apple,
//   Solana).
// - `ru`: Russia. No Ekza; Hero tiers sold only through YooKassa payments on this
//   portal (LR-67, ADR-024); sign-in with VK ID (VK, OK, Mail.ru).
// - `cn`: mainland China. Free, no Ekza, no payments; providers not decided yet.
//
// One feature may be flipped per build with `OMOBA_FEATURE_<NAME>=on|off` (empty
// keeps the preset). An unknown market or switch value is an error (fail closed),
// never a fallback. The market is independent of the contour (contour.mjs).
// Portable: no framework, network or Node-only APIs (also bundled for the browser).

export const MARKET_VARIABLE = "OMOBA_MARKET";
export const DEFAULT_MARKET = "global";
export const MARKETS = Object.freeze(["global", "ru", "cn"]);
/** The VK ID app (one public client for VK, OK and Mail.ru); server-only, never a secret. */
export const VKID_CLIENT_VARIABLE = "OMOBA_VKID_CLIENT_ID";

/** `release.py --feature <key>` and `OMOBA_FEATURE_<KEY>`, as in market.rs `Feature`. */
export const FEATURES = Object.freeze([
  Object.freeze({ name: "ekza", key: "ekza", env: "OMOBA_FEATURE_EKZA" }),
  Object.freeze({ name: "supporter", key: "supporter", env: "OMOBA_FEATURE_SUPPORTER" }),
  Object.freeze({ name: "vkSignIn", key: "vk_sign_in", env: "OMOBA_FEATURE_VK_SIGN_IN" }),
]);

/** Each market's preset (market.rs `Market::default_features`). */
export const MARKET_PRESETS = Object.freeze({
  global: Object.freeze({ ekza: true, supporter: true, vkSignIn: false }),
  ru: Object.freeze({ ekza: false, supporter: true, vkSignIn: true }),
  cn: Object.freeze({ ekza: false, supporter: false, vkSignIn: false }),
});

/** Every payment provider id (market.rs `PaymentProvider::key`, markets.py `PAYMENT_PROVIDERS`). */
export const PAYMENT_PROVIDERS = Object.freeze(["apple", "solana", "yookassa"]);

/**
 * Who sells Hero Supporter access in each market while its `supporter` feature is on
 * (market.rs `Market::payment_providers`, markets.py `payment_providers`; ADR-024):
 * global keeps Apple (in the iOS app) and Solana (on this portal); RU sells only
 * through YooKassa on this portal. LR-68/LR-69 make the list per region × channel;
 * `paymentProviders` stays the one accessor.
 */
export const MARKET_PAYMENT_PROVIDERS = Object.freeze({
  global: Object.freeze(["apple", "solana"]),
  ru: Object.freeze(["yookassa"]),
  cn: Object.freeze([]),
});

/** Fallback page language when the player has not chosen one; null keeps negotiation. */
export const MARKET_LOCALES = Object.freeze({ global: null, ru: "ru", cn: "zh" });

/** A market without legal documents, links or age sign configured. */
const NO_LEGAL = Object.freeze({
  version: null, offerVersion: null, privacy: null, terms: null, offer: null, delete: null, source: null,
  supportEmail: null, privacyEmail: null, communityVk: null, communityTelegram: null, ageRating: null,
});
export const LEGAL_VERSION = /^[0-9a-z][0-9a-z.-]{0,31}$/;

/**
 * Each market's legal documents, source link, player channels and age sign (LR-06,
 * LR-07, LR-21): the game's `scripts/markets.py` `Legal` and `shared/src/market.rs`
 * `Market::legal`, field for field and value for value (camelCase here). null is
 * "not provided" and is not shown. `version` is the version of the user agreement and
 * privacy policy the game asks a player to accept; `source` is the public source tree
 * of a release, `{version}` standing for the release (`0.45.0`).
 *
 * `offer` (the public offer for supporter cosmetics, LR-67) is portal-only for now, with
 * its own edition `offerVersion` (the player accepts it at payment, not in the game):
 * the game links `/supporter`, which links the offer; the game table gains it with
 * LR-67/LR-68. `delete` (the public account-deletion page, O-15; the URL for Play's
 * Data safety form) is portal-only too; the game table gains it with the in-app
 * deletion request (LR-69). The portal uses privacyEmail for personal data requests and supportEmail for general help.
 * The community links stay null until the owner provides them.
 */
export const MARKET_LEGAL = Object.freeze({
  global: NO_LEGAL,
  ru: Object.freeze({
    version: "1",
    offerVersion: "1",
    privacy: "https://omoba.ru/privacy",
    terms: "https://omoba.ru/terms",
    offer: "https://omoba.ru/offer",
    delete: "https://omoba.ru/delete",
    source: "https://github.com/o-moba/omoba-bevy/tree/v{version}-ru",
    supportEmail: "wotori@list.ru",
    privacyEmail: "wotori@list.ru",
    communityVk: null,
    communityTelegram: null,
    ageRating: "12+",
  }),
  cn: NO_LEGAL,
});

/**
 * Each market's public landing (LR-22; launch plan section 7: the RU landing is the RU
 * portal's guest home):
 * - `home: "site"`: the OMOBA website is the landing (`OMOBA_SITE_URL`, else the
 *   contour's site). This portal's `/` opens the class workshop and is never indexed.
 * - `home: "portal"`: this portal's own guest home at `/` is the landing (hosted with
 *   the portal, no foreign analytics). Signed-out visitors see the game, its modes and
 *   the downloads; signed-in players go to `/me`. Production lets search engines index
 *   it, with the market's page language (`marketLocale`) as `hreflang`. Every "OMOBA
 *   website" link leads to it, so `OMOBA_SITE_URL` is refused there (`marketProblems`).
 * - `workshop`: `"listed"` keeps the class workshop a normal page; `"experimental"`
 *   labels it experimental and leaves it out of the phone navigation.
 * LR-68 turns the market into a runtime region: `marketLanding` stays the one accessor.
 */
export const MARKET_LANDING = Object.freeze({
  global: Object.freeze({ home: "site", workshop: "listed" }),
  ru: Object.freeze({ home: "portal", workshop: "experimental" }),
  cn: Object.freeze({ home: "site", workshop: "listed" }),
});

/**
 * Pages that exist only with a feature. `/creators`, `/market` and `/sponsor` are
 * Ekza surfaces (Registry, Studio, Ekza library); `/supporter` and `/supporters`
 * belong to the paid Hero membership. Links to `/supporter`, `/supporters` and
 * `/offer` follow one more switch, `supporterLinks`.
 */
export const FEATURE_ROUTES = Object.freeze({
  "/creators": "ekza",
  "/market": "ekza",
  "/sponsor": "ekza",
  "/supporter": "supporter",
  "/supporters": "supporter",
});

/** @param {unknown} value */
function shown(value) {
  return JSON.stringify(String(value).slice(0, 40));
}

/**
 * `OMOBA_MARKET`: unset or empty is `global`; only `global`, `ru` and `cn` (exact,
 * lower case) are valid. Anything else throws.
 * @param {Record<string, string | undefined>} [env]
 * @returns {"global" | "ru" | "cn"}
 */
export function marketName(env = process.env) {
  const raw = env[MARKET_VARIABLE];
  if (raw === undefined || raw === "") return DEFAULT_MARKET;
  if (raw === "global" || raw === "ru" || raw === "cn") return raw;
  throw new Error(MARKET_VARIABLE + ' must be empty, "global", "ru" or "cn" (got ' + shown(raw) + ")");
}

/**
 * One override: unset or empty keeps the preset, `on`/`off` (exact) flip it.
 * @param {string | undefined} raw @param {boolean} preset @param {string} variable
 */
function featureSwitch(raw, preset, variable) {
  if (raw === undefined || raw === "") return preset;
  if (raw === "on") return true;
  if (raw === "off") return false;
  throw new Error(variable + ' must be empty, "on" or "off" (got ' + shown(raw) + ")");
}

/**
 * The market's preset with its `OMOBA_FEATURE_*` overrides applied.
 * @param {Record<string, string | undefined>} [env]
 * @returns {{ekza: boolean, supporter: boolean, vkSignIn: boolean}}
 */
export function marketFeatures(env = process.env) {
  const market = marketName(env);
  const preset = MARKET_PRESETS[market];
  /** @type {Record<string, boolean>} */
  const features = {};
  for (const feature of FEATURES)
    features[feature.name] = featureSwitch(env[feature.env], preset[/** @type {"ekza"} */ (feature.name)], feature.env);
  if (market !== "ru" && features.vkSignIn)
    throw new Error("OMOBA_FEATURE_VK_SIGN_IN=on requires OMOBA_MARKET=ru");
  return /** @type {{ekza: boolean, supporter: boolean, vkSignIn: boolean}} */ (Object.freeze(features));
}

/**
 * @param {Record<string, string | undefined>} [env]
 * @returns {{market: "global" | "ru" | "cn", features: {ekza: boolean, supporter: boolean, vkSignIn: boolean}}}
 */
export function marketProfile(env = process.env) {
  return { market: marketName(env), features: marketFeatures(env) };
}

/**
 * The providers one deployment sells through: the market's list while `supporter` is
 * on, none otherwise (market.rs `providers_of`, markets.py `payment_providers`). An
 * unknown market sells nothing (fail closed).
 * @param {"global" | "ru" | "cn"} market
 * @param {{supporter: boolean}} features
 * @returns {readonly ("apple" | "solana" | "yookassa")[]}
 */
export function paymentProviders(market, features) {
  if (features.supporter !== true || !Object.hasOwn(MARKET_PAYMENT_PROVIDERS, market)) return Object.freeze([]);
  return /** @type {readonly ("apple" | "solana" | "yookassa")[]} */ (MARKET_PAYMENT_PROVIDERS[market]);
}

/**
 * The one switch for Supporter links (LR-67; launch plan section 7, "store-mode portal
 * pages"): the Supporter navigation (`/supporter`, `/supporters`), every other link to
 * `/supporter` and `/supporters`, and the `/offer` link. On while the `supporter`
 * feature is on. A page opened from a store build (`?app=<channel>`, LR-68) passes
 * `storeMode` and shows none of them; the pages themselves keep their routes.
 * @param {{supporter: boolean}} features
 * @param {boolean} [storeMode]
 */
export function supporterLinks(features, storeMode = false) {
  return features.supporter === true && storeMode !== true;
}

/**
 * The same line as market.rs `describe`: `ru (ekza off, supporter on, vk_sign_in on)`.
 * @param {{market: string, features: Record<string, boolean>}} profile
 */
export function describeMarket(profile) {
  const flags = FEATURES.map((f) => f.key + " " + (profile.features[f.name] ? "on" : "off")).join(", ");
  return profile.market + " (" + flags + ")";
}

/**
 * `OMOBA_VKID_CLIENT_ID`: the numeric VK ID app id, or null when unset/empty.
 * A non-numeric value throws (a typo must not silently hide sign-in).
 * @param {Record<string, string | undefined>} [env]
 * @returns {string | null}
 */
export function vkIdClientId(env = process.env) {
  const raw = env[VKID_CLIENT_VARIABLE];
  if (raw === undefined || raw === "") return null;
  if (/^[1-9][0-9]{0,19}$/.test(raw)) return raw;
  throw new Error(VKID_CLIENT_VARIABLE + " must be the numeric VK ID app id (got " + shown(raw) + ")");
}

/**
 * VK ID belongs to the RU account region only, with the feature on and an app id.
 * @param {Record<string, string | undefined>} [env]
 */
export function vkSignInClientId(env = process.env) {
  if (marketName(env) !== "ru") return null;
  return marketFeatures(env).vkSignIn ? vkIdClientId(env) : null;
}

/** @param {unknown} error */
function message(error) {
  return error instanceof Error ? error.message : String(error);
}

/**
 * Every market problem of an environment, empty when it is valid.
 * @param {Record<string, string | undefined>} [env]
 * @returns {string[]}
 */
export function marketProblems(env = process.env) {
  const problems = [];
  try {
    marketName(env);
  } catch (error) {
    problems.push(message(error));
  }
  for (const feature of FEATURES) {
    try {
      featureSwitch(env[feature.env], false, feature.env);
    } catch (error) {
      problems.push(message(error));
    }
  }
  try {
    if (marketName(env) !== "ru" && env.OMOBA_FEATURE_VK_SIGN_IN === "on")
      problems.push("OMOBA_FEATURE_VK_SIGN_IN=on requires OMOBA_MARKET=ru");
  } catch {
    // An invalid market is reported above.
  }
  try {
    vkIdClientId(env);
  } catch (error) {
    problems.push(message(error));
  }
  const legalVersion = env.OMOBA_GLOBAL_LEGAL_VERSION;
  if (legalVersion && (!LEGAL_VERSION.test(legalVersion) || legalVersion.includes('..')))
    problems.push('OMOBA_GLOBAL_LEGAL_VERSION must be a document version');
  // Where the landing is this portal's own home page, its "OMOBA website" links lead
  // there; another website would send players to another market's site (LR-22).
  try {
    const market = marketName(env);
    if (marketLanding(market).home === "portal" && env.OMOBA_SITE_URL)
      problems.push("OMOBA_SITE_URL must be unset in the " + market + " market: its landing is this portal's own home page (got " + shown(env.OMOBA_SITE_URL) + ")");
  } catch {
    // An invalid market is reported above.
  }
  return problems;
}

/**
 * Throws when the market is misconfigured; otherwise returns the profile.
 * @param {Record<string, string | undefined>} [env]
 */
export function assertMarket(env = process.env) {
  const problems = marketProblems(env);
  if (problems.length)
    throw new Error("OMOBA market misconfigured, refusing to build or serve (fail closed):\n  - " + problems.join("\n  - "));
  return marketProfile(env);
}

/**
 * Route gating and nav are fixed when the app is built, so a build may only run
 * with the market and features it was built for.
 * @param {string | undefined} built the `describeMarket` line inlined at build time
 * @param {{market: string, features: Record<string, boolean>}} running
 */
export function assertBuiltMarket(built, running) {
  const actual = describeMarket(running);
  if (built !== actual)
    throw new Error(
      "OMOBA market mismatch, refusing to serve (fail closed): this build was made for " +
        (built || "<unknown>") + " but runs as " + actual + "; rebuild with the runtime " + MARKET_VARIABLE + " and OMOBA_FEATURE_*",
    );
}

/**
 * The feature a page needs, or null. `/market/x` belongs to `/market`.
 * @param {string} pathname
 * @returns {"ekza" | "supporter" | null}
 */
export function routeFeature(pathname) {
  for (const [route, feature] of Object.entries(FEATURE_ROUTES))
    if (pathname === route || pathname.startsWith(route + "/")) return /** @type {"ekza" | "supporter"} */ (feature);
  return null;
}

/**
 * @param {string} pathname
 * @param {{ekza: boolean, supporter: boolean}} features
 */
export function routeEnabled(pathname, features) {
  const feature = routeFeature(pathname);
  return feature === null || features[feature] === true;
}

/**
 * Keeps the links whose page exists in this market (sidebar, mobile nav, guest card).
 * @template {string | readonly [string, ...unknown[]]} T
 * @param {readonly T[]} items an href or a tuple starting with one
 * @param {{ekza: boolean, supporter: boolean}} features
 * @returns {T[]}
 */
export function navForMarket(items, features) {
  return items.filter((item) => routeEnabled(typeof item === "string" ? item : item[0], features));
}

/** @param {"global" | "ru" | "cn"} market */
export function marketLocale(market) {
  return MARKET_LOCALES[market] ?? null;
}

/**
 * The market's legal table (`MARKET_LEGAL`); an unknown market has none (fail closed).
 * @param {"global" | "ru" | "cn"} market
 * @param {Record<string, string | undefined>} [env]
 */
export function marketLegal(market, env = process.env) {
  const version = env.OMOBA_GLOBAL_LEGAL_VERSION;
  if (market === 'global' && version && LEGAL_VERSION.test(version) && !version.includes('..'))
    return { ...NO_LEGAL, version, privacy: '/privacy', terms: '/terms', delete: '/delete', deletionProcedure: 'request', ageRating: '12+',
      supportEmail: 'wotorimovako@gmail.com', privacyEmail: 'wotorimovako@gmail.com' };
  return Object.hasOwn(MARKET_LEGAL, market) ? MARKET_LEGAL[market] : NO_LEGAL;
}

/**
 * The market's public landing (`MARKET_LANDING`); an unknown market has none of its own
 * (fail closed: the website is the landing). The one accessor pages and components use,
 * so LR-68 can switch it to the runtime region.
 * @param {"global" | "ru" | "cn"} market
 */
export function marketLanding(market) {
  return Object.hasOwn(MARKET_LANDING, market) ? MARKET_LANDING[market] : MARKET_LANDING.global;
}
