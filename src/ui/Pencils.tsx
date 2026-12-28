// What is held to draw with, and the bar shown while a voice is being recorded.
import { useEffect, useState } from 'preact/hooks';
import { formatLength, t } from '../i18n/index.ts';
import { HIGHLIGHTS, INKS, type Nib } from '../model/ink.ts';
import { board, draw, drawing, inks, say, type Pencil } from '../store/app.ts';
import { recording, stopRecording } from '../store/sounds.ts';
import { hangSounds } from './actions.ts';
import { Palette } from './common.tsx';

const PENCILS: readonly Pencil[] = ['pen', 'marker', 'highlighter', 'rubber'];

export function Pencils() {
  const now = drawing.value;
  if (!now) return null;
  const color = now === 'rubber' ? null : inks.value[now];
  return (
    <div class="pencils" role="region" aria-label={t('draw')}>
      <span class="nibs" role="group" aria-label={t('drawWith')}>
        {PENCILS.map((p) => (
          <button type="button" key={p} aria-label={t(p)} title={t(p)} aria-pressed={now === p} onClick={() => draw(p)}>
            <i class={`nib ${p}`} style={p === 'rubber' ? {} : { '--c': inks.value[p] }} />
          </button>
        ))}
      </span>
      {color && <Palette colors={now === 'highlighter' ? HIGHLIGHTS : INKS} value={color} onPick={(c) => { inks.value = { ...inks.value, [now as Nib]: c }; }} />}
      <button type="button" class="done" onClick={() => draw(null)}>{t('done')}</button>
    </div>
  );
}

export function Recorder() {
  const from = recording.value;
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (from === null) return;
    setNow(Date.now());
    const tick = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(tick);
  }, [from]);
  if (from === null) return null;
  const end = async (wanted: boolean) => {
    try {
      const b = board.value;
      const sound = await stopRecording(wanted);
      if (sound) await hangSounds([sound], undefined, b);
    } catch {
      say(t('recordFailed'), { stays: true });
    }
  };
  return (
    <div class="hint recording" role="region" aria-label={t('recording')}>
      <i aria-hidden="true" />
      <span role="status">{t('recording')}</span>
      <span role="timer">{formatLength((now - from) / 1000)}</span>
      <button type="button" onClick={() => void end(true)}>{t('stopRecording')}</button>
      <button type="button" onClick={() => void end(false)}>{t('cancel')}</button>
    </div>
  );
}
