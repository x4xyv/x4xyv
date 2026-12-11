// عميل YouTube Data API v3. المفتاح يضعه المشرف من لوحة التحكم (config/ctl.ytKey) ويُقيَّد بنطاق الموقع.
// الحصة المجانية 10,000 وحدة يومياً للتطبيق كله: البحث 100 وحدة وما عداه وحدة واحدة، لذلك تُحفظ النتائج على الجهاز.
import { S, setting } from './store.js';
import { OpError } from './ops.js';

const API = 'https://www.googleapis.com/youtube/v3/', H = 3600e3;
export const ytReady = () => !!S.ctl?.ytKey;
/** كل فيديو مر في النتائج، حتى يفتح المشغّل بعنوانه دون طلب جديد. */
export const seen = new Map();

const KEYS = 'ytc:';
function cached(k) {
  try { const x = JSON.parse(localStorage.getItem(KEYS + k)); return x && x.e > Date.now() ? x.v : null; } catch { return null; }
}
function keep(k, v, ttl) {
  const all = Object.keys(localStorage).filter(x => x.startsWith(KEYS));
  if (all.length > 80) all.map(x => { try { return [JSON.parse(localStorage.getItem(x)).e, x]; } catch { return [0, x]; } }).sort((a, b) => a[0] - b[0]).slice(0, 30).forEach(([, x]) => localStorage.removeItem(x));
  try { localStorage.setItem(KEYS + k, JSON.stringify({ e: Date.now() + ttl, v })); } catch { /* المساحة ممتلئة: نكمل دون حفظ */ }
}

const WHY = [
  [/quota|rateLimit|RESOURCE_EXHAUSTED/i, 'انتهت حصة البحث المجانية لهذا اليوم. تتجدد صباحاً، وتستطيع الآن فتح القنوات والمحاضرات المحفوظة أو لصق رابط.'],
  [/REFERRER_BLOCKED|referer/i, 'مفتاح يوتيوب لا يسمح لهذا الموقع. على الإدارة إضافة عنوان التطبيق إلى قيود المفتاح.'],
  [/SERVICE_DISABLED|accessNotConfigured|SERVICE_BLOCKED|ACCESS_DENIED/i, 'خدمة YouTube Data API غير مفعّلة لهذا المفتاح. على الإدارة تفعيلها من Google Cloud.'],
  [/API_KEY_INVALID|keyInvalid|badRequest.*key|API key not valid/i, 'مفتاح يوتيوب غير صحيح. على الإدارة مراجعته من لوحة التحكم.'],
  [/NotFound/i, 'هذا المحتوى غير موجود أو حُذف من يوتيوب.'],
];
async function call(path, params, ttl = H, key = S.ctl?.ytKey) {
  if (!key) throw new OpError('لم تُفعّل الإدارة بحث يوتيوب بعد.');
  const q = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== '' && v != null)).toString(), id = `${path}?${q}`, hit = ttl && cached(id);
  if (hit) return hit;
  let r;
  try { r = await fetch(`${API}${path}?${q}&key=${encodeURIComponent(key)}`, { signal: AbortSignal.timeout?.(15000) }); } catch { throw new OpError('تعذر الوصول إلى يوتيوب. تحقق من الاتصال ثم أعد المحاولة.'); }
  const t = await r.text();
  if (!r.ok) { console.info('youtube', r.status, t.slice(0, 300)); throw new OpError(WHY.find(([re]) => re.test(t))?.[1] || 'رفض يوتيوب الطلب. حاول لاحقاً.'); }
  const v = JSON.parse(t);
  if (ttl) keep(id, v, ttl);
  return v;
}

// نتائج البحث تصل ورموزها مهرّبة (&quot;)، فنفكها مرة واحدة ثم تُهرَّب عند العرض
const plain = s => new DOMParser().parseFromString(s || '', 'text/html').documentElement.textContent;
const pic = t => (t?.medium || t?.high || t?.default)?.url || '';
/** PT1H2M3S ← ثوانٍ */
export const secs = d => { const m = /^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(d || ''); return m ? (+m[1] || 0) * 86400 + (+m[2] || 0) * 3600 + (+m[3] || 0) * 60 + (+m[4] || 0) : 0; };
const item = (kind, id, s, x = {}) => ({ kind, id, title: plain(s.title), by: plain(s.videoOwnerChannelTitle || s.channelTitle), ch: s.videoOwnerChannelId || s.channelId || '', img: pic(s.thumbnails), at: s.publishedAt || '', live: s.liveBroadcastContent === 'live', ...x });
const note = list => { list.forEach(v => { if (v.kind === 'video') seen.set(v.id, { ...seen.get(v.id), ...v }); }); return list; };

/** لماذا لن يعمل الفيديو داخل التطبيق؟ '' إن كان مسموحاً. */
const lockOf = v => (v.status?.embeddable === false ? 'embed' : v.contentDetails?.contentRating?.ytRating === 'ytAgeRestricted' ? 'age' : '');
/** يضيف المدة والمشاهدات (وحدة واحدة لكل 50 فيديو). فشلها لا يمنع عرض النتائج. */
async function details(list) {
  const ids = list.filter(x => x.kind === 'video' && !x.dur).map(x => x.id).slice(0, 50);
  if (!ids.length) return note(list);
  const r = await call('videos', { part: 'contentDetails,statistics,status', id: ids.join(',') }, 12 * H).catch(() => ({ items: [] })), m = new Map((r.items || []).map(v => [v.id, v]));
  return note(list.map(x => { const v = m.get(x.id); return v ? { ...x, dur: secs(v.contentDetails?.duration), views: Number(v.statistics?.viewCount || 0), lock: lockOf(v) } : x; }));
}

