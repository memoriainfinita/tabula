// Choosing which part of a photo shows. The photo itself is not changed.
import { useEffect, useRef, useState } from 'preact/hooks';
import { t, type Key } from '../i18n/index.ts';
import { updatePieces } from '../model/ops.ts';
import type { Crop } from '../model/types.ts';
import { board, byId, commit } from '../store/app.ts';
import { fullUrl, shown } from '../store/images.ts';
import { cropping } from './actions.ts';
import { Dialog } from './common.tsx';

const WHOLE: Crop = { x: 0, y: 0, w: 1, h: 1 };
const MIN = 0.05;
type Grip = 'tl' | 'tr' | 'bl' | 'br' | 'all';
const NAMES: Record<Grip, Key> = { all: 'cropMove', tl: 'cornerTL', tr: 'cornerTR', bl: 'cornerBL', br: 'cornerBR' };
const keep = (n: number, low: number, high: number) => Math.min(high, Math.max(low, n));

export function pull(c: Crop, grip: Grip, dx: number, dy: number): Crop {
  if (grip === 'all') return { ...c, x: keep(c.x + dx, 0, 1 - c.w), y: keep(c.y + dy, 0, 1 - c.h) };
  const right = c.x + c.w;
  const bottom = c.y + c.h;
  const x = grip[1] === 'l' ? keep(c.x + dx, 0, right - MIN) : c.x;
  const y = grip[0] === 't' ? keep(c.y + dy, 0, bottom - MIN) : c.y;
  const r = grip[1] === 'r' ? keep(right + dx, c.x + MIN, 1) : right;
  const b = grip[0] === 'b' ? keep(bottom + dy, c.y + MIN, 1) : bottom;
  return { x, y, w: r - x, h: b - y };
}

export function CropDialog({ id }: { id: string }) {
  const p = byId.value.get(id);
  const photo = p?.type === 'photo' ? p : null;
  const [c, setC] = useState<Crop>(photo?.crop ?? WHOLE);
  const box = useRef<HTMLDivElement>(null);
  const hold = useRef<{ grip: Grip; x: number; y: number; from: Crop } | null>(null);
  const [room, setRoom] = useState({ w: innerWidth, h: innerHeight });
  useEffect(() => {
    if (photo) void fullUrl(photo.image);
    const fit = () => setRoom({ w: innerWidth, h: innerHeight });
    addEventListener('resize', fit);
    return () => removeEventListener('resize', fit);
  }, []);
  if (!photo) return null;
  const s = shown.value.get(photo.image);
  const close = () => { cropping.value = null; };
  const apply = () => {
    const whole = c.w > 0.999 && c.h > 0.999;
    commit(updatePieces(board.value!, new Set([id]), (q) => {
      if (q.type !== 'photo') return q;
      const { crop: _, ...rest } = q;
      return whole ? rest : { ...rest, crop: c };
    }));
    close();
  };
  const grip = (g: Grip) => (
    <button
      type="button"
      key={g}
      class={`grip ${g}`}
      aria-label={t(NAMES[g])}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        hold.current = { grip: g, x: e.clientX, y: e.clientY, from: c };
      }}
      onPointerMove={(e) => {
        const h = hold.current;
        const r = box.current?.getBoundingClientRect();
        if (h && r) setC(pull(h.from, h.grip, (e.clientX - h.x) / r.width, (e.clientY - h.y) / r.height));
      }}
      onPointerUp={() => { hold.current = null; }}
      onPointerCancel={() => { hold.current = null; }}
      onKeyDown={(e) => {
        const way = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
        if (!way) return;
        e.preventDefault();
        const n = e.shiftKey ? 0.1 : 0.01;
        setC(pull(c, g, way[0] * n, way[1] * n));
      }}
    />
  );
  const w = Math.max(120, Math.min(room.w - 72, 900, (room.h - 190) * photo.ratio));
  return (
    <Dialog label={t('cropPhoto')} class="cropper" onClose={close}>
      <div ref={box} class="whole" style={{ width: `${w}px`, aspectRatio: String(photo.ratio) }}>
        {s && <img src={s.full ?? s.thumb} alt={photo.alt || photo.text || s.meta.name} draggable={false} />}
        <div class="window" style={{ left: `${c.x * 100}%`, top: `${c.y * 100}%`, width: `${c.w * 100}%`, height: `${c.h * 100}%` }}>
          {(['all', 'tl', 'tr', 'bl', 'br'] as const).map(grip)}
        </div>
      </div>
      <div class="bar">
        <small>{t('cropHint')}</small>
        <button type="button" onClick={() => setC(WHOLE)}>{t('wholePhoto')}</button>
        <button type="button" onClick={close}>{t('cancel')}</button>
        <button type="button" class="main" onClick={apply}>{t('apply')}</button>
      </div>
    </Dialog>
  );
}
