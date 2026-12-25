---
created: 2026-12-24
last_updated: 2026-12-25
---

# Tabula — state

Qué es verdad ahora.

## Project

Tablón de investigación en pantalla, como los del FBI: fotos, notas y recortes que se clavan, se mueven y se unen con hilo. Sirve para ideas y planes, investigaciones, mood boards y fotos de viajes. Lo decidido está en `PRD.md`.

## Status

**Retomar por:** decidir con el usuario si se publica lo que está en local (piezas nuevas, dibujo, voz, temas e hilos).

**Fase:** publicado, en `memoriainfinita/tabula` y `https://memoriainfinita.github.io/tabula/`. El rediseño (temas, colores del fondo, tiza, imanes, tablero de ejemplo) y tirar del marco se publicaron el 2026-12-25. Las piezas nuevas, el dibujo a mano, la voz, los tres temas nuevos y los tipos de hilo están terminados y con commit en local, sin subir. La carpeta sigue en `0_draft`.

- `PRD.md`: objetivo, usos, aspecto, dispositivos, requisitos y tecnología decididos
- `design.md`: diseño de uso y técnico aprobado
- `maqueta/`: `temas.html` es el aspecto aprobado el 2026-12-25; `index.html`, el del 2026-12-24. Es la referencia visual, no el código de la app
- `prueba-rendimiento/`: prueba desechable con la que se eligió cómo dibujar piezas e hilos. Resultado en `PRD.md`
- `.archive/2025-tabula/`: el intento anterior (React y Konva), descartado. Fuera de git, solo en este disco. Varias funciones que daba por hechas no funcionaban
- Posible antecesor: «Pizarra FBI», en `3_archived\ia tests\Pizarra app`. Tiene color, rotación y estilos de línea
- Pruebas: `pnpm test` (modelo) y `pnpm e2e` (la app compilada, en Firefox, Chrome y Chrome con dedos simulados)
- `.github/workflows/ci.yml` prueba y publica en GitHub Pages al subir a `main`. Un cambio solo de documentación no lanza nada
- Las imágenes de `docs/`, `public/icons`, `public/social.png`, `src/assets` salen de `scripts/`
- Las medidas de los papeles están en dos sitios que tienen que coincidir: `src/styles/app.css` (pantalla) y `src/stage/shapes.ts` con `paint.ts` (imagen exportada)
- Sin probar: grabar con un micrófono real (las pruebas usan uno simulado), Safari, un móvil o una tableta reales, y un lector de pantalla de verdad (sí axe y el teclado)

## Patterns

- [rendimiento] Las chinchetas son imágenes y el hilo no lleva punteado visto de lejos: con degradado y punteado, mover 300 fotos bajaba de 60 a 14 imágenes por segundo en Firefox. Confirmed 2026-12.
- [menús] Los paneles usan `popover` para quedar por encima de todo: dentro de la barra de la pieza, la barra superior los tapaba. Confirmed 2026-12.
- [pruebas] Sin trazas de Playwright en la primera pasada: con ellas la batería pasaba de minuto y medio a ocho. Confirmed 2026-12.

- [firefox] Con cientos de fotos, al soltar una pieza Firefox puede mandar un `pointermove` sin botones en vez del `pointerup`: `stage.ts` lo trata como soltar. Confirmed 2026-12.
- [papel] Las rayas de los papeles llevan el borde difuminado: con borde duro, giradas o vistas de lejos, Firefox las pintaba a trozos. Confirmed 2026-12.
- [pruebas] `focus()` de Playwright quita antes el foco de donde estaba y cierra la escritura de la pieza: para pasar de un campo a otro, hacer clic. Confirmed 2026-12.

## TODO

- [ ] Probar la app en un móvil y una tableta reales