/** بحث الفيديوهات محصور في فئة «التعليم» (27) دائماً: يوتيوب مدار للمحتوى التعليمي فقط. */
export async function search({ q, type = 'video', order = 'relevance', dur = '', page = '', ch = '' }) {
  const v = type === 'video', r = await call('search', {
    part: 'snippet', maxResults: 25, q, type, order, pageToken: page, channelId: ch, safeSearch: S.ctl?.ytSafe || 'strict', relevanceLanguage: 'ar', regionCode: 'IQ',
    ...(v ? { videoEmbeddable: 'true', videoDuration: dur, videoCategoryId: '27' } : {}),
  }, 24 * H);
  const list = (r.items || []).filter(x => x.id?.videoId || x.id?.channelId || x.id?.playlistId).map(x => (x.id.videoId ? item('video', x.id.videoId, x.snippet) : x.id.playlistId ? item('list', x.id.playlistId, x.snippet) : item('channel', x.id.channelId, x.snippet)));
  return { list: v ? await details(list) : list, next: r.nextPageToken || '' };
}

export async function video(id) {
  const r = await call('videos', { part: 'snippet,contentDetails,statistics,status', id }, 12 * H), v = r.items?.[0];
  if (!v) return null;
  // عناوين videos وplaylistItems تصل دون تهريب، فلا نفكها حتى لا يتغير نص مثل &lt;
  const x = { ...item('video', id, v.snippet), title: v.snippet.title, by: v.snippet.channelTitle, dur: secs(v.contentDetails?.duration), views: Number(v.statistics?.viewCount || 0), text: v.snippet.description || '', lock: lockOf(v) };
  seen.set(id, x);
  return x;
}

const chan = c => ({ id: c.id, title: c.snippet.title, text: c.snippet.description || '', img: pic(c.snippet.thumbnails), subs: c.statistics?.hiddenSubscriberCount ? 0 : Number(c.statistics?.subscriberCount || 0), videos: Number(c.statistics?.videoCount || 0), uploads: c.contentDetails?.relatedPlaylists?.uploads || '' });
/** قناة بمعرّفها (UC…) أو باسمها (@name). */
export async function channel(ref) {
  const r = await call('channels', { part: 'snippet,statistics,contentDetails', ...(/^UC[\w-]{22}$/.test(ref) ? { id: ref } : { forHandle: ref }) }, 24 * H);
  return r.items?.[0] ? chan(r.items[0]) : null;
}

async function rawItems(list, page, n, ttl) {
  const r = await call('playlistItems', { part: 'snippet,contentDetails', playlistId: list, maxResults: n, pageToken: page }, ttl);
  return { list: (r.items || []).filter(x => x.snippet?.videoOwnerChannelId).map(x => ({ ...item('video', x.contentDetails.videoId, x.snippet, { at: x.contentDetails.videoPublishedAt || '' }), title: x.snippet.title })), next: r.nextPageToken || '' };
}
export async function listItems(list, page = '') {
  const r = await rawItems(list, page, 25, H);
  return { ...r, list: await details(r.list) };
}
export async function playlist(id) {
  const r = await call('playlists', { part: 'snippet,contentDetails', id }, 24 * H), p = r.items?.[0];
  return p ? { ...item('list', id, p.snippet), title: p.snippet.title, n: p.contentDetails.itemCount } : null;
}
export async function channelLists(ch, page = '') {
  const r = await call('playlists', { part: 'snippet,contentDetails', channelId: ch, maxResults: 25, pageToken: page }, 12 * H);
  return { list: (r.items || []).map(p => ({ ...item('list', p.id, p.snippet), title: p.snippet.title, n: p.contentDetails.itemCount })), next: r.nextPageToken || '' };
}

/** القنوات التي يتابعها الطالب من يوتيوب، ثم التي اختارتها الإدارة. */
export const follows = () => setting('ytFollow') || [];
/** أحدث ما نشرته قنوات الطالب والإدارة، الأحدث أولاً. نحو 14 وحدة كل 6 ساعات لكل طالب. */
export async function feed() {
  const refs = [...new Set([...follows(), ...(S.ctl?.ytChannels || [])])].slice(0, 14), ids = refs.filter(x => x.startsWith('UC')), names = refs.filter(x => !x.startsWith('UC'));
  if (!refs.length) return { channels: [], list: [] };
  const got = await Promise.all([
    ids.length ? call('channels', { part: 'snippet,statistics,contentDetails', id: ids.join(',') }, 24 * H).then(r => (r.items || []).map(chan)) : [],
    ...names.map(n => channel(n).then(c => (c ? [c] : []))),
  ].map(p => Promise.resolve(p).catch(e => ({ e }))));
  const ch = got.filter(Array.isArray).flat().sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));
  if (!ch.length && got.some(x => x.e)) throw got.find(x => x.e).e;
  const v = await Promise.all(ch.filter(c => c.uploads).map(c => rawItems(c.uploads, '', 8, 6 * H).then(r => r.list).catch(() => [])));
  return { channels: ch, list: await details(v.flat().sort((a, b) => (a.at < b.at ? 1 : -1)).slice(0, 40)) };
}

/** يجرّب مفتاحاً قبل حفظه. وحدة واحدة. */
export const testKey = key => call('videos', { part: 'id', id: 'dQw4w9WgXcQ' }, 0, key).then(() => true);
