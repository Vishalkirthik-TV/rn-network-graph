import { diffGraph } from '../graph/diff';
import type { GraphChanges, NormalizedGraph } from '../graph/types';
import { normalizeGraph } from '../graph/validate';
import type { GraphEdge, GraphNode } from '../types';
import { resolveCollisions } from './collision';
import { resolvePresetForceConfig } from './config';
import {
  applyGravity,
  applyLinkForces,
  applyRepulsion,
  resetForces,
} from './forces';
import type {
  ForceConfig,
  ForcePresetName,
  SimulationEdge,
  SimulationNode,
  SimulationOptions,
} from './types';

const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

const DEFAULT_VIEWPORT_WIDTH = 320;
const DEFAULT_VIEWPORT_HEIGHT = 320;

function resolveDimension(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0
    ? value
    : fallback;
}

function resolveRadius(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
    ? value
    : fallback;
}

function finiteNumber(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

function configsEqual(
  a: Readonly<ForceConfig>,
  b: Readonly<ForceConfig>,
): boolean {
  return (
    Object.is(a.repulsion, b.repulsion) &&
    Object.is(a.linkDistance, b.linkDistance) &&
    Object.is(a.linkStrength, b.linkStrength) &&
    Object.is(a.gravity, b.gravity) &&
    Object.is(a.damping, b.damping) &&
    Object.is(a.nodeRadius, b.nodeRadius) &&
    Object.is(a.collisionPadding, b.collisionPadding) &&
    Object.is(a.alphaDecay, b.alphaDecay) &&
    Object.is(a.alphaMin, b.alphaMin) &&
    Object.is(a.seed, b.seed)
  );
}

function resolveEdges(
  graph: NormalizedGraph,
  nodes: readonly SimulationNode[],
): SimulationEdge[] {
  const nodesById = new Map<string, SimulationNode>();
  for (const node of nodes) {
    nodesById.set(node.id, node);
  }

  const edges: SimulationEdge[] = [];
  for (const edge of graph.edges) {
    const source = nodesById.get(edge.source);
    const target = nodesById.get(edge.target);
    if (source !== undefined && target !== undefined) {
      edges.push({ id: edge.id, edge, source, target });
    }
  }
  return edges;
}

/**
 * Deterministic starting position for a node.
 *
 * Nodes without explicit coordinates are spread over a phyllotaxis disc
 * (golden-angle spiral) inside the viewport. Explicit finite `x` / `y` values
 * keep their own coordinate; the other coordinate comes from the spiral.
 */
function createRuntimeNode(
  graphNode: GraphNode,
  index: number,
  count: number,
  width: number,
  height: number,
  config: Readonly<ForceConfig>,
): SimulationNode {
  const centerX = width / 2;
  const centerY = height / 2;
  const maxRadius = 0.42 * Math.min(width, height);
  const spread = count <= 1 ? 0 : Math.sqrt(index / (count - 1));
  const angle = config.seed * GOLDEN_ANGLE + index * GOLDEN_ANGLE;
  const layoutX = centerX + Math.cos(angle) * maxRadius * spread;
  const layoutY = centerY + Math.sin(angle) * maxRadius * spread;

  return {
    id: graphNode.id,
    x: finiteNumber(graphNode.x) ?? layoutX,
    y: finiteNumber(graphNode.y) ?? layoutY,
    vx: 0,
    vy: 0,
    forceX: 0,
    forceY: 0,
    radius: resolveRadius(graphNode.radius, config.nodeRadius),
    fixed: false,
    graphNode,
  };
}

/**
 * A pure TypeScript force-directed layout engine.
 *
 * The simulation is synchronous and caller-driven: create it, then call
 * {@link tick} until {@link active} is `false` (or launch frames from your own
 * animation loop). It has no timers, no React Native imports and no
 * randomness, so the same input, viewport, config and seed always produce the
 * same layout.
 *
 * Forces applied every tick:
 * - pairwise repulsion between all nodes,
 * - spring forces along edges toward `linkDistance`,
 * - gravity toward the centre of the viewport,
 * - velocity integration with `damping`,
 * - positional collision resolution using node radii (or `nodeRadius`),
 * - pinned nodes (see {@link pinNode}) stay where they are while still
 *   exerting forces on their neighbours.
 *
 * `alpha` is the remaining heat. It starts at `1`, scales every force, and
 * cools by `alphaDecay` each tick until it drops below `alphaMin`, at which
 * point the simulation settles. Call {@link reheat} to restart it.
 *
 * Passing new data to {@link setGraph} keeps the positions and velocities of
 * nodes that are still present. Topology changes (added/removed nodes or
 * edges, rewired edges) reheat the simulation; label, colour or data updates
 * leave it untouched.
 */
export class ForceSimulation {
  private _nodes: SimulationNode[];
  private _edges: SimulationEdge[];
  private _graph: NormalizedGraph;
  private _config: Readonly<ForceConfig>;
  private _width: number;
  private _height: number;
  private _alpha: number;

  /**
   * Validates the input, builds runtime nodes and edges, and prepares the
   * simulation at full heat. Nothing moves until {@link tick} is called.
   *
   * Invalid nodes and edges are skipped using the same rules as
   * {@link validateGraph} and reported on `simulation.graph.issues`.
   */
  constructor(options: SimulationOptions) {
    this._width = resolveDimension(options.width, DEFAULT_VIEWPORT_WIDTH);
    this._height = resolveDimension(options.height, DEFAULT_VIEWPORT_HEIGHT);
    this._config = Object.freeze(
      resolvePresetForceConfig(options.preset, options.config),
    );
    this._graph = normalizeGraph(options.nodes, options.edges);

    const count = this._graph.nodes.length;
    this._nodes = this._graph.nodes.map((node, index) =>
      createRuntimeNode(
        node,
        index,
        count,
        this._width,
        this._height,
        this._config,
      ),
    );
    this._edges = resolveEdges(this._graph, this._nodes);
    this._alpha = this._nodes.length > 0 ? 1 : 0;
  }

  /** Runtime nodes, in the order of the latest validated input. */
  get nodes(): readonly SimulationNode[] {
    return this._nodes;
  }

  /** Runtime edges, resolved to the runtime nodes they connect. */
  get edges(): readonly SimulationEdge[] {
    return this._edges;
  }

  /** The latest validated graph, including any rejected-item issues. */
  get graph(): NormalizedGraph {
    return this._graph;
  }

  /** The active force configuration. */
  get config(): Readonly<ForceConfig> {
    return this._config;
  }

  /** Current viewport width in pixels. */
  get width(): number {
    return this._width;
  }

  /** Current viewport height in pixels. */
  get height(): number {
    return this._height;
  }

  /** Remaining heat, between `0` (settled) and `1` (freshly heated). */
  get alpha(): number {
    return this._alpha;
  }

  /** `true` while there is heat left, meaning {@link tick} will advance the layout. */
  get active(): boolean {
    return this._alpha > 0;
  }

  /** Finds the runtime node with the given id, if it is in the graph. */
  getNode(id: string): SimulationNode | undefined {
    return this._nodes.find((node) => node.id === id);
  }

  /**
   * Pins a node in place. Pinned nodes keep their position through forces,
   * integration and collision resolution, while still pushing and pulling
   * their neighbours like any other node.
   *
   * The optional `x` / `y` move the node before pinning; non-finite values
   * keep the current coordinate. Pinning zeroes the node's velocity and leaves
   * heat unchanged — call {@link reheat} if the surrounding layout should
   * relax around the pinned node. Returns `true` when the node exists.
   */
  pinNode(id: string, x?: number, y?: number): boolean {
    const node = this.getNode(id);
    if (node === undefined) {
      return false;
    }

    if (typeof x === 'number' && Number.isFinite(x)) {
      node.x = x;
    }
    if (typeof y === 'number' && Number.isFinite(y)) {
      node.y = y;
    }
    node.fixed = true;
    node.vx = 0;
    node.vy = 0;
    node.forceX = 0;
    node.forceY = 0;
    return true;
  }

  /**
   * Releases a pinned node so the simulation can move it again. Its velocity
   * is zeroed and heat is left unchanged — call {@link reheat} to let the
   * layout pick it up from its pinned position. Returns `true` when the node
   * exists.
   */
  unpinNode(id: string): boolean {
    const node = this.getNode(id);
    if (node === undefined) {
      return false;
    }

    node.fixed = false;
    node.vx = 0;
    node.vy = 0;
    return true;
  }

  /** `true` when a node with this id exists and is currently pinned. */
  isPinned(id: string): boolean {
    return this.getNode(id)?.fixed === true;
  }

  /**
   * Advances the simulation by up to `iterations` ticks (default `1`).
   *
   * Stops early once the simulation settles. Returns `true` when the
   * simulation is still active afterwards, so `while (simulation.tick()) {}`
   * runs until settled. Non-positive or non-finite iteration counts do
   * nothing.
   */
  tick(iterations: number = 1): boolean {
    const steps = Number.isFinite(iterations) ? Math.floor(iterations) : 0;
    for (let step = 0; step < steps && this._alpha > 0; step += 1) {
      this.step();
    }
    return this.active;
  }

  /**
   * Sets the remaining heat, clamped between `0` and `1` (default `1`).
   *
   * Heat above zero wakes a settled simulation while keeping positions and
   * velocities. Passing `0` settles immediately, stops further ticks and zeroes
   * velocities. An empty graph always stays settled.
   */
  reheat(alpha: number = 1): this {
    if (this._nodes.length === 0) {
      this.settle();
      return this;
    }

    const heat =
      typeof alpha === 'number' && !Number.isNaN(alpha)
        ? Math.min(1, Math.max(0, alpha))
        : 1;

    if (heat <= 0) {
      this.settle();
    } else {
      this._alpha = heat;
    }
    return this;
  }

  /**
   * Replaces the force configuration with `overrides` merged over the given
   * `preset`, or over the defaults when no preset is given.
   *
   * Unspecified fields take their value from the preset (or the defaults), so
   * calling `setConfig()` resets everything. Invalid values are guarded the
   * same way as in the constructor. If any value actually changed, runtime
   * collision radii are refreshed and a non-empty simulation is reheated so
   * the new forces take effect.
   */
  setConfig(
    overrides?: Partial<ForceConfig> | null,
    preset?: ForcePresetName,
  ): this {
    const nextConfig = Object.freeze(
      resolvePresetForceConfig(preset, overrides),
    );
    if (configsEqual(this._config, nextConfig)) {
      return this;
    }

    this._config = nextConfig;
    for (const node of this._nodes) {
      node.radius = resolveRadius(node.graphNode.radius, nextConfig.nodeRadius);
    }

    if (this._nodes.length > 0) {
      this._alpha = 1;
    }
    return this;
  }

  /**
   * Updates the viewport size in pixels.
   *
   * Non-positive or non-finite dimensions keep the current value. When the
   * size actually changes and the graph is not empty, the simulation is
   * reheated so gravity pulls the layout toward the new centre.
   */
  setSize(width: number, height: number): this {
    const nextWidth = resolveDimension(width, this._width);
    const nextHeight = resolveDimension(height, this._height);
    if (nextWidth === this._width && nextHeight === this._height) {
      return this;
    }

    this._width = nextWidth;
    this._height = nextHeight;
    if (this._nodes.length > 0) {
      this._alpha = 1;
    }
    return this;
  }

  /**
   * Replaces the graph data and returns what changed.
   *
   * Nodes that are still present keep their runtime object, position,
   * velocity and pinned state, and their radius and `graphNode` reference are
   * refreshed. Added nodes start from their explicit `x` / `y` when finite,
   * otherwise from a deterministic position in the viewport; they are never
   * pinned. Removed nodes are dropped, and edges are re-resolved against the
   * new node list.
   *
   * A structural change (see {@link GraphChanges.structureChanged}) reheats a
   * non-empty simulation to `alpha = 1`. Non-structural updates leave the heat
   * and positions alone. Emptying the graph settles it. Invalid items are
   * skipped and reported on `simulation.graph.issues`.
   */
  setGraph(nodes: readonly GraphNode[], edges: readonly GraphEdge[]): GraphChanges {
    const nextGraph = normalizeGraph(nodes, edges);
    const changes = diffGraph(this._graph, nextGraph);
    this._graph = nextGraph;

    const previousNodes = new Map<string, SimulationNode>();
    for (const node of this._nodes) {
      previousNodes.set(node.id, node);
    }

    const count = nextGraph.nodes.length;
    const nextNodes: SimulationNode[] = [];
    for (let index = 0; index < count; index += 1) {
      const graphNode = nextGraph.nodes[index]!;
      const existing = previousNodes.get(graphNode.id);
      if (existing !== undefined) {
        existing.graphNode = graphNode;
        existing.radius = resolveRadius(
          graphNode.radius,
          this._config.nodeRadius,
        );
        nextNodes.push(existing);
      } else {
        nextNodes.push(
          createRuntimeNode(
            graphNode,
            index,
            count,
            this._width,
            this._height,
            this._config,
          ),
        );
      }
    }

    this._nodes = nextNodes;
    this._edges = resolveEdges(nextGraph, nextNodes);

    if (nextNodes.length === 0) {
      this.settle();
    } else if (changes.structureChanged) {
      this._alpha = 1;
    }

    return changes;
  }

  private step(): void {
    const alpha = this._alpha;
    const {
      repulsion,
      linkDistance,
      linkStrength,
      gravity,
      damping,
      collisionPadding,
      alphaDecay,
      alphaMin,
    } = this._config;
    const nodes = this._nodes;

    resetForces(nodes);
    applyRepulsion(nodes, repulsion, alpha);
    applyLinkForces(this._edges, linkDistance, linkStrength, alpha);
    applyGravity(
      nodes,
      this._width / 2,
      this._height / 2,
      gravity * nodes.length,
      alpha,
    );

    for (const node of nodes) {
      if (node.fixed) {
        node.vx = 0;
        node.vy = 0;
        continue;
      }
      node.vx = (node.vx + node.forceX) * damping;
      node.vy = (node.vy + node.forceY) * damping;
      node.x += node.vx;
      node.y += node.vy;
    }

    resolveCollisions(nodes, collisionPadding);

    const nextAlpha = alpha * (1 - alphaDecay);
    if (nextAlpha < alphaMin) {
      this.settle();
    } else {
      this._alpha = nextAlpha;
    }
  }

  private settle(): void {
    this._alpha = 0;
    for (const node of this._nodes) {
      node.vx = 0;
      node.vy = 0;
      node.forceX = 0;
      node.forceY = 0;
    }
  }
}
