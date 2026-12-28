import { useEffect, useState } from 'preact/hooks';
import { t } from '../i18n/index.ts';
import { imagesOf, isKeptWhole } from '../model/file.ts';
import { frameOf, GROUND_COLORS, groundColor, lineColor, lookOf, THEME_LOOK } from '../model/look.ts';
import { setSize, smallestSize } from '../model/ops.ts';
import { BUILTIN, FIXES, LINES, MAX_SIDE, THEMES, type Board, type Material, type Theme } from '../model/types.ts';
import { addMaterial, board, commit, dressBoard, dropMaterial, loadMaterials, materials, say } from '../store/app.ts';
import { isFull } from '../store/db.ts';
import { show, shown, takeIn } from '../store/images.ts';
import { exportFile, exportImage } from './actions.ts';
import { Choice, Menu, Palette } from './common.tsx';
import { frameVars, useGround } from './ground.ts';
import { outlineOpen } from './Outline.tsx';

const THEME_NAME = { detective: 'detective', chalk: 'chalkTheme', night: 'night', white: 'whiteTheme', studio: 'studio', travel: 'travel' } as const;
const LINE_KIND = { wool: 'wool', twine: 'twine', fine: 'fine', cable: 'cable', chalk: 'chalk', marker: 'marker' } as const;

function ThemeButton({ theme, on }: { theme: Theme; on: boolean }) {
  const look = THEME_LOOK[theme];
  const ground = useGround(look.material, 0.31);
  return (
    <button type="button" aria-pressed={on} onClick={() => dressBoard(look)}>
      <i class={`sample ${theme}`} style={{ ...ground, ...frameVars(look), ...(!frameOf(look).edge && { borderColor: 'transparent' }), '--thread': lineColor(look) }} />
      {t(THEME_NAME[theme])}
    </button>
  );
}

function Ground({ material }: { material: Material }) {
  return <i style={useGround(material, 0.36)} />;
}

function ThemeMenu({ b }: { b: Board }) {
  const m = b.material;
  const look = lookOf(b);
  const put = (material: Material) => dressBoard({ material });
  useEffect(() => {
    void loadMaterials().then(() => show(materials.value.map((x) => x.id)));
  }, []);
  const own = async (file: File | undefined) => {
    if (!file) return;
    try {
      const meta = await takeIn(file);
      await addMaterial(meta.id, meta.name);
      // It stays among the materials, but goes only on the board it was asked for.
      if (board.value?.id === b.id) put({ kind: 'own', image: meta.id, fit: 'cover' });
    } catch (e) {
      say(isFull(e) ? t('fullPhotos', { n: 0 }) : t('notRead', { n: 1, names: file.name }), { stays: true });
    }
  };
  const list = [...materials.value];
  // A board opened from a file may bring a material that is not in the list.
  if (m.kind === 'own' && !list.some((x) => x.id === m.image)) list.push({ id: m.image, name: shown.value.get(m.image)?.meta.name ?? '', added: 0 });
  return (
    <>
      <div class="themes" role="group" aria-label={t('theme')}>
        {THEMES.map((theme) => <ThemeButton key={theme} theme={theme} on={look.theme === theme} />)}
      </div>
      <h2>{t('material')}</h2>
      <div class="materials">
        {BUILTIN.map((kind) => (
          <button type="button" key={kind} aria-pressed={m.kind === kind} onClick={() => { if (m.kind !== kind) put({ kind }); }}>
            <Ground material={m.kind === kind ? m : { kind }} />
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
      {m.kind === 'own'
        ? <Choice label={t('fit')} value={m.fit} options={[['cover', t('fitCover')], ['tile', t('fitTile')]]} onPick={(fit) => put({ ...m, fit })} />
        : <Palette label={t('groundColor')} colors={GROUND_COLORS[m.kind]} value={groundColor(m).toLowerCase()} onPick={(color) => dressBoard({ material: color === GROUND_COLORS[m.kind][0] ? { kind: m.kind } : { kind: m.kind, color } }, 'ground')} />}
      <Choice label={t('line')} value={look.line} options={LINES.map((line) => [line, t(LINE_KIND[line])] as const)} onPick={(line) => dressBoard({ line })} />
      <Choice label={t('fixing')} value={look.fix} options={FIXES.map((fix) => [fix, t(fix)] as const)} onPick={(fix) => dressBoard({ fix })} />
    </>
  );
}

function Size({ b, id }: { b: Board; id: string }) {
  const min = smallestSize(b);
  const field = (side: 'w' | 'h') => (
    <span class="side">
      <label for={`${id}-${side}`}>{t(side === 'w' ? 'width' : 'height')}</label>
      <input
        id={`${id}-${side}`} type="number" min={min[side]} max={MAX_SIDE} step={100} value={b[side]}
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
  const asTheyAre = b.pieces.some((p) => p.type === 'voice') || [...imagesOf(b)].some((id) => isKeptWhole(shown.value.get(id)?.meta.type ?? ''));
  return (
    <>
      <button type="button" class="row big" onClick={() => { close(); void exportFile(b, keep); }}>{t('exportFile')}<small>{t('exportFileNote')}</small></button>
      <label class="row check"><input type="checkbox" checked={keep} onChange={(e) => setKeep(e.currentTarget.checked)} />{t('keepPlace')}</label>
      {!keep && asTheyAre && <p class="aside">{t('asTheyAre')}</p>}
      <button type="button" class="row big" onClick={() => { close(); void exportImage(b); }}>{t('exportImage')}<small>{t('exportImageNote')}</small></button>
    </>
  );
}

export function TopBar() {
  const b = board.value!;
  return (
    <header class="top">
      <a class="back" href="#/" aria-label={t('backToBoards')}><span aria-hidden="true">‹</span><span class="wide">{t('backToBoards')}</span></a>
      <input class="title" size={Math.max(6, Math.min(60, (b.title || t('untitled')).length))} value={b.title} placeholder={t('untitled')} aria-label={t('boardTitle')} maxLength={1000} onInput={(e) => commit({ ...board.value!, title: e.currentTarget.value }, 'title')} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
      <span class="space" />
      <button type="button" class="wide" aria-expanded={outlineOpen.value} onClick={() => { outlineOpen.value = !outlineOpen.value; }}>{t('find')}</button>
      <Menu label={t('theme')}>{() => <ThemeMenu b={b} />}</Menu>
      <Menu class="wide" label={t('size')}>{() => <Size b={b} id="size" />}</Menu>
      <Menu class="wide" label={t('export')}>{(close) => <ExportMenu b={b} close={close} />}</Menu>
      <Menu class="narrow" label={t('more')}>
        {(close) => (
          <>
            <button type="button" class="row" onClick={() => { close(); outlineOpen.value = true; }}>{t('find')}</button>
            <h2>{t('size')}</h2>
            <Size b={b} id="more-size" />
            <h2>{t('export')}</h2>
            <ExportMenu b={b} close={close} />
          </>
        )}
      </Menu>
    </header>
  );
}
