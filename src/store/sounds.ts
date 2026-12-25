// Voices: recording them, taking them in from files, and playing them one at a time.
import { signal } from '@preact/signals';
import { isSoundType } from '../model/file.ts';
import { newId, type SoundMeta } from '../model/types.ts';
import { db } from './db.ts';

// ---- Playing

/** The recording that sounds now, and how far it has gone, in seconds. */
export const playing = signal<{ id: string; at: number } | null>(null);
let player: HTMLAudioElement | null = null;

export function hushSound() {
  if (!player) return;
  player.pause();
  URL.revokeObjectURL(player.src);
  player = null;
  playing.value = null;
}

/** Plays a recording, or stops it if it is the one that sounds. */
export async function play(id: string): Promise<void> {
  const same = playing.value?.id === id;
  hushSound();
  if (same) return;
  const found = await (await db()).get('sounds', id);
  if (!found) throw new Error('missing sound');
  hushSound();
  const audio = new Audio(URL.createObjectURL(found.blob));
  player = audio;
  playing.value = { id, at: 0 };
  audio.ontimeupdate = () => { if (player === audio) playing.value = { id, at: audio.currentTime }; };
  audio.onended = () => { if (player === audio) hushSound(); };
  try {
    await audio.play();
  } catch (e) {
    // Stopped before it began to sound: nothing is wrong.
    if (player !== audio) return;
    hushSound();
    throw e;
  }
}

// ---- Taking in

const ALIAS: Record<string, string> = {
  'audio/x-m4a': 'audio/mp4', 'audio/m4a': 'audio/mp4', 'video/mp4': 'audio/mp4', 'audio/mp3': 'audio/mpeg', 'audio/x-wav': 'audio/wav', 'audio/wave': 'audio/wav',
  'audio/vnd.wave': 'audio/wav', 'audio/x-flac': 'audio/flac', 'audio/opus': 'audio/ogg', 'video/webm': 'audio/webm', 'application/ogg': 'audio/ogg', 'audio/x-aac': 'audio/aac',
};
const BY_NAME: Record<string, string> = {
  mp3: 'audio/mpeg', m4a: 'audio/mp4', wav: 'audio/wav', ogg: 'audio/ogg', oga: 'audio/ogg', opus: 'audio/ogg', flac: 'audio/flac', aac: 'audio/aac', weba: 'audio/webm',
};
const plainType = (type: string) => {
  const bare = type.split(';')[0].trim().toLowerCase();
  return ALIAS[bare] ?? bare;
};
const typeOf = (f: File) => plainType(f.type) || (BY_NAME[f.name.split('.').at(-1)!.toLowerCase()] ?? '');
export const looksLikeSound = (f: File): boolean => f.type.startsWith('audio/') || /\.(mp3|m4a|wav|ogg|oga|opus|flac|aac|weba)$/i.test(f.name);

/** How long it lasts. A recording made by the browser does not say until it is read to the end. */
function measure(blob: Blob): Promise<number> {
  const url = URL.createObjectURL(blob);
  const audio = new Audio();
  audio.preload = 'metadata';
  return new Promise<number>((ok, no) => {
    audio.onerror = () => no(new Error('not a sound'));
    audio.onloadedmetadata = () => {
      if (Number.isFinite(audio.duration)) return ok(audio.duration);
      audio.ondurationchange = () => { if (Number.isFinite(audio.duration)) ok(audio.duration); };
      audio.currentTime = 1e7;
      setTimeout(() => ok(Number.isFinite(audio.duration) ? audio.duration : 0), 3000);
    };
    audio.src = url;
  }).finally(() => {
    audio.removeAttribute('src');
    URL.revokeObjectURL(url);
  });
}

async function keep(blob: Blob, name: string, seconds: number): Promise<SoundMeta> {
  const meta: SoundMeta = { id: newId(), name: name.slice(0, 1000), type: blob.type, seconds: Math.round(seconds * 10) / 10 };
  await (await db()).put('sounds', { id: meta.id, meta, blob });
  return meta;
}

/** Takes in a file. Throws if the browser cannot play it, or there is no room for it. */
export async function takeSound(file: File): Promise<SoundMeta> {
  const type = typeOf(file);
  if (!isSoundType(type)) throw new Error('not a sound');
  const blob = file.slice(0, file.size, type);
  return keep(blob, file.name, await measure(blob));
}

// ---- Recording

/** When the recording in course began; null when there is none. */
export const recording = signal<number | null>(null);
export const canRecord = (): boolean => typeof MediaRecorder !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;
let recorder: MediaRecorder | null = null;
let chunks: Blob[] = [];
let asking = false;

/** Asks for the microphone and begins. Throws if it is not given. */
export async function record(): Promise<void> {
  if (recorder || asking) return;
  hushSound();
  asking = true;
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  } finally {
    asking = false;
  }
  try {
    const mimeType = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus'].find((x) => MediaRecorder.isTypeSupported(x));
    recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
    const into: Blob[] = [];
    chunks = into;
    // From the start: if the microphone goes away, what it heard until then is kept.
    recorder.ondataavailable = (e) => { into.push(e.data); };
    recorder.start();
  } catch (e) {
    recorder = null;
    stream.getTracks().forEach((x) => x.stop());
    throw e;
  }
  recording.value = Date.now();
}

/** Ends the recording: keeps it and says which it is, or throws it away. */
export async function stopRecording(wanted: boolean): Promise<SoundMeta | null> {
  const now = recorder;
  const from = recording.value;
  if (!now || from === null) return null;
  recorder = null;
  recording.value = null;
  if (now.state !== 'inactive') {
    await new Promise<void>((done) => {
      now.onstop = () => done();
      now.stop();
    });
  }
  const seconds = (Date.now() - from) / 1000;
  // Letting go of the microphone turns off the light that says it is on.
  now.stream.getTracks().forEach((x) => x.stop());
  if (!wanted) return null;
  const type = plainType(now.mimeType || chunks[0]?.type || '');
  const blob = new Blob(chunks, { type });
  if (!blob.size || !isSoundType(type)) throw new Error('nothing recorded');
  return keep(blob, '', seconds);
}
