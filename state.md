---
created: 2026-12-24
last_updated: 2026-12-25
---

# Tabula — state

Qué es verdad ahora.

## Project

Tablón de investigación en pantalla, como los del FBI: fotos, notas y recortes que se clavan, se mueven y se unen con hilo. Sirve para ideas y planes, investigaciones, mood boards y fotos de viajes. Lo decidido está en `PRD.md`.

## Status

**Retomar por:** decidir con el usuario si se sube el rediseño (subir a `main` publica) y qué mejora sigue.

**Fase:** publicado, en `memoriainfinita/tabula` y `https://memoriainfinita.github.io/tabula/`. Lo publicado es la versión anterior al rediseño: temas, colores del fondo, tiza, imanes y tablero de ejemplo están solo en local. La carpeta sigue en `0_draft`.

- `PRD.md`: objetivo, usos, aspecto, dispositivos, requisitos y tecnología decididos
- `design.md`: diseño de uso y técnico aprobado
- `maqueta/`: `temas.html` es el aspecto aprobado el 2026-12-25; `index.html`, el del 2026-12-24. Es la referencia visual, no el código de la app
- `prueba-rendimiento/`: prueba desechable con la que se eligió cómo dibujar piezas e hilos. Resultado en `PRD.md`
- `.archive/2025-tabula/`: el intento anterior (React y Konva), descartado. Fuera de git, solo en este disco. Varias funciones que daba por hechas no funcionaban
- Posible antecesor: «Pizarra FBI», en `3_archived\ia tests\Pizarra app`. Tiene color, rotación y estilos de línea
- Pruebas: `pnpm test` (modelo) y `pnpm e2e` (la app compilada, en Firefox, Chrome y Chrome con dedos simulados)
- `.github/workflows/ci.yml` prueba y publica en GitHub Pages al subir a `main`. Un cambio solo de documentación no lanza nada
- Las imágenes de `docs/`, `public/icons`, `public/social.png`, `src/assets` salen de `scripts/`
- Sin probar: Safari, un móvil o una tableta reales, y un lector de pantalla de verdad (sí axe y el teclado)

## Patterns

- [rendimiento] Las chinchetas son imágenes y el hilo no lleva punteado visto de lejos: con degradado y punteado, mover 300 fotos bajaba de 60 a 14 imágenes por segundo en Firefox. Confirmed 2026-12.
- [menús] Los paneles usan `popover` para quedar por encima de todo: dentro de la barra de la pieza, la barra superior los tapaba. Confirmed 2026-12.
- [pruebas] Sin trazas de Playwright en la primera pasada: con ellas la batería pasaba de minuto y medio a ocho. Confirmed 2026-12.

- [firefox] Con cientos de fotos, al soltar una pieza Firefox puede mandar un `pointermove` sin botones en vez del `pointerup`: `stage.ts` lo trata como soltar. Confirmed 2026-12.

## TODO

- [ ] Subir el rediseño, cuando el usuario lo diga
- [ ] Propuesto, sin decidir: agrandar el tablero tirando del marco
- [ ] Bien recibido para después: dibujo a mano y rotulador; papel rayado, ficha de persona, lista de tareas, sellos, nota de voz; más temas (pizarra blanca, estudio, viaje); más tipos de hilo
- [ ] Probar la app en un móvil y una tableta reales
