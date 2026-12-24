import { useEffect, useState } from 'preact/hooks';
import { t } from '../i18n/index.ts';
import { setSize, smallestSize } from '../model/ops.ts';
import { BUILTIN, MAX_SIDE, type Board, type Material } from '../model/types.ts';
import { TEXTURES } from '../stage/materials.ts';
import { addMaterial, board, commit, dropMaterial, loadMaterials, materials, say } from '../store/app.ts';
import { isFull } from '../store/db.ts';
import { show, shown, takeIn } from '../store/images.ts';
import { exportFile, exportImage } from './actions.ts';
import { Menu } from './common.tsx';
import { outlineOpen } from './Outline.tsx';

function BoardMenu({ b }: { b: Board }) {
  const m = b.material;
  const put = (material: Material) => commit({ ...board.value!, material });
  useEffect(() => {
    void loadMaterials().then(() => show(materials.value.map((x) => x.id)));
  }, []);
  const own = async (file: File | undefined) => {
    if (!file) return;
    try {
      const meta = await takeIn(file);
      await addMaterial(meta.id, meta.name);
      put({ kind: 'own', image: meta.id, fit: 'cover' });
    } catch (e) {
      say(isFull(e) ? t('fullPhotos', { n: 0 }) : t('notRead', { n: 1, names: file.name }), { stays: true });
    }
  };
  const list = [...materials.value];
  // A board opened from a file may bring a material that is not in the list.
  if (m.kind === 'own' && !list.some((x) => x.id === m.image)) list.push({ id: m.image, name: shown.value.get(m.image)?.meta.name ?? '', added: 0 });
  return (
    <>
      <h2>{t('material')}</h2>
      <div class="materials">
        {BUILTIN.map((kind) => (
          <button type="button" key={kind} aria-pressed={m.kind === kind} onClick={() => put({ kind })}>
            <i style={kind === 'plain' ? { background: '#3d5650' } : { backgroundImage: `url("${TEXTURES[kind]}")` }} />
            {t(kind)}
          </button>
        ))}
        {list.map((x) => (
          <span class="own" key={x.id}>
            <button type="button" aria-label={t('ownMaterial', { name: x.name })} aria-pressed={m.kind === 'own' && m.image === x.id} onClick={() => put({ kind: 'own', image: x.id, fit: m.kind === 'own' ? m.fit : 'cover' })}>
              <i style={shown.value.has(x.id) ? { backgroundImage: `url("${shown.value.get(x.id)!.thumb}")`, backgroundSize: 'cover' } : {}} />
              <span class="cut-name">{x.name}</span>
            </button>
            {x.added > 0 && !(m.kind === 'own' && m.image === x.id) && <button type="button" class="drop-own" aria-label={t('dropMaterial', { name: x.name })} onClick={() => void dropMaterial(x.id)}>×</button>}
          </span>
        ))}
        <label class="add">
          <input type="file" accept="image/*" onChange={(e) => { void own(e.currentTarget.files?.[0]); e.currentTarget.value = ''; }} />
          <i>+</i>
          {t('yours')}
        </label>
      </div>
      {m.kind === 'own' && (
        <fieldset class="choice">
          <legend>{t('fit')}</legend>
          <div>
            <button type="button" aria-pressed={m.fit === 'cover'} onClick={() => put({ ...m, fit: 'cover' })}>{t('fitCover')}</button>
            <button type="button" aria-pressed={m.fit === 'tile'} onClick={() => put({ ...m, fit: 'tile' })}>{t('fitTile')}</button>
          </div>
        </fieldset>
      )}
      <h2>{t('size')}</h2>
      <Size b={b} />
    </>
  );
}

function Size({ b }: { b: Board }) {
  const min = smallestSize(b);
  const field = (side: 'w' | 'h') => (
    <span class="side">
      <label for={`side-${side}`}>{t(side === 'w' ? 'width' : 'height')}</label>
      <input
        id={`side-${side}`} type="number" min={min[side]} max={MAX_SIDE} step={100} value={b[side]}
        onChange={(e) => {
          const n = e.currentTarget.valueAsNumber;
          commit(setSize(board.value!, side === 'w' ? n : b.w, side === 'h' ? n : b.h), 'size');
          e.currentTarget.value = String(board.value![side]);
        }}
      />
    </span>
  );
  return <div class="sides">{field('w')}{field('h')}</div>;
}

function ExportMenu({ b, close }: { b: Board; close: () => void }) {
  const [keep, setKeep] = useState(false);
  return (
    <>
      <button type="button" class="row big" onClick={() => { close(); void exportFile(b, keep); }}>{t('exportFile')}<small>{t('exportFileNote')}</small></button>
      <label class="row check"><input type="checkbox" checked={keep} onChange={(e) => setKeep(e.currentTarget.checked)} />{t('keepPlace')}</label>
      <button type="button" class="row big" onClick={() => { close(); void exportImage(b); }}>{t('exportImage')}<small>{t('exportImageNote')}</small></button>
    </>
  );
}

export function TopBar() {
  const b = board.value!;
  return (
    <header class="top">
      <a class="back" href="#/" aria-label={t('backToBoards')}><span aria-hidden="true">‹</span><span class="wide">{t('backToBoards')}</span></a>
      <input class="title" value={b.title} placeholder={t('untitled')} aria-label={t('boardTitle')} maxLength={1000} onInput={(e) => commit({ ...board.value!, title: e.currentTarget.value }, 'title')} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
      <button type="button" aria-expanded={outlineOpen.value} onClick={() => { outlineOpen.value = !outlineOpen.value; }}>{t('find')}</button>
      <Menu label={t('board')}>{() => <BoardMenu b={b} />}</Menu>
      <Menu label={t('export')}>{(close) => <ExportMenu b={b} close={close} />}</Menu>
    </header>
  );
}
