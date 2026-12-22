'use client';
import { useLocale } from './locale-provider';
import { useMarket } from './market-profile';

export function FeedbackLink({ className }: { className?: string }) {
  const { locale } = useLocale();
  const { market } = useMarket();
  if (market === 'cn') return null;
  return <a className={className} href="/feedback">
    {{ en: 'Send feedback', ru: 'Оставить отзыв', zh: '发送反馈' }[locale]}
  </a>;
}
