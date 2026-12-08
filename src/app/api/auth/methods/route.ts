import { NextResponse, type NextRequest } from 'next/server';
import { regionalMethods, signInContext, suggestedAccountRegion } from '@/lib/regional-sign-in';
import { noStore } from '@/lib/vk-route';
import { marketName } from '@/lib/market-profile.mjs';

export const runtime = 'nodejs';

export async function GET(request: NextRequest) {
  const context = signInContext(request);
  if (!('config' in context)) return context;
  const { methods, emailPassword } = await regionalMethods(context);
  const suggestion = methods.length === 0 ? await suggestedAccountRegion(context) : null;
  return NextResponse.json({ account_region: marketName(), methods, ...(emailPassword ? { email_password: true } : {}), ...(suggestion ? { suggested_region: suggestion } : {}) }, { headers: noStore });
}
