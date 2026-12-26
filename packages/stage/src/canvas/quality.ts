// Keeps moves smooth on slower phones: when frames run late, first the shadows get fewer
// layers, then the resolution drops. It steps back up when there is room again.
export type Level = { scale: number; shadows: number };
export const LEVELS: readonly Level[] = [
  { scale: 2, shadows: 8 },
  { scale: 2, shadows: 3 },
  { scale: 1.5, shadows: 3 },
  { scale: 1.2, shadows: 1 },
];
const WINDOW = 24;

export class Quality {
  level = 0;
  private gaps: number[] = [];
  private good = 0;
  /** Good windows needed before trying the better level again; doubles after a relapse. */
  private patience = 6;
  private best = 1000;

  /** One frame of a move: ms since the frame before. True when the level changed. */
  frame(gap: number): boolean {
    this.best = Math.min(this.best, Math.max(gap, 6));
    this.gaps.push(gap);
    if (this.gaps.length < WINDOW) return false;
    // Late: slower than 45 per second, or half the pace this screen has shown.
    const limit = Math.max(22, this.best * 1.9);
    const late = this.gaps.filter((g) => g > limit).length / this.gaps.length;
    this.gaps = [];
    if (late > 0.3 && this.level < LEVELS.length - 1) {
      this.level++;
      this.good = 0;
      this.patience = Math.min(96, this.patience * 2);
      return true;
    }
    if (late < 0.05 && this.level > 0 && ++this.good >= this.patience) {
      this.level--;
      this.good = 0;
      return true;
    }
    if (late >= 0.05) this.good = 0;
    return false;
  }
}
