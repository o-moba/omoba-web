import { GamePrivacy } from '@/components/game-privacy';
import { LegalPage, legalMetadata, loadLegalDocument } from '@/components/legal-page';
import { assertMarket } from '@/lib/market-profile.mjs';

export const dynamic = 'force-dynamic';

// Keep the public game notice independent of registration consent. An active
// versioned agreement takes precedence, including in the Russian market.
async function showGameNotice() {
  return assertMarket().market === 'global' && !(await loadLegalDocument('privacy'));
}

export async function generateMetadata() {
  return await showGameNotice() ? { title: 'OMOBA · Game privacy policy' } : legalMetadata('privacy');
}

export default async function Page() {
  return await showGameNotice() ? <GamePrivacy /> : <LegalPage name="privacy" />;
}
