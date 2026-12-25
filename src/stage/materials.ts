import cork from '../assets/materials/cork.jpg';
import map from '../assets/materials/map.jpg';
import paper from '../assets/materials/paper.jpg';
import slate from '../assets/materials/slate.jpg';
import wall from '../assets/materials/wall.jpg';
import white from '../assets/materials/white.jpg';
import wood from '../assets/materials/wood.jpg';
import { channels } from '../model/color.ts';
import { GROUND_COLORS, grainOn } from '../model/look.ts';

/** Textures that repeat without a seam, and how wide one is on the board. */
export const TEXTURES = { cork, slate, white, wood, map, wall, paper } as const;
export type Textured = keyof typeof TEXTURES;
const TILE = 420;
export const tileOf = (kind: Textured): number => ({ map: 1400, wood: 640 } as Partial<Record<Textured, number>>)[kind] ?? TILE;

const pixels = new Map<Textured, Promise<ImageData>>();
function read(kind: Textured): Promise<ImageData> {
  let found = pixels.get(kind);
  if (!found) {
    found = (async () => {
      const img = new Image();
      img.src = TEXTURES[kind];
      await img.decode();
      const x = new OffscreenCanvas(img.naturalWidth, img.naturalHeight).getContext('2d', { willReadFrequently: true })!;
      x.drawImage(img, 0, 0);
      return x.getImageData(0, 0, img.naturalWidth, img.naturalHeight);
    })();
    // One that failed is tried again the next time.
    found.catch(() => pixels.delete(kind));
    pixels.set(kind, found);
  }
  return found;
}

const dyed = new Map<string, Promise<string>>();
const KEPT = 24;

/** The texture in another colour: the grain stays, and what changes is what it lies on. */
async function dye(kind: Textured, color: string): Promise<string> {
  const { data, width, height } = await read(kind);
  const mean = [0, 0, 0];
  for (let i = 0; i < data.length; i += 4) for (let c = 0; c < 3; c++) mean[c] += data[i + c];
  const to = channels(color);
  const k = grainOn(color, GROUND_COLORS[kind][0]);
  const varied = kind === 'cork' || kind === 'wood' || kind === 'map';
  const out = new ImageData(width, height);
  const [r, g, b] = mean.map((n) => n / (width * height));
  for (let i = 0; i < data.length; i += 4) {
    const own = [data[i] - r, data[i + 1] - g, data[i + 2] - b];
    // Cork, wood and a map are made of several colours; in the rest only light and dark count, or a black slate would come out brown.
    const even = (own[0] + own[1] + own[2]) / 3;
    for (let c = 0; c < 3; c++) out.data[i + c] = to[c] + (varied ? own[c] : even) * k;
    out.data[i + 3] = 255;
  }
  const canvas = new OffscreenCanvas(width, height);
  canvas.getContext('2d')!.putImageData(out, 0, 0);
  return URL.createObjectURL(await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.9 }));
}

/** Where the texture is: at once in its own colour, and in a moment in another. */
export function texture(kind: Textured, color?: string): string | Promise<string> {
  if (!color || color.toLowerCase() === GROUND_COLORS[kind][0]) return TEXTURES[kind];
  const key = `${kind}${color.toLowerCase()}`;
  const found = dyed.get(key) ?? dye(kind, color);
  // The ones used last are kept: sliding along the colours makes many.
  dyed.delete(key);
  dyed.set(key, found);
  found.catch(() => dyed.delete(key));
  if (dyed.size > KEPT) {
    const [oldest, url] = dyed.entries().next().value!;
    dyed.delete(oldest);
    void url.then((u) => URL.revokeObjectURL(u), () => {});
  }
  return found;
}
