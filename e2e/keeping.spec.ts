// What must never be lost: boards open twice, disks that fill up, hurried hands, and files that have to open again.
import { expect, test, type Page } from '@playwright/test';
import { newBoard, note, picture, saved, stray, tool, turned, type Picture } from './helpers.ts';

let errors: string[];
test.beforeEach(({ page }) => {
  errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
});
test.afterEach(() => expect(errors).toEqual([]));

const title = (page: Page) => page.getByLabel('Nombre del tablero');
const toast = (page: Page) => page.locator('.toast');
const card = (page: Page, name: string) => page.locator('.card:not(.new)', { has: page.locator(`a.hung[aria-label="${name}"]`) });
const cards = (page: Page) => page.locator('.card:not(.new) a.hung').evaluateAll((all) => all.map((a) => a.getAttribute('aria-label')).sort());
const toWall = async (page: Page) => {
  await page.locator('a.back').click();
  await expect(page.locator('.cards')).toBeVisible();
};
const option = async (page: Page, board: string, name: string) => {
  await page.getByRole('button', { name: `Opciones de ${board}`, exact: true }).click();
  await page.locator('.panel').getByRole('button', { name, exact: true }).click();
};
/** A board with that name and a note, saved. */
const named = async (page: Page, name: string, text: string) => {
  await newBoard(page);
  await title(page).fill(name);
  await note(page, text, 400, 300);
  await saved(page);
};

/** The pictures cannot be read nor written until it is let go: what a slow disk does, for as long as the test needs. */
const hold = (page: Page) => page.evaluate(async () => {
  const d = await new Promise<IDBDatabase>((ok) => {
    const r = indexedDB.open('tabula');
    r.onsuccess = () => ok(r.result);
  });
  const store = d.transaction('images', 'readwrite').objectStore('images');
  const w = window as unknown as { letGo?: boolean };
  w.letGo = false;
  await new Promise<void>((ok) => {
    const again = () => {
      ok();
      if (w.letGo) d.close();
      else store.get('nothing').onsuccess = again;
    };
    store.get('nothing').onsuccess = again;
  });
});
const letGo = (page: Page) => page.evaluate(() => { (window as unknown as { letGo: boolean }).letGo = true; });

/** From now on, or no longer, boards do not fit on the disk. */
const full = (page: Page, on: boolean) => page.evaluate((on) => {
  const w = window as unknown as { put?: IDBObjectStore['put'] };
  w.put ??= IDBObjectStore.prototype.put;
  const { put } = w;
  IDBObjectStore.prototype.put = on
    ? function (this: IDBObjectStore, ...a: [unknown]) {
        if (this.name === 'boards') throw new DOMException('full', 'QuotaExceededError');
        return put.apply(this, a);
      }
    : put;
}, on);

test('a new name goes on the board as it is now, not as the wall saw it', async ({ page, context }) => {
  await named(page, 'Caso', 'uno');
  const wall = await context.newPage();
  await wall.goto('/');
  await expect(card(wall, 'Caso')).toContainText('1 pieza');
  // Not to be told: the wall has to look by itself when it writes.
  await wall.evaluate(() => { BroadcastChannel.prototype.dispatchEvent = () => true; });
  await note(page, 'dos', 700, 300);
  await saved(page);
  await option(wall, 'Caso', 'Cambiar nombre');
  await wall.locator('.plate input').fill('Caso cerrado');
  await wall.keyboard.press('Enter');
  await expect(card(wall, 'Caso cerrado')).toContainText('2 piezas');
  await expect(title(page)).toHaveValue('Caso cerrado');
  await expect(page.locator('.piece')).toHaveCount(2);
  await option(wall, 'Caso cerrado', 'Duplicar');
  await expect(card(wall, 'Caso cerrado (copia)')).toContainText('2 piezas');
});

test('the wall follows what other tabs do', async ({ page, context }) => {
  await named(page, 'Caso', 'uno');
  const wall = await context.newPage();
  await wall.goto('/');
  await expect(card(wall, 'Caso')).toContainText('1 pieza');
  await note(page, 'dos', 700, 300);
  await expect(card(wall, 'Caso')).toContainText('2 piezas');
});

test('another board opened before the first is ready: each keeps its own', async ({ page }) => {
  await newBoard(page);
  await title(page).fill('Con foto');
  await page.locator('[data-pick=photos]').setInputFiles(await picture(page, 'a.jpg'));
  await expect(page.locator('.piece.photo')).toHaveCount(1);
  await saved(page);
  await toWall(page);
  await named(page, 'Notas', 'importante');
  await page.goto('/');
  await expect(card(page, 'Notas')).toBeVisible();
  await hold(page);
  await page.locator('a.hung[aria-label="Con foto"]').click();
  await page.waitForTimeout(200);
  await page.evaluate(() => { location.hash = document.querySelector<HTMLAnchorElement>('a.hung[aria-label="Notas"]')!.hash; });
  await page.waitForTimeout(200);
  await letGo(page);
  await expect(title(page)).toHaveValue('Notas');
  await expect(page.locator('.piece.note')).toHaveText('importante');
  await saved(page);
  await toWall(page);
  await expect(card(page, 'Notas')).toContainText('1 pieza');
  expect(await cards(page)).toEqual(['Con foto', 'Empieza por aquí', 'Notas']);
});

