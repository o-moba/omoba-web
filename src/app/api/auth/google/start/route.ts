import { createHash } from 'node:crypto';
import type { NextRequest } from 'next/server';
import { marketFeatures } from '@/lib/market-profile.mjs';
import { portalReturnTo } from '@/lib/navigation.mjs';
import { navigationResponse, nonce, regionalMethods, saveAttempt, signInContext } from '@/lib/regional-sign-in';
import { fail } from '@/lib/vk-route';

export const runtime = 'nodejs';

export async function GET(request: NextRequest) {
  const context = signInContext(request);
  if (!('config' in context)) return context;
  const clientId = process.env.OMOBA_GOOGLE_CLIENT_ID;
  if (!clientId || !(await regionalMethods(context)).methods.includes('google')) return fail('not_found', 404);
  if (request.nextUrl.search.length > 2048) return fail('invalid_query', 400);
  const verifier = nonce();
  const challenge = createHash('sha256').update(verifier).digest('base64url');
  const returnTo = portalReturnTo(request.nextUrl.searchParams.get('returnTo'), marketFeatures());
  const state = createHash('sha256').update(verifier + ':state').digest('hex');
  const identityNonce = createHash('sha256').update(verifier + ':nonce').digest('hex');
  const target = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  target.search = new URLSearchParams({ client_id: clientId,
    redirect_uri: context.config.origin + '/api/auth/google/callback', response_type: 'code',
    scope: 'openid', state, nonce: identityNonce, code_challenge: challenge, code_challenge_method: 'S256',
    prompt: 'select_account' }).toString();
  const response = navigationResponse(context.config.origin, target.href);
  saveAttempt(response, context.config.secure, 'google', verifier, returnTo);
  return response;
}
