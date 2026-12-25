// What is kept in the browser. Boards are small and saved whole; pictures live apart, original and thumbnail.
import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { Board, ImageMeta } from '../model/types.ts';

export interface BoardRecord {
  id: string;
  board: Board;
  created: number;
  modified: number;
  /** When a copy was last saved to a file. */
  exported?: number;
  /** Deleted, but still there until the app opens again. */
  trashed?: number;
  /** A small picture of the board, and the change it shows. */
  thumb?: Blob;
  thumbOf?: number;
  /** The board that comes with the app, and the language it was written in. */
  example?: string;
}
export interface ImageRecord {
  id: string;
  meta: ImageMeta;
  blob: Blob;
  /** Missing when the original is already small. */
  thumb?: Blob;
}
export interface MaterialRecord { id: string; name: string; added: number }

interface Schema extends DBSchema {
  boards: { key: string; value: BoardRecord };
  images: { key: string; value: ImageRecord };
  materials: { key: string; value: MaterialRecord };
}

let opening: Promise<IDBPDatabase<Schema>> | undefined;

export const db = (): Promise<IDBPDatabase<Schema>> =>
  (opening ??= openDB<Schema>('tabula', 1, {
    upgrade(d) {
      d.createObjectStore('boards', { keyPath: 'id' });
      d.createObjectStore('images', { keyPath: 'id' });
      d.createObjectStore('materials', { keyPath: 'id' });
    },
    terminated() {
      opening = undefined;
    },
  }));

export const isFull = (e: unknown): boolean => e instanceof DOMException && e.name === 'QuotaExceededError';
