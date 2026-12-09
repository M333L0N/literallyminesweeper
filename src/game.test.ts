import { describe, expect, it } from 'vitest';
import { DIFFICULTIES, Game } from './game';

const states = (g: Game) => g.cells.map((c) => c.state);

describe('primer clic', () => {
  it('nunca es una mina, en ninguna dificultad', () => {
    for (const d of Object.values(DIFFICULTIES)) {
      for (let t = 0; t < 300; t++) {
        const g = new Game(d.cols, d.rows, d.mines);
        const i = Math.floor(Math.random() * g.total);
        g.reveal(i);
        expect(g.status).not.toBe('lost');
        expect(g.cells.filter((c) => c.mine)).toHaveLength(d.mines);
        expect(g.cells[i].mine).toBe(false);
      }
    }
  });

  it('es seguro incluso con el tablero casi lleno de minas', () => {
    for (let t = 0; t < 200; t++) {
      const g = new Game(9, 9, 80);
      g.reveal(t % 81);
      expect(g.status).toBe('won');
    }
  });
});

describe('expansión de zonas vacías', () => {
  // Tablero 5×5 con una columna de minas en x = 2:
  //   . 2 * . .
  //   . 3 * . .
  //   . 3 * . .
  //   . 3 * . .
  //   . 2 * . .
  const wall = [2, 7, 12, 17, 22];

  it('abre toda el área vacía conectada y los números del borde', () => {
    const g = Game.withMines(5, 5, wall);
    g.reveal(0);
    for (let row = 0; row < 5; row++) {
      expect(g.cells[g.index(0, row)].state).toBe('revealed');
      expect(g.cells[g.index(1, row)].state).toBe('revealed');
      expect(g.cells[g.index(3, row)].state).toBe('hidden');
      expect(g.cells[g.index(4, row)].state).toBe('hidden');
    }
    expect(g.cells[g.index(1, 0)].adjacent).toBe(2);
    expect(g.cells[g.index(1, 2)].adjacent).toBe(3);
    expect(g.status).toBe('playing');
  });

  it('respeta las banderas: no las descubre ni expande a través de ellas', () => {
    const g = Game.withMines(5, 5, wall);
    g.toggleFlag(g.index(0, 2));
    g.reveal(0);
    expect(g.cells[g.index(0, 2)].state).toBe('flagged');
    expect(g.cells[g.index(0, 1)].state).toBe('revealed');
    expect(g.cells[g.index(1, 2)].state).toBe('revealed'); // número del borde
    // La parte inferior solo era alcanzable a través de la bandera
    expect(g.cells[g.index(0, 3)].state).toBe('hidden');
    expect(g.cells[g.index(0, 4)].state).toBe('hidden');
    expect(g.minesLeft).toBe(4);
  });

  it('un número no se expande', () => {
    const g = Game.withMines(5, 5, wall);
    g.reveal(g.index(1, 2));
    expect(states(g).filter((s) => s === 'revealed')).toHaveLength(1);
  });
});

describe('apertura alrededor de un número', () => {
  // Tablero 4×4 con una mina en (0,0); la casilla (1,1) muestra un 1.
  const setup = () => {
    const g = Game.withMines(4, 4, [0]);
    g.reveal(g.index(1, 1));
    expect(g.cells[g.index(1, 1)].adjacent).toBe(1);
    expect(states(g).filter((s) => s === 'revealed')).toHaveLength(1);
    return g;
  };

  it('con la bandera correcta abre las vecinas (y la expansión gana la partida)', () => {
    const g = setup();
    g.toggleFlag(0);
    expect(g.reveal(g.index(1, 1))).toBe(true);
    expect(g.status).toBe('won');
    expect(g.cells[0].state).toBe('flagged');
  });

  it('con una bandera incorrecta abre la mina y se pierde', () => {
    const g = setup();
    g.toggleFlag(1); // bandera mal puesta en (1,0)
    g.reveal(g.index(1, 1));
    expect(g.status).toBe('lost');
    expect(g.explodedIndex).toBe(0);
    expect(g.cells[1].state).toBe('flagged'); // la UI la muestra como bandera incorrecta
    expect(g.cells[1].mine).toBe(false);
  });

  it('sin banderas suficientes no hace nada', () => {
    const g = setup();
    const before = states(g);
    expect(g.reveal(g.index(1, 1))).toBe(false);
    expect(states(g)).toEqual(before);
  });

  it('con demasiadas banderas no hace nada', () => {
    const g = setup();
    g.toggleFlag(0);
    g.toggleFlag(2);
    const before = states(g);
    expect(g.reveal(g.index(1, 1))).toBe(false);
    expect(states(g)).toEqual(before);
    expect(g.status).toBe('playing');
  });
});

describe('fin de partida', () => {
  it('gana al descubrir todas las casillas seguras sin poner banderas', () => {
    // 3×3 con mina en la esquina: abrir la esquina opuesta descubre todo.
    const g = Game.withMines(3, 3, [0]);
    expect(g.flagsPlaced).toBe(0);
    g.reveal(8);
    expect(g.status).toBe('won');
    expect(g.minesLeft).toBe(0);
  });

  it('gana casilla a casilla sin banderas', () => {
    const g = Game.withMines(3, 1, [1]);
    g.reveal(0);
    expect(g.status).toBe('playing');
    g.reveal(2);
    expect(g.status).toBe('won');
  });

  it('al perder marca la mina detonada y bloquea el tablero', () => {
    const g = Game.withMines(3, 1, [1]);
    g.reveal(0);
    g.reveal(1);
    expect(g.status).toBe('lost');
    expect(g.explodedIndex).toBe(1);
    expect(g.reveal(2)).toBe(false);
    expect(g.toggleFlag(2)).toBe(false);
  });
});

describe('banderas, contador y cronómetro', () => {
  it('el contador es minas menos banderas y puede ser negativo', () => {
    const g = Game.withMines(4, 1, [0]);
    expect(g.minesLeft).toBe(1);
    g.toggleFlag(1);
    g.toggleFlag(2);
    expect(g.minesLeft).toBe(-1);
    g.toggleFlag(2);
    expect(g.minesLeft).toBe(0);
  });

  it('no se puede poner bandera en una casilla descubierta', () => {
    const g = Game.withMines(4, 1, [0]);
    g.reveal(3);
    expect(g.toggleFlag(3)).toBe(false);
  });

  it('empieza con la primera casilla descubierta y se detiene al terminar', () => {
    let t = 1000;
    const g = Game.withMines(3, 1, [1], () => t);
    g.toggleFlag(1);
    t += 5000;
    expect(g.elapsedSeconds()).toBe(0); // una bandera no arranca el reloj
    g.reveal(0);
    expect(g.elapsedSeconds()).toBe(1);
    t += 2500;
    expect(g.elapsedSeconds()).toBe(3);
    g.reveal(2);
    expect(g.status).toBe('won');
    t += 10000;
    expect(g.elapsedSeconds()).toBe(3);
  });
});
