import { NextResponse, type NextRequest } from 'next/server';
import { acceptIdentity, identityRequest, signInContext } from '@/lib/regional-sign-in';
import { CONNECT_CODE } from '@/lib/navigation.mjs';
import { OPAQUE_SECRET } from '@/lib/security.mjs';
import { fail, noStore, vkJsonBody } from '@/lib/vk-route';

export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  const context = signInContext(request);
  if (!('config' in context)) return context;
  const body = await vkJsonBody(request, context, ['code']);
  if (body instanceof Response) return body;
  if (typeof body.code !== 'string' || !CONNECT_CODE.test(body.code)) return fail('invalid_request', 400);
  const ticket = request.cookies.get(context.names.social)?.value;
  if (!ticket || !OPAQUE_SECRET.test(ticket)) return fail('social_ticket_expired', 404);
  const result = await identityRequest(context, 'register', { code: body.code, social_ticket: ticket });
  if (result instanceof Response) return result;
  const response = NextResponse.json({ state: 'registered' }, { headers: noStore });
  if (result.state !== 'signed_in' || !acceptIdentity(response, result, context.config.secure)) return fail('unavailable', 503);
  return response;
}
