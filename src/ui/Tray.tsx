// The shelf under the board: what goes on it, and how it is seen.
import type { ComponentChildren } from 'preact';
import { useRef } from 'preact/hooks';
import { t, type Key } from '../i18n/index.ts';
import { boundsOf, isDrawn } from '../model/geometry.ts';
import { INKS } from '../model/ink.ts';
import { addPieces, makeClip, makeList, makeNote, makePerson, makeSheet, makeStamp, makeSticker, makeSwatch, makeZone } from '../model/ops.ts';
import { isStuck, SHAPES, type Board, type Piece, type Shape } from '../model/types.ts';
import { board, canRedo, canUndo, choosing, commit, draw, drawing, linking, redo, say, select, selectedIds, selectedPiece, startLink, undo } from '../store/app.ts';
import { canRecord, record } from '../store/sounds.ts';
import { placePhotos, placeSounds, stage } from './actions.ts';
import { edit } from './BoardView.tsx';
import { Menu } from './common.tsx';
import { SHAPE_NAME, StickerView } from './Pieces.tsx';
import { lineName } from './Tools.tsx';

function add(make: (b: Board, at: { x: number; y: number }) => Piece) {
  const b = board.value;
  if (!b) return;
  const under = selectedPiece.value;
  const at = stage.current?.spot() ?? { x: b.w / 2, y: b.h / 3 };
  let p = make(b, at);
  if (isStuck(p) && under && under.type !== 'zone' && !isStuck(under)) {
    // On what is selected: a stamp across it, and a sticker by its corner.
    const box = boundsOf(under, stage.current?.heightOf(under.id));
    p = { ...p, ...(p.type === 'stamp' ? { x: box.x + box.w / 2, y: box.y + box.h * 0.6 - 24 } : { x: box.x + box.w - 34, y: box.y + 20 }) };
  } else {
    // Not exactly over the last one.
    while (b.pieces.some((q) => Math.abs(q.x - at.x) < 12 && Math.abs(q.y - at.y) < 12)) { at.x += 26; at.y += 26; }
    p = { ...p, ...at };
    if (p.type === 'zone') p = make(b, at);
  }
  drawing.value = null;
  commit(addPieces(b, [p]));
  linking.value = null;
  choosing.value = false;
  if (p.type === 'swatch' || p.type === 'sticker' || (p.type === 'stamp' && p.text)) select([p.id]);
  else if (p.type === 'sheet' && (p.paper === 'napkin' || p.paper === 'plain')) {
    // What these are for: the hand finds the pencil ready.
    const { id } = p;
    draw();
    requestAnimationFrame(() => stage.current?.approach(id));
  } else edit(p);
}

function Kind({ icon, name, onPick }: { icon: ComponentChildren; name: string; onPick: () => void }) {
  return <button type="button" onClick={onPick}><i>{icon}</i>{name}</button>;
}

const PAPERS: readonly [string, Key, (b: Board, at: { x: number; y: number }) => Piece][] = [
  ['lines', 'paperLines', makeSheet('lines')], ['grid', 'paperGrid', makeSheet('grid')], ['torn', 'paperTorn', makeSheet('torn')],
  ['plain', 'paperPlain', makeSheet('plain')], ['napkin', 'napkin', makeSheet('napkin')], ['clip', 'clip', makeClip], ['list', 'list', makeList], ['person', 'person', makePerson],
];
const STAMPS: readonly [Key, string][] = [['stSolved', INKS[3]], ['stUrgent', INKS[0]], ['stTrue', INKS[2]], ['stFalse', INKS[0]], ['stPending', INKS[2]]];
const SHAPE_COLOR: Record<Shape, string> = {
  question: '#1d4f9e', alert: '#e0a526', check: '#2f7a46', cross: '#c4242c', star: '#e0a526', heart: '#c4242c', arrow: '#c4242c', eye: '#5b4a7d',
};

