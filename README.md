# Tabula

[![Live app](https://img.shields.io/badge/app-GitHub%20Pages-blue)](https://memoriainfinita.github.io/tabula/)
[![License: GPL v3](https://img.shields.io/badge/license-GPLv3-blue.svg)](LICENSE)

An evidence board on your screen, like the ones in detective stories: pin photos, notes and clippings, move them by hand and join them with thread. For plans and ideas, investigations, mood boards or the photos of a trip.

Free, without accounts or tracking. Nothing leaves your device.

**[Open Tabula](https://memoriainfinita.github.io/tabula/)**

![A cork board with photos, notes and a newspaper clipping joined by red thread](docs/board.png)

## What goes on the board

- **Photos**, one by one or a whole folder, which is laid out in rows by date. Crop them without touching the original, and see them full size, one after another
- **Notes, clippings and colour samples**, written on the piece itself
- **Paper**: lined, squared, torn from a notebook, plain, or a napkin; **lists** to tick off, and **cards of people** with their photo
- **Drawings** by hand, with pen, marker or highlighter, on any piece or on the board. What you circle on a photo goes with the photo
- **Stamps and stickers**, which stay on the paper you put them on
- **Voices** on a cassette, recorded there or from a file
- **Zones**, sheets of card with a title that carry whatever lies on them
- **Thread** between any two pieces, with its colour, label and arrow. It hangs, and swings when you move what it joins; pull it tight, or make it dashed for what is not confirmed yet
- A date and a link on any piece; pin, magnet, tape, peg or nothing to hold it

Six themes set the look of a board:

- **Detective**: cork, wool and pins
- **Chalkboard**: threads and zones are drawn in chalk, and magnets hold the papers
- **Night**: under a lamp you can move
- **Whiteboard**: lines in marker, and magnets
- **Studio**: a pale wall, fine thread and tape
- **Travel**: an old map, twine and pegs

From there, choose the ground (cork, slate, whiteboard, wood, map, wall, paper, plain or a picture of yours) and its colour, a black slate included; and wool, twine, fine thread, cable, chalk or marker.

Boards have a frame. Pull it from any side or corner to resize the board, or write its size, up to 30,000 by 30,000; they grow by themselves when a folder of photos needs it.

The first time, a sample board shows how it all works. It can be hung again from *About*.

## Moving around

| | Mouse | Touch | Keyboard |
|---|---|---|---|
| Move a piece | Drag | One finger | Arrows |
| Write on it | Double click | Double tap | Enter |
| Move the board | Drag the background | One finger on the background | It follows the piece |
| Resize the board | Drag the frame | Drag the frame | *Size* |
| Zoom | Wheel | Two fingers | Buttons on the shelf |
| Draw | *Draw*, then drag | One finger; two move the board | Not possible |
| Choose several | Shift and drag, or Shift and click | Rest a finger on one, then touch the others or go round them; two fingers move the board | Ctrl+A, or *Choose several* and Enter on each |

Drawing is the one thing the keyboard cannot do. The full list of keys is in the app, under *About*. *Find* shows the board as a list, with what each piece is joined to; it is also the way to follow the threads with a screen reader.

## Where boards are kept

Only in your browser. If you clear the data of the site, they are gone, so export the ones you care about. If the disk is full, a board with unsaved changes stays open until they are saved or you choose to leave without them.

There are two ways to export:

- **Tabula file** (`.tabula`), to keep a board or open it on another device. It is a ZIP with the photos, the voices and a `tabula.json`. The location and camera data of the photos are left out unless you ask for them. Recordings and GIF, SVG and BMP pictures go in as they are, with whatever data they carry, and the app says so when the board has any. If a photo or recording is no longer in the browser, the rest of the board is exported and the app says how many are missing
- **Picture**, a PNG of the whole board

On iPhone and iPad, Safari deletes this data after a week without opening the page, unless Tabula is on the Home Screen.

After the first visit it works without a connection, and it can be installed as an app.

## Development

Needs Node 24 and pnpm.

```sh
pnpm install
pnpm dev          # development server
pnpm test         # model tests
pnpm build        # type check and production build, in dist/
pnpm e2e          # tests in Firefox and Chrome, against the build
```

The end-to-end tests use the Chrome installed on the system, and Firefox from `pnpm exec playwright install firefox`.

TypeScript, Preact and Vite. Every piece is an element of the page, so the keyboard and screen readers act on the real thing; threads are drawn on a canvas, above them if they hang and below if they are drawn.

- `src/model`: the board and its changes, geometry, and the file format
- `src/store`: saving, undo, pictures and sound
- `src/stage`: camera, hands and threads, and the exported picture
- `src/ui`: everything around the board
- `src/i18n`: texts, in Spanish and English. To add a language, copy `en.ts`, translate it and list it in `index.ts`

## Licence

[GPL-3.0](LICENSE). The handwriting is [Kalam](https://github.com/itfoundry/kalam), by Indian Type Foundry, under the SIL Open Font License.

## Credits

Developed by [@memoriainfinita](https://github.com/memoriainfinita) with the assistance of Claude (Anthropic).
