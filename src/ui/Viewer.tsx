// The photos of the board, one by one, as large as the screen allows.
import { useEffect, useRef, useState } from 'preact/hooks';
import { formatDate, t } from '../i18n/index.ts';
import { viewingOrder } from '../model/ops.ts';
import { board, select } from '../store/app.ts';
import { fullUrl, shown } from '../store/images.ts';
import { stage, viewing } from './actions.ts';
import { Dialog } from './common.tsx';

export function Viewer({ id }: { id: string }) {
  const photos = viewingOrder(board.value!, (image) => shown.value.get(image)?.meta.taken);
  const i = photos.findIndex((p) => p.id === id);
  const p = photos[i];
  const box = useRef<HTMLDialogElement>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  const [room, setRoom] = useState({ w: innerWidth, h: innerHeight });
  const go = (n: number) => {
    const next = photos[i + n];
    if (next) viewing.value = next.id;
  };
  const close = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    viewing.value = null;
    select([id]);
    stage.current?.reveal(id);
  };
  useEffect(() => {
    if (!p) return;
    void fullUrl(p.image);
    // The next one, ready before it is asked for.
    if (photos[i + 1]) void fullUrl(photos[i + 1].image);
  }, [id]);
  useEffect(() => {
    const fit = () => setRoom({ w: innerWidth, h: innerHeight });
    addEventListener('resize', fit);
    return () => removeEventListener('resize', fit);
  }, []);
  if (!p) return null;
  const s = shown.value.get(p.image);
  const c = p.crop ?? { x: 0, y: 0, w: 1, h: 1 };
  const ratio = (c.w * p.ratio) / c.h;
  const when = p.date ?? s?.meta.taken;
  const day = when && formatDate(when, true);
  const w = Math.min(room.w - 24, (room.h - (p.text || day ? 150 : 100)) * ratio);
  return (
    <Dialog
      outer={box}
      label={t('viewer')}
      class="viewer"
      onClose={close}
      onKeyDown={(e) => {
        if (e.key === 'ArrowRight') go(1);
        if (e.key === 'ArrowLeft') go(-1);
      }}
    >
      <div
        class="stage"
        onPointerDown={(e) => { start.current = { x: e.clientX, y: e.clientY }; }}
        onPointerUp={(e) => {
          const from = start.current;
          start.current = null;
          if (!from) return;
          const dx = e.clientX - from.x;
          if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(e.clientY - from.y) * 1.5) go(dx < 0 ? 1 : -1);
          else if (Math.abs(dx) < 6 && e.target === e.currentTarget) close();
        }}
      >
        <figure>
          <div class="picture" style={{ width: `${Math.max(60, w)}px`, aspectRatio: String(ratio) }}>
            {s && <img src={s.full ?? s.thumb} alt={p.alt || p.text || s.meta.name} draggable={false} style={{ width: `${100 / c.w}%`, height: `${100 / c.h}%`, left: `${(-100 * c.x) / c.w}%`, top: `${(-100 * c.y) / c.h}%` }} />}
          </div>
          {(p.text || day) && <figcaption>{p.text}{day && <time dateTime={when}>{day}</time>}</figcaption>}
        </figure>
      </div>
      <div class="bar">
        <button type="button" disabled={i === 0} onClick={() => go(-1)}>{t('previous')}</button>
        <span role="status">{t('position', { i: i + 1, n: photos.length })}</span>
        <button type="button" disabled={i === photos.length - 1} onClick={() => go(1)}>{t('next')}</button>
        {document.fullscreenEnabled && <button type="button" class="wide" onClick={() => void (document.fullscreenElement ? document.exitFullscreen() : box.current?.requestFullscreen())}>{t('fullScreen')}</button>}
        <button type="button" onClick={close}>{t('close')}</button>
      </div>
    </Dialog>
  );
}
