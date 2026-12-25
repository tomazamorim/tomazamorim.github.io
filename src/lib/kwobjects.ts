// Keyword objects: one image, GIF, cover, map, portrait or quotation per entry (src/data/keyword-objects.json).
// type: image | cover | map | portrait | gif | quote. A GIF also needs `still`, the frame shown until hover.
// Nothing is shown without a credit: the build stops if it is missing.
import data from '../data/keyword-objects.json';
import { entries, KIND_LABEL, kwUrl3 } from './kwv3';

export interface KwObject {
  slug: string; type: string; credit: string; short?: string;
  src?: string; still?: string; w?: number; h?: number; alt?: string;
  text?: string; lang?: string; translation?: string | null;
}
export const objects = (data as KwObject[]).map((o) => {
  const e = entries.find((x) => x.slug === o.slug);
  if (!e) throw new Error(`keyword-objects: no entry "${o.slug}"`);
  if (!o.credit) throw new Error(`keyword-objects: "${o.slug}" needs a credit`);
  if (o.type === 'quote' ? !o.text : !(o.src && o.w && o.h && o.alt)) throw new Error(`keyword-objects: "${o.slug}" is incomplete`);
  if (o.type === 'gif' && !o.still) throw new Error(`keyword-objects: GIF "${o.slug}" needs a still frame`);
  // same area for every shape, so a wide map and a tall page weigh the same
  const width = o.w && o.h ? Math.round(Math.sqrt(42000 * (o.w / o.h))) : 280;
  return { ...o, width, term: e.term, kind: KIND_LABEL[e.kind], href: kwUrl3(e.slug) };
});
export const objectFor = (slug: string) => objects.find((o) => o.slug === slug);
