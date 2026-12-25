# Tabula: diseño

Aprobado el 2026-12-24. El qué y el porqué están en `PRD.md`; la referencia visual, en `maqueta/temas.html`.

## Uso

- **Zonas:** cartulina de color con título, siempre debajo de las piezas. Al moverla se mueve lo que tiene encima
- **Fotos de un viaje:** al soltar o elegir una carpeta, las fotos se ordenan por fecha en filas algo irregulares; el tablero crece si hace falta. A pantalla completa se pasan en ese orden, con su pie
- **Editar:** doble clic, doble toque o Intro escriben en la propia pieza. El tamaño se cambia desde las esquinas. Recortar no toca el original
- **Tableros:** pared con todos en miniatura; crear, duplicar, renombrar y borrar, con el borrado reversible
- **Hilos:** se eligen tocándolos. Color, etiqueta y quitar
- **Fechas y enlaces:** una pieza puede llevar ambos. Sin vista previa del enlace: obligaría a consultar otra web
- **Móvil:** un dedo sobre una pieza la mueve y sobre el fondo desplaza el tablero; dos dedos hacen zoom. Las acciones de la pieza elegida salen encima de la repisa
- **Temas:** detalle en `PRD.md`. En Tiza, los hilos van rectos y por debajo de los papeles; en Noche la luz va por encima de todo y la lámpara se mueve con la mano o con las flechas
- **Ejemplo:** solo aparece si no hay tableros. Cambia de idioma con la app mientras no se toque
- **Lector de pantalla:** lista de piezas con sus conexiones. Todo se puede hacer con teclado

## Técnica

- TypeScript, Vite, Preact y pnpm. Preact lleva menús y contenido de las piezas; cámara, arrastre e hilos son código propio
- **Archivo `.tabula`:** ZIP con las fotos y `tabula.json`, que se valida al abrirlo. Versión 2 desde los temas; se abren también los de la 1
- **Color del fondo:** se tiñe la textura en el navegador, sin una imagen por color
- **Ubicación de las fotos:** se quita al exportar, salvo que el usuario marque lo contrario
- **Guardado:** IndexedDB, automático tras cada cambio, con aviso si falta espacio
- **Deshacer y rehacer:** por tablero, mientras la app esté abierta
- **Letra:** Kalam (OFL), incluida en la app

## GitHub Pages

- `LICENSE` GPL-3.0, README en inglés, iconos, uso sin conexión, y publicación automática si pasan las pruebas en Firefox y Chrome
- Las apps de `memoriainfinita.github.io` comparten origen: borrar los datos del sitio borra los tableros. La app lo avisa y recuerda exportar
- Crear el repo público y subirlo es un paso aparte, con el sí del usuario
