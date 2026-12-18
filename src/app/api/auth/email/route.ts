import { NextResponse, type NextRequest } from 'next/server';
import { acceptIdentity, attemptCookie, getAttempt, identityRequest, nonce, saveAttempt, signInContext } from '@/lib/regional-sign-in';
import { expireCookie } from '@/lib/security.mjs';
import { fail, noStore, vkJsonBody } from '@/lib/vk-route';

export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  const context = signInContext(request);
  if (!('config' in context)) return context;
  const body = await vkJsonBody(request, context, ['email', 'code', 'returnTo']);
  if (body instanceof Response) return body;
  const { secure } = context.config;
  if (typeof body.email === 'string' && body.code === undefined) {
    const challenge = nonce();
    const result = await identityRequest(context, 'email/send', { email: body.email, challenge });
    if (result instanceof Response) return result;
    if (result.state !== 'sent') return fail('unavailable', 503);
    const response = NextResponse.json({ state: 'sent' }, { headers: noStore });
    saveAttempt(response, secure, 'email', challenge, body.returnTo);
    return response;
  }
  if (typeof body.code !== 'string' || body.email !== undefined || body.returnTo !== undefined) return fail('invalid_request', 400);
  const attempt = await getAttempt(secure, 'email');
  if (!attempt) return fail('invalid_or_expired_code', 401);
  const result = await identityRequest(context, 'email/verify', { code: body.code, challenge: attempt.secret,
    register: !attempt.returnTo.startsWith('/connect?') });
  if (result instanceof Response) return result;
  const response = NextResponse.json({ location: attempt.returnTo }, { headers: noStore });
  if (!acceptIdentity(response, result, secure)) return fail('unavailable', 503);
  expireCookie(response.cookies, attemptCookie(secure, 'email'), secure);
  return response;
}
