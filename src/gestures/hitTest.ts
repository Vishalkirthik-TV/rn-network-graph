import type { SimulationEdge, SimulationNode } from '../engine/types';
import {
  computeEdgeGeometry,
  computeEdgeLabelLayout,
  DEFAULT_ARROW_GAP,
  DEFAULT_ARROW_SIZE,
} from '../renderer/geometry';
import { projectNode } from './viewport';
import type { GraphViewport, ViewportPoint } from './viewport';

/** Extra screen-pixel radius added around a node dot when hit testing. */
export const DEFAULT_NODE_HIT_SLOP = 6;

/**
 * Minimum screen-pixel hit radius for a node, so small dots stay tappable on
 * phones even when zoomed out.
 */
export const DEFAULT_MIN_TOUCH_RADIUS = 18;

/** Maximum distance from an edge, in screen pixels, that still counts as a hit. */
export const DEFAULT_EDGE_HIT_TOLERANCE = 10;

function nonNegativeFinite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
    ? value
    : fallback;
}

export interface NodeHitOptions {
  /** Extra radius around the dot, in screen pixels. */
  slop?: number;
  /** Minimum hit radius around the dot, in screen pixels. */
  minRadius?: number;
}

/**
 * Finds the node closest to `point` (in screen coordinates) whose touch target
 * contains it. Nodes win over edges when both are under the finger.
 */
export function hitTestNode(
  nodes: readonly SimulationNode[],
  point: ViewportPoint,
  viewport: GraphViewport,
  options: NodeHitOptions = {},
): SimulationNode | null {
  const slop = nonNegativeFinite(options.slop, DEFAULT_NODE_HIT_SLOP);
  const minRadius = nonNegativeFinite(
    options.minRadius,
    DEFAULT_MIN_TOUCH_RADIUS,
  );
  let best: SimulationNode | null = null;
  let bestDistance = Number.POSITIVE_INFINITY;

  for (const node of nodes) {
    const projected = projectNode(node, viewport);
    const dx = projected.x - point.x;
    const dy = projected.y - point.y;
    const distance = Math.hypot(dx, dy);
    const hitRadius = Math.max(projected.radius + slop, minRadius);
    if (distance <= hitRadius && distance < bestDistance) {
      best = node;
      bestDistance = distance;
    }
  }

  return best;
}

/**
 * Shortest distance from `(px, py)` to the line segment `(x1, y1)-(x2, y2)`.
 */
export function pointToSegmentDistance(
  px: number,
  py: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lengthSquared = dx * dx + dy * dy;
  if (lengthSquared === 0) {
    return Math.hypot(px - x1, py - y1);
  }

  const t = Math.max(
    0,
    Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lengthSquared),
  );
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

function pointToRectDistance(
  px: number,
  py: number,
  x: number,
  y: number,
  width: number,
  height: number,
): number {
  const dx = Math.max(x - px, 0, px - (x + width));
  const dy = Math.max(y - py, 0, py - (y + height));
  return Math.hypot(dx, dy);
}

export interface EdgeHitOptions {
  /** Hit tolerance in screen pixels. Defaults to {@link DEFAULT_EDGE_HIT_TOLERANCE}. */
  tolerance?: number;
  /** Arrowhead length in screen pixels. Defaults to `DEFAULT_ARROW_SIZE * scale`. */
  arrowSize?: number;
  /** Arrowhead gap in screen pixels. Defaults to `DEFAULT_ARROW_GAP * scale`. */
  arrowGap?: number;
  /** Edge label font size in screen pixels. Defaults to `10 * scale`. */
  labelFontSize?: number;
  /**
   * Count edge label pills as part of the touch target (default `true`).
   * Pass the same flag as the graph's `showEdgeLabels` prop.
   */
  includeLabelPills?: boolean;
}

/**
 * Finds the edge closest to `point` (in screen coordinates) within the hit
 * tolerance. Uses the same screen-space geometry as the renderer, including
 * arrowhead trimming and label pills.
 */
export function hitTestEdge(
  edges: readonly SimulationEdge[],
  point: ViewportPoint,
  viewport: GraphViewport,
  options: EdgeHitOptions = {},
): SimulationEdge | null {
  const scale =
    Number.isFinite(viewport.scale) && viewport.scale > 0
      ? viewport.scale
      : 1;
  const tolerance = nonNegativeFinite(
    options.tolerance,
    DEFAULT_EDGE_HIT_TOLERANCE,
  );
  const arrowSize = nonNegativeFinite(
    options.arrowSize,
    DEFAULT_ARROW_SIZE * scale,
  );
  const arrowGap = nonNegativeFinite(
    options.arrowGap,
    DEFAULT_ARROW_GAP * scale,
  );
  const labelFontSize = nonNegativeFinite(
    options.labelFontSize,
    10 * scale,
  );
  const includeLabelPills = options.includeLabelPills !== false;

  let best: SimulationEdge | null = null;
  let bestDistance = Number.POSITIVE_INFINITY;

  for (const item of edges) {
    const geometry = computeEdgeGeometry(
      projectNode(item.source, viewport),
      projectNode(item.target, viewport),
      {
        directed: Boolean(item.edge.directed),
        arrowSize,
        arrowGap,
      },
    );
    if (geometry === null) {
      continue;
    }

    let distance = pointToSegmentDistance(
      point.x,
      point.y,
      geometry.x1,
      geometry.y1,
      geometry.x2,
      geometry.y2,
    );

    const label = item.edge.label;
    if (
      includeLabelPills &&
      typeof label === 'string' &&
      label.length > 0
    ) {
      const pill = computeEdgeLabelLayout(label, geometry, labelFontSize);
      const pillDistance = pointToRectDistance(
        point.x,
        point.y,
        pill.x,
        pill.y,
        pill.width,
        pill.height,
      );
      distance = Math.min(distance, pillDistance);
    }

    if (distance <= tolerance && distance < bestDistance) {
      best = item;
      bestDistance = distance;
    }
  }

  return best;
}
