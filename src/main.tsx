import '@fontsource/kalam/latin-400.css';
import '@fontsource/kalam/latin-700.css';
import '@fontsource/kalam/latin-ext-400.css';
import '@fontsource/kalam/latin-ext-700.css';
import './styles/app.css';
import { signal } from '@preact/signals';
import { render } from 'preact';
import { t } from './i18n/index.ts';
import { board, closeBoard, editing, flush, hush, openBoard, say, tidy, titleOf, toast } from './store/app.ts';
import { db, held } from './store/db.ts';
import { firstExample } from './store/example.ts';
import { BoardView } from './ui/BoardView.tsx';
import { Wall } from './ui/Wall.tsx';

const state = signal<'starting' | 'wall' | 'board' | 'closed'>('starting');

function Toast() {
  const now = toast.value;
  return (
    <div class="toast-area" role="status">
      {now && (
        <div class="toast">
          <span>{now.text}</span>
          {now.action && <button type="button" onClick={() => { const { run } = now.action!; hush(); run(); }}>{now.action.label}</button>}
          {now.stays && <button type="button" aria-label={t('close')} onClick={hush}>×</button>}
        </div>
      )}
    </div>
  );
}

function App() {
  document.title = state.value === 'board' && board.value ? `${titleOf(board.value)} · Tabula` : 'Tabula';
  return (
    <>
      {state.value === 'wall' && <Wall />}
      {state.value === 'board' && board.value && <BoardView key={board.value.id} />}
      {state.value === 'closed' && <main class="closed"><h1>Tabula</h1><p>{t('noStorage')}</p></main>}
      <Toast />
    </>
  );
}

let turn = 0;
async function route() {
  const mine = ++turn;
  const id = /^#\/([\w-]+)$/.exec(location.hash)?.[1];
  editing.value = null;
  // The text being written goes to the board as its box disappears.
  await new Promise(requestAnimationFrame);
  if (id && id === board.value?.id) return;
  await closeBoard();
  const opened = id ? await openBoard(id) : false;
  if (mine !== turn) return;
  if (id && !opened) history.replaceState(null, '', '#/');
  state.value = opened ? 'board' : 'wall';
}

// Leaving the page or the phone going to sleep: what is being written is kept too.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'hidden') return;
  editing.value = null;
  setTimeout(() => void flush());
});
addEventListener('pagehide', () => void flush());

async function start() {
  render(<App />, document.getElementById('app')!);
  held.tell = () => say(t('closeOthers'), { stays: true });
  try {
    await db();
    hush();
    await tidy();
    await firstExample();
  } catch {
    state.value = 'closed';
    return;
  }
  addEventListener('hashchange', () => void route());
  await route();
}
void start();

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  void navigator.serviceWorker.register('./sw.js').then((reg) => {
    const offer = (worker: ServiceWorker | null) => {
      if (!worker || !navigator.serviceWorker.controller) return;
      const ask = () => say(t('updateReady'), { stays: true, action: { label: t('update'), run: () => worker.postMessage({ type: 'skip-waiting' }) } });
      if (worker.state === 'installed') ask();
      else worker.addEventListener('statechange', () => { if (worker.state === 'installed') ask(); });
    };
    offer(reg.waiting);
    reg.addEventListener('updatefound', () => offer(reg.installing));
  });
  const had = navigator.serviceWorker.controller !== null;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (had) void flush().then(() => location.reload());
  });
}
