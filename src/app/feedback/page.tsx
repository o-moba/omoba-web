import { notFound } from 'next/navigation';
import { marketName } from '@/lib/market-profile.mjs';
import { contourSiteUrl } from '@/lib/navigation.mjs';
import { portalConfig } from '@/lib/security.mjs';
import { Feedback } from './feedback';
import './feedback.css';

export default function FeedbackPage() {
  if (!portalConfig().accountEnabled || marketName() === 'cn') notFound();
  return <Feedback home={contourSiteUrl()} />;
}
