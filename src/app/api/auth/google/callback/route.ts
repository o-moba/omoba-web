import { createHash } from 'node:crypto';
import type { NextRequest } from 'next/server';
import { acceptIdentity, attemptCookie, getAttempt, identityRequest, navigationResponse, regionalMethods, signInContext } from '@/lib/regional-sign-in';
import { expireCookie, safeEqual } from '@/lib/security.mjs';
import { marketName } from '@/lib/market-profile.mjs';
import { portalLoginHref } from '@/lib/navigation.mjs';
import { fail } from '@/lib/vk-route';

export const runtime = 'nodejs';

export async function GET(request: NextRequest) {
  const context = signInContext(request);
  if (!('config' in context)) return context;
  if (marketName() !== 'global') return fail('not_found', 404);
  const { config } = context;
  const attempt = await getAttempt(config.secure, 'google');
  const failed = () => {
    const response = navigationResponse(config.origin, portalLoginHref(attempt?.returnTo ?? '/me') + '&regionalSignIn=failed');
    expireCookie(response.cookies, attemptCookie(config.secure, 'google'), config.secure);
    return response;
  };
  if (!attempt || request.nextUrl.search.length > 8192) return failed();
  const expected = createHash('sha256').update(attempt.secret + ':state').digest('hex');
  const query = request.nextUrl.searchParams;
  const code = query.get('code');
  if (!safeEqual(query.get('state'), expected) || !code || query.has('error')) return failed();
  if (!(await regionalMethods(context)).methods.includes('google')) return failed();
  const result = await identityRequest(context, 'google', { code, code_verifier: attempt.secret,
    register: !attempt.returnTo.startsWith('/connect?') });
  if (result instanceof Response) return failed();
  const response = navigationResponse(config.origin, attempt.returnTo);
  if (!acceptIdentity(response, result, config.secure)) return failed();
  expireCookie(response.cookies, attemptCookie(config.secure, 'google'), config.secure);
  return response;
}
