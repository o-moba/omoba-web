import { NextResponse, type NextRequest } from 'next/server';
import { marketFeatures, marketName } from '@/lib/market-profile.mjs';
import { portalReturnTo } from '@/lib/navigation.mjs';
import { acceptIdentity, attemptCookie, getAttempt, identityRequest, nonce, saveAttempt, signInContext } from '@/lib/regional-sign-in';
import { expireCookie } from '@/lib/security.mjs';
import { fail, noStore, vkJsonBody } from '@/lib/vk-route';

export const runtime = 'nodejs';
const method = 'email-password';

export async function POST(request: NextRequest) {
  const context = signInContext(request);
  if (!('config' in context)) return context;
  if (marketName() !== 'ru') return fail('not_found', 404);
  const body = await vkJsonBody(request, context, ['action', 'email', 'code', 'password', 'returnTo']);
  if (body instanceof Response) return body;
  const { secure } = context.config;

  if (body.action === 'register' && typeof body.email === 'string'
      && body.password === undefined && body.code === undefined) {
    const challenge = nonce();
    const result = await identityRequest(context, 'email/password/send', { email: body.email, challenge });
    if (result instanceof Response) return result;
    if (result.state !== 'sent') return fail('unavailable', 503);
    const response = NextResponse.json({ state: 'sent' }, { headers: noStore });
    saveAttempt(response, secure, method, challenge, body.returnTo);
    return response;
  }

  let returnTo: string;
  let result;
  if (body.action === 'confirm' && typeof body.code === 'string' && typeof body.password === 'string'
      && body.email === undefined && body.returnTo === undefined) {
    const attempt = await getAttempt(secure, method);
    if (!attempt) return fail('invalid_or_expired_code', 401);
    returnTo = attempt.returnTo;
    result = await identityRequest(context, 'email/password/confirm', {
      code: body.code, password: body.password, challenge: attempt.secret,
      register: !returnTo.startsWith('/connect?'),
    });
  } else if (body.action === 'sign_in' && typeof body.email === 'string' && typeof body.password === 'string'
      && body.code === undefined) {
    returnTo = portalReturnTo(body.returnTo, marketFeatures());
    result = await identityRequest(context, 'email/password/sign-in', {
      email: body.email, password: body.password, register: !returnTo.startsWith('/connect?'),
    });
  } else {
    return fail('invalid_request', 400);
  }
  if (result instanceof Response) return result;
  const response = NextResponse.json({ location: returnTo }, { headers: noStore });
  if (!acceptIdentity(response, result, secure)) return fail('unavailable', 503);
  expireCookie(response.cookies, attemptCookie(secure, method), secure);
  return response;
}
