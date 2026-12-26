// How a lesson's picture sits on its stage: room for the numbers above it and the legend under it.
/** A lesson has few parts and a wide stage: they may stand larger than in a design. */
export const STAGE_KMAX = 68;
export const stagePad = (w: number): readonly [number, number, number, number] => (w < 700 ? [76, 14, 50, 14] : [104, 28, 72, 28]);
