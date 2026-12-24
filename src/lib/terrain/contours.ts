// Turns load into a height map and draws its contour lines. A component is a
// flat-topped hill as tall as its load, so a ring marks a real load level.
export interface Hill {
  x: number;
  y: number;
  width: number;
  height: number;
  load: number;
}

export interface Contour {
  level: number;
  path: string;
}

const LEVELS = [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9];
const REACH = 100;
const SHARPNESS = 4;
// Keeps the flat top, and any ring drawn on it, underneath the component.
const INSET = 14;

// A gentle rolling ground, so an idle canvas still has some relief.
function ground(x: number, y: number) {
  return (
    0.16 +
    0.09 * Math.sin(x / 190 + 1.3 * Math.sin(y / 260)) +
    0.09 * Math.cos(y / 150 + 1.1 * Math.sin(x / 310))
  );
}

export function heightAt(hills: Hill[], x: number, y: number) {
  // Bending the space a little keeps the rings from looking machine-made.
  const px = x + 9 * Math.sin(y / 61);
  const py = y + 9 * Math.cos(x / 73);
  let total = ground(x, y) ** SHARPNESS;
  for (const hill of hills) {
    if (hill.load <= 0) continue;
    const dx = Math.max(
      hill.x + INSET - px,
      0,
      px - hill.x - hill.width + INSET,
    );
    const dy = Math.max(
      hill.y + INSET - py,
      0,
      py - hill.y - hill.height + INSET,
    );
    const rise =
      Math.min(1, hill.load) * Math.exp(-(dx * dx + dy * dy) / (REACH * REACH));
    total += rise ** SHARPNESS;
  }
  return total ** (1 / SHARPNESS);
}

// Marching squares over a coarse grid.
export function contours(
  hills: Hill[],
  width: number,
  height: number,
  cell = 10,
): Contour[] {
  const columns = Math.ceil(width / cell);
  const rows = Math.ceil(height / cell);
  const heights: number[][] = [];
  for (let row = 0; row <= rows; row++) {
    const line: number[] = [];
    for (let column = 0; column <= columns; column++) {
      line.push(heightAt(hills, column * cell, row * cell));
    }
    heights.push(line);
  }

  return LEVELS.map((level) => {
    let path = "";
    for (let row = 0; row < rows; row++) {
      for (let column = 0; column < columns; column++) {
        const a = heights[row][column];
        const b = heights[row][column + 1];
        const c = heights[row + 1][column + 1];
        const d = heights[row + 1][column];
        const points: string[] = [];
        const cross = (
          from: number,
          to: number,
          x: number,
          y: number,
          stepX: number,
          stepY: number,
        ) => {
          if (from >= level === to >= level) return;
          const at = (level - from) / (to - from);
          points.push(
            `${((x + stepX * at) * cell).toFixed(1)} ${((y + stepY * at) * cell).toFixed(1)}`,
          );
        };
        cross(a, b, column, row, 1, 0);
        cross(b, c, column + 1, row, 0, 1);
        cross(d, c, column, row + 1, 1, 0);
        cross(a, d, column, row, 0, 1);
        for (let i = 0; i + 1 < points.length; i += 2) {
          path += `M${points[i]}L${points[i + 1]}`;
        }
      }
    }
    return { level, path };
  });
}
