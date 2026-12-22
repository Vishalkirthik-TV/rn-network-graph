/** A position in graph coordinates, before the viewport pan/zoom transform. */
export interface GraphPoint {
  x: number;
  y: number;
}

/**
 * A single vertex in the graph.
 *
 * `x` and `y` are optional. When omitted, the layout engine decides where the
 * node goes. When provided, they are used as the node's starting position.
 */
export interface GraphNode {
  /** Unique identifier for this node. */
  id: string;
  /** Text shown inside or next to the node's default rendering. */
  label?: string;
  /** Starting x position, in viewport coordinates. */
  x?: number;
  /** Starting y position, in viewport coordinates. */
  y?: number;
  /** Radius of the node's default circular rendering. */
  radius?: number;
  /** Fill colour of the node's default rendering. */
  color?: string;
  /** Arbitrary developer data, passed back untouched in callbacks. */
  data?: unknown;
}

/**
 * A connection between two nodes.
 *
 * `source` and `target` must match the `id` of a node in the same graph.
 */
export interface GraphEdge {
  /** Unique identifier for this edge. */
  id: string;
  /** `id` of the node where the edge starts. */
  source: string;
  /** `id` of the node where the edge ends. */
  target: string;
  /** Text shown on the edge. */
  label?: string;
  /** Stroke colour of the edge. */
  color?: string;
  /** When true, the edge is drawn with an arrowhead pointing at `target`. */
  directed?: boolean;
}
