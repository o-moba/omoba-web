import { NextResponse, type NextRequest } from 'next/server';
import { signInContext } from '@/lib/regional-sign-in';
import { registrationEdition, termsCookie } from '@/lib/registration-terms.mjs';
import { cookieOptions } from '@/lib/security.mjs';
import { fail, noStore, vkJsonBody } from '@/lib/vk-route';

export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  const context = signInContext(request);
  if (!('config' in context)) return context;
  const body = await vkJsonBody(request, context, ['accepted', 'edition']);
  if (body instanceof Response) return body;
  const edition = registrationEdition();
  if (!edition || body.accepted !== true || body.edition !== edition.key) return fail('terms_required', 428);
  const secure = context.config.secure;
  const response = NextResponse.json({ accepted: true }, { headers: noStore });
  response.cookies.set(termsCookie(secure), edition.key, { ...cookieOptions(secure), maxAge: 1800 });
  return response;
}
