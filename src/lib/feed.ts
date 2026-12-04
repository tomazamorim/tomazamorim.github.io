// Posts do blog (Hypotheses) lidos do feed RSS no build. Configuração: src/data/feed.json.
// src/data/posts.json guarda, por post, a foto escolhida e os dados de reserva: se o feed
// não puder ser lido (filtro anti-robô do OpenEdition, rede), a lista vem só dele.
import { feed, isPreview } from './data';
import saved from '../data/posts.json';

export type Post = {
  title: string; url: string; date: string; dateISO: string;
  excerpt?: string; categories?: string[];
  image?: string; imageAlt?: string; credit?: string;
};
type Saved = { url: string; title: string; date: string; categories?: string[]; excerpt?: string; image?: string; imageAlt?: string; credit?: string };

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const fmt = (d: Date) => `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
const norm = (u: string) => u.replace(/^http:/, 'https:').replace(/\/+$/, '');

function decode(s: string) {
  return s.replace(/<!\[CDATA\[(.*?)\]\]>/gs, '$1').replace(/<[^>]+>/g, '')
    .replace(/&#8217;|&#039;|&#0?39;/g, '’').replace(/&#8216;/g, '‘').replace(/&#8220;/g, '“').replace(/&#8221;/g, '”')
    .replace(/&#8211;/g, '–').replace(/&#8212;/g, '—').replace(/&#8230;|\[&#8230;\]/g, '…').replace(/&nbsp;|&#160;/g, ' ')
    .replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
}

export function parseRss(xml: string): Post[] {
  const items = [...xml.matchAll(/<item[\s>][\s\S]*?<\/item>/g)].map((m) => m[0]);
  const posts: Post[] = [];
  for (const it of items) {
    const title = it.match(/<title[^>]*>([\s\S]*?)<\/title>/)?.[1];
    const link = it.match(/<link[^>]*>([\s\S]*?)<\/link>/)?.[1];
    const pub = it.match(/<pubDate[^>]*>([\s\S]*?)<\/pubDate>/)?.[1];
    if (!title || !link || !pub) continue;
    const d = new Date(decode(pub));
    if (isNaN(+d)) continue;
    const desc = it.match(/<description[^>]*>([\s\S]*?)<\/description>/)?.[1];
    const cats = [...it.matchAll(/<category[^>]*>([\s\S]*?)<\/category>/g)].map((m) => decode(m[1]));
    posts.push({
      title: decode(title), url: decode(link), date: fmt(d), dateISO: d.toISOString().slice(0, 10),
      excerpt: desc ? decode(desc).replace(/\s*(The post .*|Continue reading.*)$/, '') : undefined,
      categories: cats,
    });
  }
  return posts;
}

function fromSaved(s: Saved): Post {
  const d = new Date(`${s.date}T12:00:00Z`);
  return { ...s, date: fmt(d), dateISO: s.date };
}

let cache: Promise<{ posts: Post[]; example: boolean; blog: string | null }> | null = null;

async function load() {
  const savedPosts = (saved as Saved[]).map(fromSaved);
  const byUrl = new Map(savedPosts.map((p) => [norm(p.url), p]));
  let fromFeed: Post[] = [];
  if (feed.feed_url) {
    try {
      const r = await fetch(feed.feed_url, { signal: AbortSignal.timeout(15000), headers: { 'User-Agent': 'tomazamorim.com site build (RSS reader)' } });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      fromFeed = parseRss(await r.text());
      if (!fromFeed.length) console.warn('[feed] feed sem itens legíveis; usando posts.json');
    } catch (e) {
      console.warn('[feed] falha ao ler o feed; usando posts.json:', (e as Error).message);
    }
  }
  // Feed manda no título e na data; posts.json dá foto, legenda e categorias (o RSS mistura categorias e tags) e cobre falhas.
  const merged = new Map<string, Post>();
  for (const p of savedPosts) merged.set(norm(p.url), p);
  for (const p of fromFeed) {
    const s = byUrl.get(norm(p.url));
    merged.set(norm(p.url), s ? { ...p, image: s.image, imageAlt: s.imageAlt, credit: s.credit, excerpt: p.excerpt || s.excerpt, categories: s.categories } : { ...p, categories: undefined });
  }
  const posts = [...merged.values()].sort((a, b) => b.dateISO.localeCompare(a.dateISO));
  if (posts.length) return { posts, example: false, blog: feed.blog_name };
  if (isPreview) {
    const ex = Array.from({ length: 3 }, () => ({ title: '[Example post title]', url: '#', date: '[dd Mon yyyy]', dateISO: '' }));
    return { posts: ex, example: true, blog: feed.blog_name };
  }
  return { posts: [], example: false, blog: null };
}

/** Todos os posts (feed + posts.json), do mais novo ao mais antigo; `limit` corta a lista. */
export async function loadPosts(limit: number = feed.limit): Promise<{ posts: Post[]; example: boolean; blog: string | null }> {
  cache ??= load();
  const r = await cache;
  return { ...r, posts: limit > 0 ? r.posts.slice(0, limit) : r.posts };
}