test('going back while a board opens, it opens the next time', async ({ page }) => {
  await newBoard(page);
  await title(page).fill('Con foto');
  await page.locator('[data-pick=photos]').setInputFiles(await picture(page, 'a.jpg'));
  await expect(page.locator('.piece.photo')).toHaveCount(1);
  await saved(page);
  await page.goto('/');
  await expect(card(page, 'Con foto')).toBeVisible();
  await hold(page);
  await page.locator('a.hung[aria-label="Con foto"]').click();
  await page.waitForTimeout(200);
  await page.goBack();
  await page.waitForTimeout(200);
  await letGo(page);
  await page.waitForTimeout(500);
  await expect(page.locator('.cards')).toBeVisible();
  await page.locator('a.hung[aria-label="Con foto"]').click();
  await expect(page.locator('.piece.photo')).toHaveCount(1);
});

test('with no room left, the board does not close on its own changes', async ({ page }) => {
  await named(page, 'Caso', 'uno');
  await full(page, true);
  await note(page, 'dos', 700, 300);
  await expect(toast(page)).toContainText('No queda espacio');
  await page.locator('a.back').click();
  await expect(toast(page)).toContainText('Si sales ahora, se pierden');
  await expect(page.locator('.piece')).toHaveCount(2);
  await full(page, false);
  await toast(page).getByRole('button', { name: 'Reintentar' }).click();
  await expect(toast(page)).toHaveCount(0);
  expect((await saved(page)).pieces).toHaveLength(2);
  await toWall(page);
  await expect(card(page, 'Caso')).toContainText('2 piezas');
});

test('with no room left, leaving all the same is up to whoever is there', async ({ page }) => {
  await named(page, 'Caso', 'uno');
  await full(page, true);
  await note(page, 'dos', 700, 300);
  await page.setViewportSize({ width: 360, height: 740 });
  await page.locator('a.back').click();
  const leave = toast(page).getByRole('button', { name: 'Salir sin guardar' });
  // In one line, on a phone too
  expect((await leave.boundingBox())!.height).toBeLessThan(45);
  await leave.click();
  await expect(card(page, 'Caso')).toContainText('1 pieza');
});

test('with no room left, a new board says why it does not come', async ({ page }) => {
  await named(page, 'Caso', 'uno');
  await toWall(page);
  await full(page, true);
  await page.getByRole('button', { name: 'Tablero nuevo' }).click();
  await expect(toast(page)).toContainText('No queda espacio para otro tablero');
  await toast(page).getByRole('button', { name: 'Cerrar' }).click();
  await option(page, 'Caso', 'Duplicar');
  await expect(toast(page)).toContainText('No queda espacio para otro tablero');
});

test('a board deleted in another tab: this one says so, and working on it brings it back', async ({ page, context }) => {
  await named(page, 'Caso', 'uno');
  const wall = await context.newPage();
  await wall.goto('/');
  await option(wall, 'Caso', 'Borrar');
  await expect(card(wall, 'Caso')).toHaveCount(0);
  await expect(toast(page)).toContainText('se ha borrado en otra pestaña');
  await note(page, 'dos', 700, 300);
  await expect(card(wall, 'Caso')).toContainText('2 piezas');
  await wall.close();
  const url = page.url();
  await page.goto('about:blank');
  await page.goto(url);
  await expect(page.locator('.piece')).toHaveCount(2);
});

test('photos still coming in when their board closes are hung on it', async ({ page }) => {
  await named(page, 'Viaje', 'uno');
  const all: Picture[] = [];
  for (let i = 0; i < 5; i++) all.push(await picture(page, `f${i}.jpg`));
  await hold(page);
  await page.locator('[data-pick=photos]').setInputFiles(all);
  await expect(toast(page)).toContainText('Fotos: 0 de 5');
  await toWall(page);
  await letGo(page);
  await expect(toast(page)).toContainText('Añadido a «Viaje»');
  await expect(card(page, 'Viaje')).toContainText('6 piezas');
  await page.locator('a.hung[aria-label="Viaje"]').click();
  await expect(page.locator('.piece.photo img')).toHaveCount(5);
});

test('two boards deleted, two boards back', async ({ page }) => {
  await named(page, 'Uno', 'a');
  await toWall(page);
  await named(page, 'Dos', 'b');
  await toWall(page);
  await option(page, 'Uno', 'Borrar');
  await expect(toast(page)).toContainText('Tablero borrado: Uno');
  await option(page, 'Dos', 'Borrar');
  await expect(toast(page)).toContainText('2 tableros borrados');
  await expect(page.locator('.card:not(.new)')).toHaveCount(1);
  await toast(page).getByRole('button', { name: 'Deshacer' }).click();
  await expect(card(page, 'Uno')).toBeVisible();
  await expect(card(page, 'Dos')).toBeVisible();
});

