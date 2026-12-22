import type { SimulationEdge, SimulationNode } from './types';

/**
 * Squared softening distance for repulsion, in px².
 *
 * Pairwise repulsion uses `dx / (d² + softening²)`, which behaves like an
 * inverse-distance spring at normal spacing but stays finite as two nodes get
 * close, keeping the simulation numerically stable.
 */
const REPULSION_SOFTENING_SQUARED = 16 * 16;

/** Clears the force accumulators before a new tick. */
export function resetForces(nodes: readonly SimulationNode[]): void {
  for (const node of nodes) {
    node.forceX = 0;
    node.forceY = 0;
  }
}

/**
 * Adds pairwise repulsion to `forceX` / `forceY`.
 *
 * Every pair pushes both nodes apart equally and in opposite directions, so
 * repulsion alone never moves the graph's centre of mass.
 */
export function applyRepulsion(
  nodes: readonly SimulationNode[],
  strength: number,
  alpha: number,
): void {
  const heat = strength * alpha;
  if (heat <= 0) {
    return;
  }

  const count = nodes.length;
  for (let i = 0; i < count; i += 1) {
    const a = nodes[i]!;
    const aX = a.x;
    const aY = a.y;
    let aForceX = 0;
    let aForceY = 0;
    for (let j = i + 1; j < count; j += 1) {
      const b = nodes[j]!;
      const dx = b.x - aX;
      const dy = b.y - aY;
      if (dx === 0 && dy === 0) {
        // Coincident nodes get no direction from this formula; the collision
        // resolver separates them deterministically after integration.
        continue;
      }
      const weight = heat / (dx * dx + dy * dy + REPULSION_SOFTENING_SQUARED);
      const fx = dx * weight;
      const fy = dy * weight;
      aForceX -= fx;
      aForceY -= fy;
      b.forceX += fx;
      b.forceY += fy;
    }
    a.forceX += aForceX;
    a.forceY += aForceY;
  }
}

/**
 * Adds spring forces for edges to `forceX` / `forceY`.
 *
 * An edge acts like a spring with rest length `linkDistance`: stretched edges
 * pull their endpoints together, compressed edges push them apart. Both ends
 * receive equal and opposite forces.
 */
export function applyLinkForces(
  edges: readonly SimulationEdge[],
  linkDistance: number,
  linkStrength: number,
  alpha: number,
): void {
  const stiffness = linkStrength * alpha;
  if (stiffness <= 0) {
    return;
  }

  for (const { source, target } of edges) {
    let dx = target.x - source.x;
    let dy = target.y - source.y;
    let distance = Math.hypot(dx, dy);

    if (distance < 1e-6) {
      // Coincident endpoints: pick a deterministic axis so the spring can
      // still separate them.
      dx = 1;
      dy = 0;
      distance = 1;
    }

    const force = ((distance - linkDistance) * stiffness) / distance;
    const fx = dx * force;
    const fy = dy * force;

    source.forceX += fx;
    source.forceY += fy;
    target.forceX -= fx;
    target.forceY -= fy;
  }
}

/**
 * Pulls every node toward `(centerX, centerY)` with a force proportional to
 * its distance from that point, scaled by `gravity` and the current heat.
 */
export function applyGravity(
  nodes: readonly SimulationNode[],
  centerX: number,
  centerY: number,
  gravity: number,
  alpha: number,
): void {
  const pull = gravity * alpha;
  if (pull <= 0) {
    return;
  }

  for (const node of nodes) {
    node.forceX += (centerX - node.x) * pull;
    node.forceY += (centerY - node.y) * pull;
  }
}
