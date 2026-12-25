// The shelf under the board: what goes on it, and how it is seen.
import { useRef } from 'preact/hooks';
import { t } from '../i18n/index.ts';
import { addPieces, makeClip, makeNote, makeSwatch, makeZone } from '../model/ops.ts';
import type { Board, Piece } from '../model/types.ts';
import { board, canRedo, canUndo, commit, linking, redo, select, selectedIds, undo } from '../store/app.ts';
import { placePhotos, stage } from './actions.ts';
import { edit } from './BoardView.tsx';
import { Menu } from './common.tsx';
import { lineName } from './Tools.tsx';

function add(make: (b: Board, at: { x: number; y: number }) => Piece) {
  const b = board.value;
  if (!b) return;
  const at = stage.current?.spot() ?? { x: b.w / 2, y: b.h / 3 };
  // Not exactly over the last one.
  while (b.pieces.some((p) => Math.abs(p.x - at.x) < 12 && Math.abs(p.y - at.y) < 12)) { at.x += 26; at.y += 26; }
  const p = make(b, at);
  commit(addPieces(b, [p]));
  linking.value = null;
  if (p.type === 'swatch') select([p.id]);
  else edit(p);
}

export function Tray() {
  const files = useRef<HTMLInputElement>(null);
  const folder = useRef<HTMLInputElement>(null);
  const take = (input: HTMLInputElement, isFolder: boolean) => {
    const chosen = [...(input.files ?? [])];
    input.value = '';
    if (chosen.length) void placePhotos(chosen, undefined, isFolder);
  };
  const folders = 'webkitdirectory' in HTMLInputElement.prototype;
  const startThread = () => {
    const ids = [...selectedIds.value];
    linking.value = linking.value ? null : { from: ids.length === 1 ? ids[0] : null };
  };
  const photo = <><i class="t-photo" /><span>{t('photo')}</span></>;
  return (
    <footer class="tray" id="tray">
      <div class="things" role="group" aria-label={t('putOnBoard')}>
        {folders ? (
          <Menu up label={photo}>
            {(close) => (
              <>
                <button type="button" class="row" onClick={() => { close(); files.current?.click(); }}>{t('photos')}</button>
                <button type="button" class="row" onClick={() => { close(); folder.current?.click(); }}>{t('folder')}</button>
              </>
            )}
          </Menu>
        ) : <button type="button" onClick={() => files.current?.click()}>{photo}</button>}
        <button type="button" onClick={() => add(makeNote)}><i class="t-note" /><span>{t('note')}</span></button>
        <button type="button" onClick={() => add(makeClip)}><i class="t-clip" /><span>{t('clip')}</span></button>
        <button type="button" onClick={() => add(makeSwatch)}><i class="t-swatch" /><span>{t('swatch')}</span></button>
        <button type="button" onClick={() => add(makeZone)}><i class="t-zone" /><span>{t('zone')}</span></button>
        <button type="button" aria-pressed={linking.value !== null} onClick={startThread}><i class={board.value?.line === 'chalk' ? 't-chalk' : 't-spool'} /><span>{lineName()}</span></button>
        <input ref={files} class="hidden-file" type="file" accept="image/*" multiple tabIndex={-1} aria-hidden="true" data-pick="photos" onChange={(e) => take(e.currentTarget, false)} />
        <input ref={folder} class="hidden-file" type="file" {...{ webkitdirectory: true }} tabIndex={-1} aria-hidden="true" data-pick="folder" onChange={(e) => take(e.currentTarget, true)} />
      </div>
      <div class="look" role="group" aria-label={t('view')}>
        <button type="button" disabled={!canUndo.value} onClick={undo}>{t('undo')}</button>
        <button type="button" disabled={!canRedo.value} onClick={redo}>{t('redo')}</button>
        <button type="button" aria-label={t('zoomOut')} onClick={() => stage.current?.zoom(0.8)}>−</button>
        <button type="button" aria-label={t('zoomAllLabel')} onClick={() => stage.current?.fit()}>{t('zoomAll')}</button>
        <button type="button" aria-label={t('zoomIn')} onClick={() => stage.current?.zoom(1.25)}>+</button>
      </div>
    </footer>
  );
}
