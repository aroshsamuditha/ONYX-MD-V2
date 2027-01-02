import 'dotenv/config';

const env = process.env;
const bool = (v, d) => (v === undefined || v === '' ? d : /^(1|true|on|yes)$/i.test(v));

export const config = {
  sessionId: (env.SESSION_ID || '').trim(),
  owners: (env.OWNER_NUM || '').split(',').map((n) => n.replace(/\D/g, '')).filter(Boolean),
  prefix: env.PREFIX || '.',
  mode: ['public', 'private', 'groups', 'inbox'].includes(env.MODE) ? env.MODE : 'public',
  autoReadStatus: bool(env.AUTO_READ_STATUS, true),
  autoReply: bool(env.AUTO_REPLY, true),
  autoReact: bool(env.AUTO_REACT, true),
  autoSticker: bool(env.AUTO_STICKER, true),
  autoVoice: bool(env.AUTO_VOICE, true),
  // How choices are shown: poll, button or number
  ui: ['poll', 'button', 'number'].includes(env.UI_TYPE) ? env.UI_TYPE : 'poll',
  loading: bool(env.LOADING, true),
  geminiKey: env.GEMINI_API_KEY || '',
  geminiModel: env.GEMINI_MODEL || 'gemini-3.8-flash',
  geminiFallbacks: (env.GEMINI_FALLBACKS || 'gemini-3.5-flash-lite,gemini-3.6-flash').split(',').map((m) => m.trim()).filter(Boolean),
  geminiImageModel: env.GEMINI_IMAGE_MODEL || 'gemini-nano-banana-2.1',
  geminiImagesPerDay: env.GEMINI_IMAGES_PER_DAY ? Number(env.GEMINI_IMAGES_PER_DAY) || 0 : 10,
  aiPatience: 10_000,
  retryPause: 2000,
  pollinationsKey: env.POLLINATIONS_API_KEY || '',
  omdbKey: env.OMDB_API_KEY || '',
  ytdlp: env.YTDLP_PATH || 'yt-dlp',
  ytdlpCookies: env.YTDLP_COOKIES || '',
  downloadApiKey: (env.DOWNLOAD_API_KEY || '').trim(),
  maxMinis: env.MAX_MINI_BOTS ? Number(env.MAX_MINI_BOTS) || 0 : 5,
  maxFileMb: Number(env.MAX_FILE_MB) || 60,
  maxMovieMb: Number(env.MAX_MOVIE_MB) || 1000,
  port: Number(env.PORT) || 8000,
  image: 'https://raw.githubusercontent.com/aroshsamuditha/ONYX-MEDIA/refs/heads/main/oNYX%20bOT.jpg',
  media: 'https://raw.githubusercontent.com/aroshsamuditha/ONYX-MEDIA/refs/heads/main/',
  footer: '> 🌀 ONYX MD 🔥 By Arosh Samuditha',
};
