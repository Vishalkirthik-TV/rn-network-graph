import type { GraphEdge, GraphNode } from '../types';

/** Tunable parameters for the force-directed layout. */
export interface ForceConfig {
  /**
   * Strength of the repulsion between every pair of nodes.
   * Higher values spread the graph out further.
   */
  repulsion: number;
  /** Rest length of every edge spring, in pixels. */
  linkDistance: number;
  /**
   * Stiffness of edge springs. Higher values keep connected nodes closer to
   * `linkDistance`.
   */
  linkStrength: number;
  /**
   * Pull of every node toward the centre of the viewport, proportional to its
   * distance from the centre and to the number of nodes. Scaling with the node
   * count keeps the spacing similar as a graph grows. Higher values keep the
   * graph more compact.
   */
  gravity: number;
  /**
   * Fraction of velocity kept after each tick, between 0 and 1.
   * Lower values slow nodes down faster and settle the layout sooner.
   */
  damping: number;
  /** Collision radius used for nodes that do not specify their own `radius`. */
  nodeRadius: number;
  /** Extra gap, in pixels, kept between touching node circles. */
  collisionPadding: number;
  /** Fraction of the remaining heat removed every tick, between 0 and 1. */
  alphaDecay: number;
  /** Heat level below which the simulation is considered settled. */
  alphaMin: number;
  /**
   * Seed for the deterministic starting arrangement. The same data, viewport,
   * config and seed always produce the same layout.
   */
  seed: number;
}

/** Name of a built-in force preset in {@link FORCE_PRESETS}. */
export type ForcePresetName = 'balanced' | 'compact' | 'clustered' | 'spread';

/** A node inside a running simulation, with its computed position and velocity. */
export interface SimulationNode {
  /** Matches the `id` of the input node. */
  readonly id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Force accumulated along x during the current tick. Reset at the start of each tick. */
  forceX: number;
  /** Force accumulated along y during the current tick. Reset at the start of each tick. */
  forceY: number;
  /** Collision radius: the input node's `radius` or the configured fallback. */
  radius: number;
  /**
   * When true the node is pinned: forces, integration and collision resolution
   * leave its `x` / `y` untouched. Pin and release nodes with
   * `ForceSimulation.pinNode()` / `unpinNode()`.
   */
  fixed: boolean;
  /** The latest validated input node this runtime node represents. */
  graphNode: GraphNode;
}

/** An edge resolved to its runtime endpoints, ready for force calculations. */
export interface SimulationEdge {
  /** Matches the `id` of the input edge. */
  readonly id: string;
  /** The validated input edge. */
  readonly edge: GraphEdge;
  readonly source: SimulationNode;
  readonly target: SimulationNode;
}

/** Arguments accepted by the {@link ForceSimulation} constructor. */
export interface SimulationOptions {
  /** Nodes to lay out. Invalid nodes are skipped and reported on `simulation.graph.issues`. */
  nodes: readonly GraphNode[];
  /** Edges to lay out. Invalid edges are skipped and reported on `simulation.graph.issues`. */
  edges: readonly GraphEdge[];
  /**
   * Viewport width in pixels, used for centring, gravity and initial
   * placement. Falls back to 320 when not a positive finite number.
   */
  width: number;
  /**
   * Viewport height in pixels, used for centring, gravity and initial
   * placement. Falls back to 320 when not a positive finite number.
   */
  height: number;
  /**
   * Optional name of a built-in force preset (see `FORCE_PRESETS`). Any
   * fields in `config` override the preset.
   */
  preset?: ForcePresetName;
  /** Optional overrides for the default or preset {@link ForceConfig}. */
  config?: Partial<ForceConfig>;
}
