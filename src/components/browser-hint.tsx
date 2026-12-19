import type { Locale } from '@/lib/i18n';

export const practice = {
  en: { play: 'Play in browser', trailer: 'Gameplay trailer', hint: 'Local 3D practice with bots. On iPhone, open the game in Safari and tap Share → Add to Home Screen → Open as Web App.' },
  ru: { play: 'Играть в браузере', trailer: 'Трейлер игры', hint: 'Локальная 3D-тренировка с ботами. На iPhone открой игру в Safari и нажми «Поделиться» → «На экран Домой» → «Открыть как веб-приложение».' },
  zh: { play: '在浏览器中试玩', trailer: '游戏预告片', hint: '本地 3D 人机训练。在 iPhone 上用 Safari 打开游戏，轻点“分享”→“添加到主屏幕”，然后打开“作为网页应用打开”。' }
} satisfies Record<Locale, { play: string; trailer: string; hint: string }>;

export const touchControls = {
  en: 'Drag the left stick or tap the ground to move. Tap the crossed swords to attack or an ability icon to cast. Open the menu to change heroes and start a new match.',
  ru: 'Для движения веди джойстик слева или коснись земли. Скрещённые мечи справа — атака, иконки вокруг — умения. В меню можно сменить героя и начать новый матч.',
  zh: '拖动左侧摇杆或轻点地面移动。轻点右侧交叉双剑攻击，轻点周围的图标施放技能。打开菜单可更换英雄并开始新对局。'
} satisfies Record<Locale, string>;
