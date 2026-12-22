import type { SimulationNode } from './types';

const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

/** Number of overlap-resolution passes run after each integration step. */
export const DEFAULT_COLLISION_ITERATIONS = 8;

/**
 * Separates overlapping nodes by moving them apart along the line between
 * their centres.
 *
 * This is positional correction rather than a force: each overlapping pair is
 * moved an equal distance apart so the graph's centre of mass is preserved.
 * Running a few passes lets dense clusters relax without becoming unstable.
 * Nodes with no distance between them are separated along a deterministic
 * direction derived from their indices, so results never depend on chance.
 *
 * Pinned nodes (`node.fixed === true`) never move: when a pinned node overlaps
 * a free one, the free node takes the whole correction. Two pinned nodes are
 * left alone even if they overlap.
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

  for (let pass = 0; pass < passes; pass += 1) {
    let moved = false;

    for (let i = 0; i < count; i += 1) {
      const a = nodes[i]!;
      for (let j = i + 1; j < count; j += 1) {
        const b = nodes[j]!;
        if (a.fixed && b.fixed) {
          continue;
        }
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const minDistance = a.radius + b.radius + gap;
        const distanceSquared = dx * dx + dy * dy;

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
          nx = dx / distance;
          ny = dy / distance;
        }

        const overlap = minDistance - distance;
        if (a.fixed) {
          b.x += nx * overlap;
          b.y += ny * overlap;
        } else if (b.fixed) {
          a.x -= nx * overlap;
          a.y -= ny * overlap;
        } else {
          const push = overlap / 2;
          a.x -= nx * push;
          a.y -= ny * push;
          b.x += nx * push;
          b.y += ny * push;
        }
        moved = true;
      }
    }

    if (!moved) {
      break;
    }
  }
}
