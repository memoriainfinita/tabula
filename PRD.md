# Tabula: PRD

Nombre: Tabula. Libre entre los repos de `memoriainfinita`; no comprobado frente a otras aplicaciones.
Estado: publicada en `https://memoriainfinita.github.io/tabula/`. App programada según `design.md`.

## Qué es

Un tablón de investigación en pantalla, como los del FBI: se clavan fotos, notas y recortes, se mueven con la mano y se unen con hilo.

## Para qué

- Organizar ideas y planes de forma visual
- Recuperar el uso original de una pizarra

## Para quién

- Para el autor y para cualquiera
- Sin objetivos económicos: gratuita y libre

## Principio

Se piensa mirando y moviendo cosas. Una función que no existiría en un tablón físico tiene que justificar su sitio.

## Usos

| Uso | Qué necesita |
|---|---|
| Ideas y planes | Notas rápidas, colores, agrupar por zonas |
| Investigación | Hilo entre chinchetas, con color y etiqueta; recortes, fechas, enlaces |
| Mood board | Muchas imágenes a la vez, tamaño y giro libres, superponer, recortar, muestras de color |
| Fotos de un viaje | Arrastrar una carpeta entera, pies de foto, ver a pantalla completa |

## Aspecto

Material, no de diagrama:

- Referencia visual aprobada: `maqueta/temas.html` (2026-12-25), sobre la primera, `maqueta/index.html`
- Chinchetas, que se pueden mover dentro de la pieza para que el hilo no tape el texto
- Cinta adhesiva, imán y pinza como alternativas a la chincheta
- Papel con sombra
- Hilo que cuelga y se mueve al arrastrar lo que une
- Letra manuscrita libre incluida en la app, igual en todos los equipos

### Temas

- Se eligen por tablero. Un tablero nuevo sale con el último aspecto usado
- Detective: corcho, hilo de lana, chinchetas
- Pizarra de tiza: hilos y zonas dibujados con tiza, imanes
- Noche: corcho a oscuras bajo una lámpara que se mueve
- Pizarra blanca: líneas de rotulador, imanes
- Estudio: pared clara, hilo fino, cinta
- Viaje: mapa antiguo, cordel, pinzas
- Cada tema es un punto de partida: el fondo, su color, el hilo y la sujeción se cambian por separado
- Al cambiar de tema cambian las sujeciones y los hilos que seguían el anterior; los elegidos aparte se quedan

### Piezas

- Foto, nota, recorte, muestra de color y zona
- Papel rayado, de cuadrícula, arrancado de libreta, liso y servilleta
- Lista de tareas que se tachan
- Ficha de persona con foto, nombre y líneas
- Sellos y pegatinas
- Nota de voz en cinta de casete, grabada o de un archivo
- Dibujo a mano sobre cualquier pieza o sobre el tablero, con bolígrafo, rotulador, subrayador y goma

### Hilos

- Lana, cordel, hilo fino, cable, tiza y rotulador
- Colgando o tenso, continuo o a trazos (sin confirmar), con flecha en un sentido o en los dos

### Ejemplo

- La primera vez hay un tablero que enseña lo que se puede hacer e invita a colgar el propio
- Quien lo quita no lo vuelve a ver, salvo que lo pida en «Acerca de»

### Disposición

- Arriba, lo del tablero: cambiar de tablero, buscar, tema, tamaño, exportar
- Abajo, una repisa con lo que se pone en él: foto, nota, papel, sello, voz, color, zona, dibujar, hilo; a la derecha, deshacer y zoom
- Junto a la pieza elegida, sus acciones: color, escribir, hilo, más y quitar. Se gira con el tirador

### Material de la pizarra

- Se elige por tablero
- La app trae varios: corcho, pizarra, pizarra blanca, madera, mapa, pared, papel y liso
- El color se elige entre varios por material, pizarra negra incluida, o uno cualquiera
- El usuario puede poner el suyo subiendo una imagen
- Al subirla elige si se repite como textura o si cubre el tablero
- El material propio queda disponible para sus otros tableros
- El material propio viaja dentro del archivo exportado

### Bordes

- El tablero tiene marco y tamaño
- Se agranda o se encoge tirando del marco, por cualquier lado o esquina, o escribiendo el tamaño; hasta 30000 × 30000 y nunca por debajo de lo que hay colgado. Lo colgado no se mueve. Crece solo al colgar una carpeta de fotos

## Común a todos los usos

- Varios tableros
- Deshacer
- Guardado automático
- Buscar
- Exportar a imagen
- Exportar a un archivo que se pueda volver a abrir

## Dispositivos

- Ordenador, tableta y móvil, con todas las funciones en los tres
- El móvil tiene una forma de manejo propia para la pantalla pequeña
- Un tablero pasa de un equipo a otro con el archivo exportado

## Requisitos

- Sin cuentas ni telemetría
- Los tableros se quedan en el equipo del usuario
- Uso con teclado y con lector de pantalla. Límite: dibujar a mano pide ratón, lápiz o dedo
- Varios idiomas desde el principio: español e inglés, con los textos separados para añadir otros
- Licencia GPL-3.0
- Las fotos no se guardan en `localStorage`: una imagen de 6 MB superaba su límite y dejaba en blanco la versión anterior

## Tecnología

Detalle en `design.md`.

- App web instalable
- Cada foto y cada nota es un elemento de la página, para que el teclado y el lector de pantalla actúen sobre las piezas reales
- Los hilos se dibujan en un lienzo por encima; su equivalente accesible va en la página
- Fotos y tableros en IndexedDB: original aparte, y miniatura para mover
- En iPhone y iPad, Safari borra los datos tras una semana sin uso si la app no está en la pantalla de inicio: avisar y recordar exportar
- Medido en `prueba-rendimiento/` con 300 fotos y 150 hilos, en Firefox 155 con ventana, dos veces: mover 56-61, zoom 49, arrastrar 58-59 imágenes por segundo

- Medido en la app terminada, el 2026-12-24, con 300 fotos de 1600 px y 150 hilos: mover 59-60, zoom 40-58 y arrastrar 58 en Firefox; mover 59-60, zoom 46-52 y arrastrar 59 en Chrome
- Con los temas, el 2026-12-25, mismas fotos e hilos: mover 58-60, zoom 32-60 y arrastrar 46-58 en Firefox; mover 54-57, zoom 46-53 y arrastrar 54-57 en Chrome. El primer zoom tras abrir es el lento, igual que en la versión anterior
- Con dibujos y sellos, el 2026-12-25, 300 fotos de 1600 px (100 con un dibujo encima), 30 sellos y 150 hilos, dos veces: mover 54-56, zoom 38-57 y arrastrar 59-60 en Firefox; mover 56, zoom 31-43 y arrastrar 58 en Chrome

## Fuera

- Mapas en vivo
- Vistas previas de enlaces
- Bloques de código
- Markdown
- Modo foco
- Plantillas de productividad

## Pendiente

- [PENDIENTE: medir en un móvil y una tableta reales]
