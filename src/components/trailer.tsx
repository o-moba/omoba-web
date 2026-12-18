'use client';

import { useEffect, useState } from 'react';

export function Trailer({ label }: { label: string }) {
  const [cut, setCut] = useState<'vertical' | 'wide'>();
  useEffect(() => {
    setCut(window.matchMedia('(max-width: 600px) and (orientation: portrait)').matches ? 'vertical' : 'wide');
  }, []);
  // Keep the selected edit on rotation so playback and the playhead survive.
  const path = '/media/trailer/omoba-047-' + cut;
  return <div style={{ marginInline: 'auto', maxWidth: cut === 'vertical' ? 'min(100%, 44svh)' : '100%' }}>
    {cut && <video src={path + '.mp4'} poster={path + '.jpg'} controls playsInline preload="none" aria-label={label}
      style={{ display: 'block', width: '100%', aspectRatio: cut === 'vertical' ? '9/16' : '16/9', background: '#060b16', borderRadius: 12 }} />}
  </div>;
}
