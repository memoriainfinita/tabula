---
created: 2026-12-24
last_updated: 2026-12-24
---

# Tabula — state

Qué es verdad ahora.

## Project

Tablón de investigación en pantalla, como los del FBI: fotos, notas y recortes que se clavan, se mueven y se unen con hilo. Sirve para ideas y planes, investigaciones, mood boards y fotos de viajes. Lo decidido está en `PRD.md`.

## Status

**Retomar por:** diseñar lo que la maqueta no enseña, empezando por agrupar por zonas.

**Fase:** draft. Sin código de la app. Repo local, sin remoto.

- `PRD.md`: objetivo, usos, aspecto, dispositivos, requisitos y tecnología decididos
- `maqueta/`: aspecto y disposición aprobados el 2026-12-24. Es la referencia visual, no el código de la app
- `prueba-rendimiento/`: prueba desechable con la que se eligió cómo dibujar piezas e hilos. Resultado en `PRD.md`
- `.archive/2025-tabula/`: el intento anterior (React y Konva), descartado. Fuera de git, solo en este disco. Varias funciones que daba por hechas no funcionaban
- Posible antecesor: «Pizarra FBI», en `3_archived\ia tests\Pizarra app`. Tiene color, rotación y estilos de línea
- Probado solo en Firefox y Chrome de este ordenador; el móvil, simulado

## TODO

- [ ] Diseñar: agrupar por zonas
- [ ] Diseñar: fotos de un viaje, colocación al soltar una carpeta y pantalla completa
- [ ] Diseñar: editar textos, cambiar tamaño y recortar
- [ ] Diseñar: lista de tableros
- [ ] Diseñar: color y etiqueta de los hilos; fechas y enlaces
- [ ] Diseñar: manejo con el dedo en el móvil
- [ ] Diseño técnico, a aprobar antes de programar: herramientas, formato del archivo exportado, guardado, deshacer y accesibilidad
- [ ] Elegir una letra manuscrita libre
- [ ] Añadir el archivo `LICENSE` (GPL-3.0)
- [ ] Medir `prueba-rendimiento/` en un móvil y una tableta reales

## Aparcado

- Renombrar la carpeta `board` a `tabula-v0`
