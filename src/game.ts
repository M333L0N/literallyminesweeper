export type CellState = 'hidden' | 'revealed' | 'flagged';
export type GameStatus = 'ready' | 'playing' | 'won' | 'lost';

export interface Cell {
  mine: boolean;
  adjacent: number;
  state: CellState;
}

export type DifficultyId = 'beginner' | 'intermediate' | 'expert';

export interface Difficulty {
  label: string;
  cols: number;
  rows: number;
  mines: number;
}

export const DIFFICULTIES: Record<DifficultyId, Difficulty> = {
  beginner: { label: 'Principiante', cols: 9, rows: 9, mines: 10 },
  intermediate: { label: 'Intermedio', cols: 16, rows: 16, mines: 40 },
  expert: { label: 'Experto', cols: 30, rows: 16, mines: 99 },
};

/** Lógica del Buscaminas, independiente del DOM. Las casillas se indexan fila a fila. */
export class Game {
  readonly cells: Cell[];
  status: GameStatus = 'ready';
  flagsPlaced = 0;
  explodedIndex: number | null = null;
  startTime: number | null = null;
  endTime: number | null = null;

  private revealedSafe = 0;
  private minesPlaced = false;

  constructor(
    readonly cols: number,
    readonly rows: number,
    readonly mineCount: number,
    private readonly random: () => number = Math.random,
    private readonly now: () => number = () => Date.now(),
  ) {
    if (mineCount < 1 || mineCount >= cols * rows) {
      throw new Error('Cantidad de minas inválida');
    }
    this.cells = Array.from({ length: cols * rows }, () => ({
      mine: false,
      adjacent: 0,
      state: 'hidden' as CellState,
    }));
  }

  /** Crea una partida con las minas en posiciones fijas (para pruebas). */
  static withMines(cols: number, rows: number, mineIndices: number[], now?: () => number): Game {
    const game = new Game(cols, rows, mineIndices.length, Math.random, now);
    game.setMines(mineIndices);
    return game;
  }

  get total(): number {
    return this.cols * this.rows;
  }

  get minesLeft(): number {
    return this.mineCount - this.flagsPlaced;
  }

  get isOver(): boolean {
    return this.status === 'won' || this.status === 'lost';
  }

  index(col: number, row: number): number {
    return row * this.cols + col;
  }

  neighbors(i: number): number[] {
    const col = i % this.cols;
    const row = Math.floor(i / this.cols);
    const result: number[] = [];
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (dr === 0 && dc === 0) continue;
        const r = row + dr;
        const c = col + dc;
        if (r >= 0 && r < this.rows && c >= 0 && c < this.cols) result.push(r * this.cols + c);
      }
    }
    return result;
  }

  /** Segundos que muestra el cronómetro (como el clásico: 1 tras el primer clic, tope 999). */
  elapsedSeconds(): number {
    if (this.startTime === null) return 0;
    const end = this.endTime ?? this.now();
    return Math.min(999, Math.floor((end - this.startTime) / 1000) + 1);
  }

  /**
   * Clic izquierdo sobre una casilla. En una casilla cubierta la descubre; en un número
   * descubierto intenta abrir sus vecinas. Devuelve true si cambió algo.
   */
  reveal(i: number): boolean {
    if (this.isOver) return false;
    const cell = this.cells[i];
    if (cell.state === 'flagged') return false;
    if (cell.state === 'revealed') return this.chord(i);

    if (this.status === 'ready') {
      if (!this.minesPlaced) this.placeRandomMines(i);
      this.status = 'playing';
      this.startTime = this.now();
    }

    if (cell.mine) {
      this.explode(i);
      return true;
    }
    this.flood(i);
    this.checkWin();
    return true;
  }

  /**
   * Abre las vecinas de un número descubierto si tiene exactamente tantas banderas
   * vecinas como indica. Si una bandera estaba mal puesta y se abre una mina, se pierde.
   */
  chord(i: number): boolean {
    if (this.status !== 'playing') return false;
    const cell = this.cells[i];
    if (cell.state !== 'revealed' || cell.adjacent === 0) return false;

    const around = this.neighbors(i);
    const flags = around.filter((n) => this.cells[n].state === 'flagged').length;
    if (flags !== cell.adjacent) return false;

    const toOpen = around.filter((n) => this.cells[n].state === 'hidden');
    if (toOpen.length === 0) return false;

    let hitMine: number | null = null;
    for (const n of toOpen) {
      if (this.cells[n].mine) {
        if (hitMine === null) hitMine = n;
      } else {
        this.flood(n);
      }
    }
    if (hitMine !== null) {
      this.explode(hitMine);
    } else {
      this.checkWin();
    }
    return true;
  }

  /** Clic derecho: pone o quita una bandera en una casilla cubierta. */
  toggleFlag(i: number): boolean {
    if (this.isOver) return false;
    const cell = this.cells[i];
    if (cell.state === 'revealed') return false;
    if (cell.state === 'flagged') {
      cell.state = 'hidden';
      this.flagsPlaced--;
    } else {
      cell.state = 'flagged';
      this.flagsPlaced++;
    }
    return true;
  }

  private setMines(indices: number[]): void {
    for (const i of indices) this.cells[i].mine = true;
    for (let i = 0; i < this.total; i++) {
      this.cells[i].adjacent = this.neighbors(i).filter((n) => this.cells[n].mine).length;
    }
    this.minesPlaced = true;
  }

  /** Coloca las minas al azar evitando la casilla del primer clic. */
  private placeRandomMines(safe: number): void {
    const pool: number[] = [];
    for (let i = 0; i < this.total; i++) if (i !== safe) pool.push(i);
    for (let k = 0; k < this.mineCount; k++) {
      const j = k + Math.floor(this.random() * (pool.length - k));
      [pool[k], pool[j]] = [pool[j], pool[k]];
    }
    this.setMines(pool.slice(0, this.mineCount));
  }

  /** Descubre una casilla segura y, si es cero, toda el área vacía conectada y su borde. */
  private flood(start: number): void {
    const stack = [start];
    while (stack.length > 0) {
      const i = stack.pop()!;
      const cell = this.cells[i];
      // Las banderas y las casillas ya descubiertas detienen la expansión.
      if (cell.state !== 'hidden' || cell.mine) continue;
      cell.state = 'revealed';
      this.revealedSafe++;
      if (cell.adjacent === 0) {
        for (const n of this.neighbors(i)) {
          if (this.cells[n].state === 'hidden') stack.push(n);
        }
      }
    }
  }

  private explode(i: number): void {
    this.cells[i].state = 'revealed';
    this.explodedIndex = i;
    this.status = 'lost';
    this.endTime = this.now();
  }

  private checkWin(): void {
    if (this.revealedSafe !== this.total - this.mineCount) return;
    this.status = 'won';
    this.endTime = this.now();
    // Como en el clásico: al ganar se marcan todas las minas y el contador queda en 0.
    for (const cell of this.cells) {
      if (cell.mine) cell.state = 'flagged';
    }
    this.flagsPlaced = this.mineCount;
  }
}