/** Hangs a picture, takes the board out to a file and opens it as another one. Says how large the picture is there. */
const there = async (page: Page, file: Picture, path: string) => {
  await newBoard(page);
  await title(page).fill('Copia');
  await page.locator('[data-pick=photos]').setInputFiles(file);
  const img = page.locator('.piece img');
  await expect(img).toHaveCount(1);
  // The one that is kept: on the board it may be its thumbnail that shows.
  const size = async () => {
    const [piece] = (await saved(page)).pieces;
    return page.evaluate(async (id) => {
      const d = await new Promise<IDBDatabase>((ok) => {
        const r = indexedDB.open('tabula');
        r.onsuccess = () => ok(r.result);
      });
      const { blob } = await new Promise<{ blob: Blob }>((ok) => {
        const r = d.transaction('images').objectStore('images').get(id);
        r.onsuccess = () => ok(r.result);
      });
      d.close();
      const i = new Image();
      i.src = URL.createObjectURL(blob);
      await i.decode();
      return [i.naturalWidth, i.naturalHeight];
    }, piece.image as string);
  };
  const before = await size();
  await page.getByRole('button', { name: 'Exportar' }).click();
  const [out] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /Archivo de Tabula/ }).click()]);
  await out.saveAs(path);
  const url = page.url();
  await toWall(page);
  await page.locator('[data-pick=board]').setInputFiles(path);
  await expect(page.locator('.board')).toBeVisible();
  expect(page.url()).not.toBe(url);
  await expect(img).toHaveCount(1);
  expect(await size()).toEqual(before);
  return before;
};

test('a photo with loose bytes in its head opens again from the copy', async ({ page }, info) => {
  expect(await there(page, stray(await picture(page, 'suelta.jpg')), info.outputPath('a.tabula'))).toEqual([640, 480]);
});
test('a very narrow picture opens again from the copy', async ({ page }, info) => {
  expect(await there(page, await picture(page, 'raya.png', 1, 1500), info.outputPath('a.tabula'))).toEqual([1, 1500]);
});
// Not a WebP: no browser turns those.
test('a PNG turned by its metadata goes on turned in the copy', async ({ page }, info) => {
  expect(await there(page, await turned(page), info.outputPath('a.tabula'))).toEqual([200, 300]);
});

test('a picture that is no longer there does not keep the rest from being copied', async ({ page }, info) => {
  await newBoard(page);
  await title(page).fill('Copia');
  await page.locator('[data-pick=photos]').setInputFiles([await picture(page, 'a.jpg'), await picture(page, 'b.jpg')]);
  await expect(page.locator('.piece.photo')).toHaveCount(2);
  await saved(page);
  await page.evaluate(() => new Promise<void>((ok) => {
    const r = indexedDB.open('tabula');
    r.onsuccess = () => {
      const d = r.result;
      const tx = d.transaction('images', 'readwrite');
      const all = tx.objectStore('images').getAll();
      all.onsuccess = () => tx.objectStore('images').delete((all.result as { id: string; meta: { name: string } }[]).find((x) => x.meta.name === 'a.jpg')!.id);
      tx.oncomplete = () => { d.close(); ok(); };
    };
  }));
  await page.getByRole('button', { name: 'Exportar' }).click();
  const [out] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /Archivo de Tabula/ }).click()]);
  await expect(toast(page)).toContainText('sin 1 foto o audio');
  const path = info.outputPath('a.tabula');
  await out.saveAs(path);
  await toWall(page);
  await page.locator('[data-pick=board]').setInputFiles(path);
  await expect(page.locator('.piece.photo')).toHaveCount(2);
  await expect(page.locator('.piece.photo img')).toHaveCount(1);
  await expect(toast(page)).toContainText('no se puede mostrar');
});

test('a date that does not exist is no date', async ({ page }) => {
  await newBoard(page);
  await page.locator('[data-pick=photos]').setInputFiles(await picture(page, 'a.jpg', 640, 480, '#357', '2024-00-00'));
  await expect(page.locator('.piece.photo')).toHaveCount(1);
  await tool(page, 'Ver').click();
  await expect(page.getByRole('dialog').getByText('1 de 1')).toBeVisible();
  await expect(page.getByRole('dialog').locator('time')).toHaveCount(0);
});

test('what goes in the copy with its own data is said', async ({ page }) => {
  await newBoard(page);
  await page.locator('[data-pick=photos]').setInputFiles(await picture(page, 'a.jpg'));
  await expect(page.locator('.piece.photo')).toHaveCount(1);
  const warning = page.getByText(/se exportan tal cual/);
  await page.getByRole('button', { name: 'Exportar' }).click();
  await expect(page.getByRole('button', { name: /Archivo de Tabula/ })).toBeVisible();
  await expect(warning).toHaveCount(0);
  await page.keyboard.press('Escape');
  await page.locator('[data-pick=photos]').setInputFiles({ name: 'd.svg', mimeType: 'image/svg+xml', buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="80" height="60"><rect width="80" height="60" fill="#357"/></svg>') });
  await expect(page.locator('.piece.photo')).toHaveCount(2);
  await page.getByRole('button', { name: 'Exportar' }).click();
  await expect(warning).toBeVisible();
});
