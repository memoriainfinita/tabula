// What a board is made of, as styles for the page.
import { useEffect, useState } from 'preact/hooks';
import { frameOf, groundColor, type Look } from '../model/look.ts';
import type { Material } from '../model/types.ts';
import { texture, tileOf } from '../stage/materials.ts';
import { fullUrl, shown } from '../store/images.ts';

/** `part`: how much of its size on the board each repetition takes, for samples. */
export function useGround(m: Material, part = 1): Record<string, string> {
  const own = m.kind === 'own' ? m.image : null;
  const cover = m.kind === 'own' && m.fit === 'cover';
  const kind = m.kind === 'own' || m.kind === 'plain' ? null : m.kind;
  const color = m.kind === 'own' ? undefined : m.color;
  const found = kind && texture(kind, color);
  // While a colour is being dyed the last one stays.
  const [ready, setReady] = useState('');
  useEffect(() => {
    if (own && cover) void fullUrl(own);
  }, [own, cover]);
  useEffect(() => {
    if (!kind) return;
    let wanted = true;
    void Promise.resolve(texture(kind, color)).then((url) => { if (wanted) setReady(url); }, () => {});
    return () => { wanted = false; };
  }, [kind, color]);
  const backgroundColor = groundColor(m);
  if (kind) {
    const url = typeof found === 'string' ? found : ready;
    return { backgroundColor, ...(url && { backgroundImage: `url("${url}")`, backgroundSize: `${tileOf(kind) * part}px` }) };
  }
  const s = own && shown.value.get(own);
  if (!s) return { backgroundColor };
  return cover
    ? { backgroundImage: `url("${s.full ?? s.thumb}")`, backgroundSize: 'cover', backgroundPosition: 'center' }
    : { backgroundImage: `url("${s.thumb}")`, backgroundSize: `${Math.min(600, s.meta.w)}px` };
}

export function frameVars(look: Look): Record<string, string> {
  const { edge, sides } = frameOf(look);
  return { '--frame': `${edge}px`, '--sides': sides.join(' ') };
}
