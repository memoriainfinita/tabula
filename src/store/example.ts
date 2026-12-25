// Hangs the example the first time, and keeps it in the language of the app until someone touches it.
import faro from '../assets/example/faro.jpg';
import mapa from '../assets/example/mapa.jpg';
import olas from '../assets/example/olas.jpg';
import { lang, t } from '../i18n/index.ts';
import { exampleBoard, SCENES, type ExampleTexts, type Scene } from '../model/example.ts';
import { newId, type ImageMeta } from '../model/types.ts';
import { db, type BoardRecord } from './db.ts';

const FILES: Record<Scene, string> = { faro, mapa, olas };
const HUNG = 'tabula-example';

const texts = (): ExampleTexts => ({
  title: t('exTitle'), zone: t('exZone'), move: t('exMove'), photo: t('exPhoto'), pin: t('exPin'), carry: t('exCarry'), rust: t('exRust'), deep: t('exDeep'),
  headline: t('exHeadline'), clip: t('exClip'), yours: t('exYours'), tryIt: t('exTry'), things: t('exThings'), join: t('exJoin'), follow: t('exFollow'),
  alt: { faro: t('exFaro'), mapa: t('exMap'), olas: t('exWaves') },
});

/** Nobody has changed it: it can be said again in another language. */
export const isUntouched = (r: BoardRecord): boolean => r.example !== undefined && r.modified === r.created;

export async function hangExample(): Promise<string> {
  const pictures = await Promise.all(SCENES.map(async (scene) => {
    const blob = await (await fetch(FILES[scene])).blob();
    const { width: w, height: h } = await createImageBitmap(blob);
    const meta: ImageMeta = { id: newId(), name: `${scene}.jpg`, type: 'image/jpeg', w, h };
    return { scene, meta, blob: blob.slice(0, blob.size, 'image/jpeg') };
  }));
  const images = Object.fromEntries(pictures.map((p) => [p.scene, p.meta])) as Record<Scene, ImageMeta>;
  const board = exampleBoard(newId(), texts(), images);
  const now = Date.now();
  // All at once: pictures without a board would be thrown away.
  const tx = (await db()).transaction(['boards', 'images'], 'readwrite');
  for (const { meta, blob } of pictures) await tx.objectStore('images').put({ id: meta.id, meta, blob });
  await tx.objectStore('boards').put({ id: board.id, board, created: now, modified: now, example: lang.value });
  await tx.done;
  return board.id;
}

/** The first time only: whoever takes it down does not find it back, nor does whoever already has boards. */
export async function firstExample() {
  try {
    if (localStorage.getItem(HUNG) !== null) return;
    if (!(await (await db()).count('boards'))) await hangExample();
    localStorage.setItem(HUNG, '1');
  } catch {
    // Without the example the app still works.
  }
}

export async function translateExample() {
  const d = await db();
  const tx = d.transaction(['boards', 'images'], 'readwrite');
  for (const r of await tx.objectStore('boards').getAll()) {
    if (r.trashed || !isUntouched(r) || r.example === lang.value) continue;
    const images: Partial<Record<Scene, ImageMeta>> = {};
    for (const p of r.board.pieces) {
      const found = p.type === 'photo' ? await tx.objectStore('images').get(p.image) : undefined;
      const scene = SCENES.find((s) => found?.meta.name === `${s}.jpg`);
      if (found && scene) images[scene] = found.meta;
    }
    if (SCENES.some((s) => !images[s])) continue;
    const { thumb: _, thumbOf: __, ...rest } = r;
    await tx.objectStore('boards').put({ ...rest, board: exampleBoard(r.id, texts(), images as Record<Scene, ImageMeta>), example: lang.value });
  }
  await tx.done;
}
