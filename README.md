# Buscaminas

Buscaminas clásico para el navegador, hecho con Vite, TypeScript y CSS, sin otras librerías. Imita el estilo del Buscaminas de Windows: panel gris, casillas en relieve, números de colores, contadores rojos y la carita para reiniciar.

## Requisitos

- [Node.js](https://nodejs.org/) **18, 20 o 22 o superior** (se recomienda la versión LTS más reciente). Incluye `npm`.
- Un navegador moderno (Chrome, Edge, Firefox o Safari).

Para ver qué versión tienes instalada:

```bash
node -v
```

## Cómo correrlo

```bash
npm install
npm run dev
```

`npm install` descarga las dependencias y solo hace falta la primera vez. `npm run dev` abre el juego en el navegador con el tablero de principiante, listo para jugar.

## Otros comandos

| Comando           | Qué hace                                                  |
| ----------------- | --------------------------------------------------------- |
| `npm test`        | Corre las pruebas de la lógica del juego                  |
| `npm run build`   | Revisa los tipos y genera la versión final en `dist/`     |
| `npm run preview` | Sirve la versión de `dist/` para probarla en el navegador |

## Cómo se juega

| Acción                                 | Computador          | Celular                  |
| -------------------------------------- | ------------------- | ------------------------ |
| Descubrir una casilla                  | Clic izquierdo      | Toque                    |
| Poner o quitar una bandera             | Clic derecho        | Mantener presionado      |
| Abrir las vecinas de un número         | Clic sobre el número | Toque sobre el número    |
| Partida nueva                          | Carita o tecla F2   | Carita                   |

- El primer clic nunca es una mina.
- Al descubrir una casilla sin minas alrededor, se abre sola toda la zona vacía conectada.
- Si un número ya tiene a su alrededor tantas banderas como indica, al hacer clic sobre él se abren las demás vecinas. Si alguna bandera estaba mal puesta, pierdes.
- Ganas al descubrir todas las casillas sin mina, aunque no hayas puesto banderas.
- El contador de la izquierda muestra las minas menos las banderas puestas. El de la derecha es el cronómetro.

Dificultades:

| Dificultad   | Tablero | Minas |
| ------------ | ------- | ----- |
| Principiante | 9 × 9   | 10    |
| Intermedio   | 16 × 16 | 40    |
| Experto      | 30 × 16 | 99    |

En el celular, el tablero de experto se desplaza hacia los lados para que las casillas no queden demasiado pequeñas.

## Estructura

```
src/
  game.ts       Reglas del juego, sin depender de la página
  main.ts       Tablero, contadores, mouse y toque
  style.css     Aspecto clásico
  game.test.ts  Pruebas de las reglas
```