function Stamps({ close }: { close: () => void }) {
  const put = (make: Parameters<typeof add>[0]) => () => { close(); add(make); };
  return (
    <>
      <h2>{t('stamps')}</h2>
      <div class="stamps">
        {STAMPS.map(([key, color]) => <button type="button" key={key} style={{ '--c': color }} onClick={put(makeStamp(t(key), color))}>{t(key)}</button>)}
        <button type="button" class="own-stamp" onClick={put(makeStamp('', INKS[0]))}>{t('otherText')}</button>
      </div>
      <h2>{t('stickers')}</h2>
      <div class="stickers">
        {SHAPES.map((shape) => <button type="button" key={shape} aria-label={t(SHAPE_NAME[shape])} title={t(SHAPE_NAME[shape])} onClick={put(makeSticker(shape, SHAPE_COLOR[shape]))}><StickerView shape={shape} color={SHAPE_COLOR[shape]} /></button>)}
      </div>
    </>
  );
}

function Voices({ close, open }: { close: () => void; open: () => void }) {
  return (
    <>
      {canRecord() && <button type="button" class="row" onClick={() => { close(); draw(null); void record().catch(() => say(t('noMicrophone'), { stays: true })); }}>{t('record')}</button>}
      <button type="button" class="row" onClick={() => { close(); open(); }}>{t('openSound')}</button>
    </>
  );
}

export function Tray() {
  const files = useRef<HTMLInputElement>(null);
  const folder = useRef<HTMLInputElement>(null);
  const sounds = useRef<HTMLInputElement>(null);
  const take = (input: HTMLInputElement, place: (chosen: File[]) => void) => {
    const chosen = [...(input.files ?? [])];
    input.value = '';
    if (chosen.length) place(chosen);
  };
  const folders = 'webkitdirectory' in HTMLInputElement.prototype;
  const pickSound = () => sounds.current?.click();
  const join = () => {
    const ids = [...selectedIds.value];
    if (linking.value) linking.value = null;
    else startLink(ids.length === 1 ? ids[0] : null);
  };
  const line = board.value?.line;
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
        <Menu up label={<><i class="t-sheet" /><span>{t('sheet')}</span></>}>
          {(close) => <div class="kinds">{PAPERS.map(([id, name, make]) => <Kind key={id} icon={<b class={`k-${id}`} />} name={t(name)} onPick={() => { close(); add(make); }} />)}</div>}
        </Menu>
        <Menu up class="loose" label={<><i class="t-stamp" /><span>{t('stamp')}</span></>}>{(close) => <Stamps close={close} />}</Menu>
        <Menu up class="loose" label={<><i class="t-voice" /><span>{t('voice')}</span></>}>{(close) => <Voices close={close} open={pickSound} />}</Menu>
        <button type="button" class="loose" onClick={() => add(makeSwatch)}><i class="t-swatch" /><span>{t('swatch')}</span></button>
        <button type="button" class="loose" onClick={() => add(makeZone)}><i class="t-zone" /><span>{t('zone')}</span></button>
        <Menu up class="folded" label={<><i class="t-box" /><span>{t('more')}</span></>}>
          {(close) => (
            <>
              <button type="button" class="row" onClick={() => { close(); add(makeSwatch); }}>{t('swatch')}</button>
              <button type="button" class="row" onClick={() => { close(); add(makeZone); }}>{t('zone')}</button>
              <h2>{t('voice')}</h2>
              <Voices close={close} open={pickSound} />
              <Stamps close={close} />
            </>
          )}
        </Menu>
        <button type="button" aria-pressed={drawing.value !== null} onClick={() => (drawing.value ? draw(null) : draw())}><i class="t-pen" /><span>{t('draw')}</span></button>
        <button type="button" aria-pressed={linking.value !== null} onClick={join}><i class={isDrawn(line) ? `t-chalk ${line}` : 't-spool'} /><span>{lineName()}</span></button>
        <input ref={files} class="hidden-file" type="file" accept="image/*" multiple tabIndex={-1} aria-hidden="true" data-pick="photos" onChange={(e) => take(e.currentTarget, (f) => void placePhotos(f))} />
        <input ref={folder} class="hidden-file" type="file" {...{ webkitdirectory: true }} tabIndex={-1} aria-hidden="true" data-pick="folder" onChange={(e) => take(e.currentTarget, (f) => void placePhotos(f, undefined, true))} />
        <input ref={sounds} class="hidden-file" type="file" accept="audio/*" multiple tabIndex={-1} aria-hidden="true" data-pick="sounds" onChange={(e) => take(e.currentTarget, (f) => void placeSounds(f))} />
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
