import type { SimulationNode } from './types';

const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

/** Number of overlap-resolution passes run after each integration step. */
export const DEFAULT_COLLISION_ITERATIONS = 8;

function nextPowerOfTwo(value: number): number {
  let size = 16;
  while (size < value) {
    size *= 2;
  }
  return size;
}

/**
 * Hashes a grid cell to a bucket in the hash table. Uses plain arithmetic
 * rather than `Math.imul`, which is not optimized by all JS engines (and is
 * especially slow in Jest's VM context). Two cells can share a bucket; that
 * only means extra candidate checks, never a missed pair.
 */
function hashCell(cellX: number, cellY: number, mask: number): number {
  return (
    ((cellX & 0xffff) * 374761393 + (cellY & 0xffff) * 668265263) & mask
  );
}

/**
 * Separates overlapping nodes by moving them apart along the line between
 * their centres.
 *
 * This is positional correction rather than a force: each overlapping pair is
 * moved an equal distance apart so the graph's centre of mass is preserved.
 * Running a few passes lets dense clusters relax without becoming unstable.
 * Nodes with no distance between them are separated along a deterministic
 * direction derived from their indices, so results never depend on chance.
 * Pinned nodes (`node.fixed === true`) never move: when a pinned node overlaps
 * a free one, the free node takes the whole correction. Two pinned nodes are
 * left alone even if they overlap.
 *
 * Candidate pairs are found through a uniform spatial hash grid so each pass
 * is near-linear instead of an all-pairs scan. Cell size is the largest
 * possible contact distance, so overlapping nodes are always in the same cell
 * or in adjacent cells. Buckets are linked lists in flat arrays and move with
 * a node as it is pushed, so later pairs in the same pass still see accurate
 * neighbourhoods. Distances are always tested exactly; the grid only narrows
 * the candidates.
 */
export function resolveCollisions(
  nodes: readonly SimulationNode[],
  padding: number,
  iterations: number = DEFAULT_COLLISION_ITERATIONS,
): void {
  const count = nodes.length;
  const passes = Math.floor(iterations);
  if (count < 2 || passes < 1) {
    return;
  }

  const gap = Math.max(0, padding);

  // With cell size equal to the largest possible contact distance
  // (2 * maxRadius + gap), two overlapping nodes are always in the same cell
  // or in cells at most one step apart on each axis.
  let maxRadius = 0;
  for (let i = 0; i < count; i += 1) {
    const radius = nodes[i]!.radius;
    if (Number.isFinite(radius) && radius > maxRadius) {
      maxRadius = radius;
    }
  }
  const cellSize = 2 * maxRadius + gap;
  if (!(cellSize > 0)) {
    return;
  }

  const tableSize = nextPowerOfTwo(count * 2);
  const mask = tableSize - 1;
  const head = new Array<number>(tableSize).fill(-1);
  const previous = new Array<number>(count).fill(-1);
  const next = new Array<number>(count).fill(-1);
  const nodeBucket = new Int32Array(count);

  const bucketOf = (x: number, y: number): number =>
    hashCell(Math.floor(x / cellSize), Math.floor(y / cellSize), mask);

  const addToBucket = (index: number, bucket: number): void => {
    const first = head[bucket]!;
    previous[index] = -1;
    next[index] = first;
    if (first !== -1) {
      previous[first] = index;
    }
    head[bucket] = index;
    nodeBucket[index] = bucket;
  };

  const removeFromBucket = (index: number): void => {
    const bucket = nodeBucket[index]!;
    const before = previous[index]!;
    const after = next[index]!;
    if (before !== -1) {
      next[before] = after;
    } else {
      head[bucket] = after;
    }
    if (after !== -1) {
      previous[after] = before;
    }
    previous[index] = -1;
    next[index] = -1;
  };

  const moveInGrid = (index: number): void => {
    const node = nodes[index]!;
    const bucket = bucketOf(node.x, node.y);
    if (bucket !== nodeBucket[index]) {
      removeFromBucket(index);
      addToBucket(index, bucket);
    }
  };

  for (let i = 0; i < count; i += 1) {
    const node = nodes[i]!;
    addToBucket(i, bucketOf(node.x, node.y));
  }

  const candidates: number[] = [];

  for (let pass = 0; pass < passes; pass += 1) {
    let moved = false;

    for (let i = 0; i < count; i += 1) {
      const a = nodes[i]!;
      const cellX = Math.floor(a.x / cellSize);
      const cellY = Math.floor(a.y / cellSize);

      // Snapshot the candidate indices before any moves so updates can safely
      // re-link the buckets without disturbing the scan.
      candidates.length = 0;
      for (let dy = -1; dy <= 1; dy += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          let j = head[hashCell(cellX + dx, cellY + dy, mask)]!;
          while (j !== -1) {
            if (j > i) {
              candidates.push(j);
            }
            j = next[j]!;
          }
        }
      }

      for (let k = 0; k < candidates.length; k += 1) {
        const j = candidates[k]!;
        const b = nodes[j]!;
        if (a.fixed && b.fixed) {
          continue;
        }
        const diffX = b.x - a.x;
        const diffY = b.y - a.y;
        const minDistance = a.radius + b.radius + gap;
        const distanceSquared = diffX * diffX + diffY * diffY;

        if (distanceSquared >= minDistance * minDistance) {
          continue;
        }

        let distance: number;
        let nx: number;
        let ny: number;

        if (distanceSquared < 1e-12) {
          const angle = GOLDEN_ANGLE * (i * 17 + j + 1);
          nx = Math.cos(angle);
          ny = Math.sin(angle);
          distance = 0;
        } else {
          distance = Math.sqrt(distanceSquared);
          nx = diffX / distance;
          ny = diffY / distance;
        }

        const overlap = minDistance - distance;
        if (a.fixed) {
          b.x += nx * overlap;
          b.y += ny * overlap;
          moveInGrid(j);
        } else if (b.fixed) {
          a.x -= nx * overlap;
          a.y -= ny * overlap;
          moveInGrid(i);
        } else {
          const push = overlap / 2;
          a.x -= nx * push;
          a.y -= ny * push;
          b.x += nx * push;
          b.y += ny * push;
          moveInGrid(i);
          moveInGrid(j);
        }
        moved = true;
      }
    }

    if (!moved) {
      break;
    }
  }
}
