import { UserError } from './util.js';

const esc = (t) => t.replace(/[<>&'"]/g, (ch) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&#39;', '"': '&quot;' })[ch]);
const grad = (id, stops, dir = 'x1="0" y1="0" x2="0" y2="1"') => `<linearGradient id="${id}" ${dir}>${stops.map((s, i) => `<stop offset="${i / (stops.length - 1)}" stop-color="${s}"/>`).join('')}</linearGradient>`;
const glow = (color, r) => `<filter id="g" x="-30%" y="-60%" width="160%" height="220%"><feGaussianBlur stdDeviation="${r}" result="b"/><feFlood flood-color="${color}"/><feComposite in2="b" operator="in" result="c"/><feMerge><feMergeNode in="c"/><feMergeNode in="c"/><feMergeNode in="SourceGraphic"/></feMerge></filter>`;

// Each style: background, extra definitions, and how the text layers are drawn.
const STYLES = {
  neon: { bg: '#0a0614', defs: glow('#ff2bd6', 18), draw: (t) => t('fill="#ffe3fa" filter="url(#g)"') },
  gold: { bg: '#15100a', defs: grad('p', ['#fff3b0', '#e0a526', '#8a5a0b', '#ffe08a']), draw: (t) => t('fill="#3d2605"', 4, 7) + t('fill="url(#p)" stroke="#fff0b8" stroke-width="1.5"') },
  fire: { bg: '#120300', defs: grad('p', ['#fff7a8', '#ff9d00', '#e01b00']) + glow('#ff4a00', 16), draw: (t) => t('fill="url(#p)" filter="url(#g)"') },
  ice: { bg: '#04121f', defs: grad('p', ['#ffffff', '#9fe3ff', '#2f8fd0']) + glow('#3fb8ff', 12), draw: (t) => t('fill="url(#p)" filter="url(#g)" stroke="#e9faff" stroke-width="1.5"') },
  chrome: { bg: '#1a1d22', defs: grad('p', ['#ffffff', '#8d98a6', '#2c333c', '#c9d3de', '#ffffff']), draw: (t) => t('fill="#05070a"', 3, 6) + t('fill="url(#p)" stroke="#eef3f8" stroke-width="1.5"') },
  glitch: { bg: '#08090c', defs: '', draw: (t) => t('fill="#00f0ff"', -6, -2) + t('fill="#ff0048"', 6, 2) + t('fill="#ffffff"') },
  matrix: { bg: '#000a02', defs: glow('#00ff55', 10), draw: (t) => t('fill="#8bffab" filter="url(#g)"') },
  purple: { bg: '#10061c', defs: grad('p', ['#f0d0ff', '#a742ff', '#5a12b5']) + glow('#8f2bff', 14), draw: (t) => t('fill="url(#p)" filter="url(#g)"') },
  rainbow: { bg: '#101014', defs: grad('p', ['#ff3b3b', '#ffb02e', '#ffe94a', '#3ddc6b', '#3aa0ff', '#b35cff'], 'x1="0" y1="0" x2="1" y2="0"'), draw: (t) => t('fill="url(#p)"') },
  '3d': { bg: '#f2b632', defs: '', draw: (t) => Array.from({ length: 12 }, (_, i) => t('fill="#a52e12"', 12 - i, 12 - i)).join('') + t('fill="#fff8e7"') },
};
export const styles = Object.keys(STYLES);

export function logoSvg(style, text) {
  const s = STYLES[style];
  const graphemes = [...new Intl.Segmenter('si', { granularity: 'grapheme' }).segment(text)].length;
  const size = Math.round(Math.min(190, 1500 / Math.max(graphemes, 4)));
  const layer = (attrs, dx = 0, dy = 0) => `<text x="${540 + dx}" y="${270 + size * 0.34 + dy}" text-anchor="middle" font-family="Noto Sans Sinhala, Noto Sans, DejaVu Sans, sans-serif" font-weight="800" font-size="${size}" ${attrs}>${esc(text)}</text>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="540"><defs>${s.defs}</defs><rect width="1080" height="540" fill="${s.bg}"/>${s.draw(layer)}</svg>`;
}
export async function logo(style, text) {
  const sharp = await import('sharp').then((m) => m.default).catch(() => { throw new UserError('මේ server එකේ logo හදන්න බෑ (sharp install වෙලා නෑ).'); });
  return sharp(Buffer.from(logoSvg(style, text))).png().toBuffer();
}
