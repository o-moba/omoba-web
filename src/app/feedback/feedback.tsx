'use client';
import { useRef, useState, type FormEvent } from 'react';
import { Brand } from '@/components/brand';
import { LanguageSelector, useLocale } from '@/components/locale-provider';
import { api, ApiFailure } from '@/lib/client-api';

const copy = {
  en: {
    title: 'How was your game?', section: 'Feedback', topic: 'Topic',
    topics: ['General', 'Bug', 'Idea', 'Balance'], device: 'Platform (optional)', web: 'Browser',
    label: 'Your message', prompt: 'What did you enjoy? What would you change?',
    bug: 'What were you doing, what happened and what did you expect?',
    hint: 'No sign-in needed. Please leave out personal details and passwords. We keep reports for 90 days.',
    privacy: 'Privacy', send: 'Send feedback', busy: 'Sending…', thanks: 'Thanks for the feedback!',
    receipt: 'Your message reached the OMOBA team.', home: 'Back to OMOBA',
    failed: 'Delivery could not be confirmed. Your text is still here. Please try again.',
    limited: 'Too many reports. Please try again in an hour.',
  },
  ru: {
    title: 'Как прошла игра?', section: 'Отзывы', topic: 'Тема',
    topics: ['Впечатления', 'Ошибка', 'Идея', 'Баланс'], device: 'Платформа (необязательно)', web: 'Браузер',
    label: 'Ваше сообщение', prompt: 'Что понравилось? Что стоит изменить?',
    bug: 'Что вы делали, что произошло и чего вы ожидали?',
    hint: 'Вход не нужен. Не указывайте личные данные и пароли. Храним отзывы 90 дней.',
    privacy: 'Конфиденциальность', send: 'Отправить отзыв', busy: 'Отправляем…', thanks: 'Спасибо за отзыв!',
    receipt: 'Команда OMOBA получила ваше сообщение.', home: 'Вернуться на сайт',
    failed: 'Не удалось подтвердить отправку. Текст остался в форме. Попробуйте ещё раз.',
    limited: 'Слишком много отзывов. Попробуйте через час.',
  },
  zh: {
    title: '游戏体验如何？', section: '反馈', topic: '主题',
    topics: ['感受', '错误', '建议', '平衡'], device: '平台（可选）', web: '浏览器',
    label: '留言', prompt: '你喜欢什么？希望改变什么？', bug: '当时你在做什么？发生了什么？预期结果是什么？',
    hint: '无需登录。请勿填写个人信息或密码。反馈保留 90 天。', privacy: '隐私政策',
    send: '发送反馈', busy: '发送中…', thanks: '感谢反馈！', receipt: 'OMOBA 团队已收到你的留言。',
    home: '返回 OMOBA', failed: '无法确认发送成功。内容仍在，请重试。', limited: '提交次数过多，请一小时后重试。',
  },
};

export function Feedback({ home }: { home: string }) {
  const { locale } = useLocale();
  const t = copy[locale];
  const [category, setCategory] = useState('other');
  const [message, setMessage] = useState('');
  const [platform, setPlatform] = useState('other');
  const [state, setState] = useState<'idle' | 'busy' | 'sent' | 'limited' | 'failed'>('idle');
  const attempt = useRef<{ body: string; id: string } | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (state === 'busy' || !message.trim()) return;
    const report = { category, platform, locale, message: message.trim() };
    const body = JSON.stringify(report);
    setState('busy');
    try {
      if (attempt.current?.body !== body) attempt.current = { body, id: crypto.randomUUID() };
      const result = await api<{received: boolean}>('feedback', 'POST', report, attempt.current.id, AbortSignal.timeout(15000));
      if (result.received !== true) throw new Error('Missing receipt');
      attempt.current = null;
      setMessage('');
      setState('sent');
    } catch (error) {
      setState(error instanceof ApiFailure && error.status === 429 ? 'limited' : 'failed');
    }
  }

  return <main className="feedback-page">
    <header><a href={home}><Brand section={t.section}/></a><LanguageSelector/></header>
    {state === 'sent' ? <section className="feedback-panel" role="status">
      <h1>{t.thanks}</h1><p>{t.receipt}</p><a className="button primary" href={home}>{t.home} →</a>
    </section> : <form className="feedback-panel" onSubmit={submit}>
      <h1>{t.title}</h1>
      <fieldset disabled={state === 'busy'}>
        <legend>{t.topic}</legend>
        <div className="feedback-topics">
          {['other', 'bug', 'idea', 'balance'].map((key, i) =>
            <button type="button" key={key} aria-pressed={category === key} onClick={() => setCategory(key)}>{t.topics[i]}</button>)}
        </div>
        <label htmlFor="message">{t.label} <span>{message.length} / 2000</span></label>
        <textarea id="message" rows={4} required maxLength={2000} value={message} onChange={e => setMessage(e.target.value)}
          placeholder={category === 'bug' ? t.bug : t.prompt}/>
        <label htmlFor="platform">{t.device}</label>
        <select id="platform" value={platform} onChange={e => setPlatform(e.target.value)}>
          <option value="other">—</option><option value="web">{t.web}</option>
          {['Android', 'iOS', 'Windows', 'macOS', 'Linux'].map(os => <option key={os} value={os.toLowerCase()}>{os}</option>)}
        </select>
      </fieldset>
      <p>{t.hint} <a href="/privacy" target="_blank" rel="noreferrer">{t.privacy} ↗</a></p>
      {(state === 'limited' || state === 'failed') && <p role="alert">{t[state]}</p>}
      <button type="submit" className="button primary" disabled={!message.trim() || state === 'busy'}>{state === 'busy' ? t.busy : t.send}</button>
    </form>}
  </main>;
}
