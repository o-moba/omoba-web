import { acceptedEdition, registrationEdition } from './registration-terms.mjs';
import 'server-only';
import { googleRegionAllowed } from './google-region.mjs';
import { randomBytes } from 'node:crypto';
import { cookies } from 'next/headers';
import { NextResponse, type NextRequest } from 'next/server';
import { contourHostProblem, contourName, requestHostname } from './contour.mjs';
import { marketFeatures, marketName, vkSignInClientId } from './market-profile.mjs';
import { portalReturnTo } from './navigation.mjs';
import { OPAQUE_SECRET, accountUpstreamHeaders, cookieNames, cookieOptions, expireCookie, matchesAccountRegion, portalConfig } from './security.mjs';
import { fail, noStore } from './vk-route';

type Method = 'google' | 'email' | 'email-password';
type SignInContext = Exclude<ReturnType<typeof signInContext>, NextResponse>;
export const attemptSeconds = 300;
export const nonce = () => randomBytes(32).toString('hex');

export function attemptCookie(secure: boolean, method: Method) {
  return `${secure ? '__Host-' : ''}omoba-sign-in-${method}`;
}

export function decodeAttempt(raw: string | undefined) {
  if (!raw || raw.length > 3072) return null;
  try {
    const value = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8'));
    if (typeof value.secret !== 'string' || !OPAQUE_SECRET.test(value.secret)
      || typeof value.returnTo !== 'string' || typeof value.expires !== 'number'
      || value.expires <= Date.now()) return null;
    return { secret: value.secret as string, returnTo: portalReturnTo(value.returnTo, marketFeatures()) };
  } catch { return null; }
}

export function saveAttempt(response: NextResponse, secure: boolean, method: Method, secret: string, returnTo: unknown) {
  const value = Buffer.from(JSON.stringify({ secret, returnTo: portalReturnTo(returnTo, marketFeatures()),
    expires: Date.now() + attemptSeconds * 1000 })).toString('base64url');
  response.cookies.set(attemptCookie(secure, method), value, { ...cookieOptions(secure), maxAge: attemptSeconds });
}

export async function regionalMethods({ config, upstream }: SignInContext) {
  const accountRegion = marketName();
  const unavailable = { methods: [], emailPassword: false };
  if (config.leaderboardOnly) return unavailable;
  try {
    const response = await fetch(config.api + '/v1/auth/methods', {
      headers: upstream, cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(2500),
    });
    if (!response.ok || !matchesAccountRegion(response.headers, accountRegion)) return unavailable;
    const value = await response.json();
    const edition = registrationEdition();
    if (!edition || value.registration_version !== edition.version
        || value.account_region !== accountRegion || !Array.isArray(value.methods)) return unavailable;
    const result: (Method | 'vk')[] = [];
    if (accountRegion === 'ru' && value.methods.includes('vk') && vkSignInClientId()) result.push('vk');
    if (accountRegion === 'global' && value.methods.includes('google') && process.env.OMOBA_GOOGLE_CLIENT_ID
        && await googleRegionAllowed(accountRegion, config.api, upstream)) result.push('google');
    if (value.methods.includes('email')) result.push('email');
    return { methods: result, emailPassword: accountRegion === 'ru' && value.email_password === true && result.includes('email') };
  } catch { return unavailable; }
}

/** The international portal uses the same server-side GeoIP check as the game. */
export async function suggestedAccountRegion({ config, upstream }: SignInContext) {
  if (marketName() !== 'global' || !('X-Real-IP' in upstream)) return null;
  try {
    const response = await fetch(config.api + '/v1/auth/region', {
      headers: upstream, cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(2500),
    });
    if (!response.ok || !matchesAccountRegion(response.headers, 'global')) return null;
    return (await response.json()).region === 'ru' ? 'ru' : null;
  } catch { return null; }
}

export function signInContext(request: NextRequest) {
  try {
    const config = portalConfig();
    if (contourHostProblem(contourName(), requestHostname(request.headers.get('host')))) return fail('configuration_unavailable', 503);
    if (!config.accountEnabled || marketName() === 'cn') return fail('not_found', 404);
    if (config.leaderboardOnly && request.nextUrl.pathname !== '/api/auth/methods') return fail('not_found', 404);
    const upstream = accountUpstreamHeaders(request.headers);
    if (!upstream) return fail('trusted_ingress_required', 503);
    const provider = !['/api/auth/methods', '/api/auth/terms'].includes(request.nextUrl.pathname);
    const version = provider ? acceptedEdition(request, config.secure) : null;
    if (provider && !version) return fail('terms_required', 428);
    return { config, upstream: version ? { ...upstream, 'X-Omoba-Terms': version } : upstream, names: cookieNames(config.secure) };
  } catch { return fail('configuration_unavailable', 503); }
}

export async function identityRequest(context: SignInContext, path: string, body: object) {
  try {
    const response = await fetch(context.config.api + '/v1/auth/social/' + path, {
      method: 'POST', headers: { ...context.upstream, 'Content-Type': 'application/json' },
      body: JSON.stringify(body), cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(13000),
    });
    if (!matchesAccountRegion(response.headers)) return fail('account_region_mismatch', 502);
    const result: unknown = await response.json();
    if (!result || typeof result !== 'object' || Array.isArray(result)) return fail('unavailable', 503);
    const object = result as Record<string, unknown>;
    if (!response.ok) return fail(typeof object.code === 'string' ? object.code : 'unavailable', response.status);
    return object;
  } catch { return fail('unavailable', 503); }
}

export function acceptIdentity(response: NextResponse, result: Record<string, unknown>, secure: boolean) {
  const names = cookieNames(secure);
  const options = cookieOptions(secure);
  if (result.state === 'signed_in' && typeof result.session_token === 'string' && OPAQUE_SECRET.test(result.session_token)) {
    response.cookies.set(names.session, result.session_token, { ...options, maxAge: 7 * 86400 });
    expireCookie(response.cookies, names.social, secure);
  } else if (result.state === 'unlinked' && typeof result.social_ticket === 'string' && OPAQUE_SECRET.test(result.social_ticket)) {
    response.cookies.set(names.social, result.social_ticket, { ...options, maxAge: 1800 });
    expireCookie(response.cookies, names.session, secure);
  } else return false;
  for (const name of [names.pair, names.csrf]) expireCookie(response.cookies, name, secure);
  return true;
}

export function navigationResponse(origin: string, returnTo: string) {
  return NextResponse.redirect(new URL(returnTo, origin), { status: 302, headers: noStore });
}

export async function getAttempt(secure: boolean, method: Method) {
  return decodeAttempt((await cookies()).get(attemptCookie(secure, method))?.value);
}
