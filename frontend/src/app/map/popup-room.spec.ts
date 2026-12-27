import { Box, shiftIntoView } from './popup-room';

/** A phone's map, some way down its page. */
const MAP: Box = { left: 16, top: 200, right: 374, bottom: 530 };
const MARGIN = 8;

const box = (left: number, top: number, width: number, height: number): Box => ({
  left,
  top,
  right: left + width,
  bottom: top + height,
});

describe('the room of a popup on its map', () => {
  it('asks for nothing of a popup that lies inside the map, its margin kept', () => {
    expect(shiftIntoView(box(60, 260, 220, 130), MAP, MARGIN)).toEqual([0, 0]);
    // Right at the margin on every side is inside.
    expect(shiftIntoView(box(24, 208, 342, 314), MAP, MARGIN)).toEqual([0, 0]);
  });

  it('moves the map right and down by what a popup sticks out past those edges', () => {
    // 70 px past the right edge's margin, 40 past the bottom's.
    expect(shiftIntoView(box(216, 432, 220, 130), MAP, MARGIN)).toEqual([70, 40]);
  });

  it('moves it left and up, with negative figures, for the other two edges', () => {
    expect(shiftIntoView(box(4, 190, 220, 130), MAP, MARGIN)).toEqual([-20, -18]);
  });

  it('keeps the top of a popup taller than the map, and the left of one that is wider', () => {
    // Taller than the room between the margins, and hanging 100 px under its top: up it comes.
    expect(shiftIntoView(box(60, 308, 220, 330), MAP, MARGIN)).toEqual([0, 100]);
    // Wider, and already past the left edge: its left is brought in, whatever sticks out at the right.
    expect(shiftIntoView(box(0, 260, 400, 130), MAP, MARGIN)).toEqual([-24, 0]);
  });
});
