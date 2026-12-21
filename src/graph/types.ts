import type { GraphEdge, GraphNode } from '../types';

/**
 * Machine-readable reasons an item in a graph input is rejected.
 *
 * Every issue corresponds to an item that is left out of the normalised
 * graph; a graph with no issues contains exactly the items that were passed in.
 */
export type GraphIssueCode =
  | 'invalid-node-id'
  | 'duplicate-node-id'
  | 'invalid-edge-id'
  | 'duplicate-edge-id'
  | 'unknown-edge-endpoint'
  | 'self-loop';

/** A single problem found while validating graph data. */
export interface GraphIssue {
  code: GraphIssueCode;
  /** Whether the offending item came from `nodes` or `edges`. */
  itemType: 'node' | 'edge';
  /** Index of the offending item in its input array. */
  index: number;
  /** ID of the offending node or edge, when one could be read. */
  id?: string;
  /** Which end of an edge is at fault. Set for `unknown-edge-endpoint`. */
  endpoint?: 'source' | 'target';
  /** The referenced node ID that could not be resolved or was not a string. */
  nodeId?: string;
  /** Human-readable explanation, suitable for logging in development. */
  message: string;
}

/** Result of {@link validateGraph}. */
export interface GraphValidationResult {
  /** `true` when no node or edge was rejected. */
  valid: boolean;
  issues: readonly GraphIssue[];
}

/**
 * A cleaned-up graph that is safe to hand to the layout engine or renderer.
 *
 * Invalid items have already been removed and reported in `issues`, so every
 * edge in `edges` references a node in `nodes`.
 */
export interface NormalizedGraph {
  /** Valid nodes, in input order. */
  readonly nodes: readonly GraphNode[];
  /** Valid edges, in input order. */
  readonly edges: readonly GraphEdge[];
  /** Lookup of valid nodes by their ID. */
  readonly nodesById: ReadonlyMap<string, GraphNode>;
  /** Lookup of valid edges by their ID. */
  readonly edgesById: ReadonlyMap<string, GraphEdge>;
  /** All problems found while normalising the input. */
  readonly issues: readonly GraphIssue[];
}

/**
 * What changed between two normalised graphs.
 *
 * IDs are listed in a stable order: added and updated IDs follow the next
 * graph's input order, removed IDs follow the previous graph's input order.
 */
export interface GraphChanges {
  /** `true` when any node or edge was added, removed or updated. */
  changed: boolean;
  /**
   * `true` when the topology changed: a node or edge was added or removed, or
   * an edge was rewired. Label, colour and position changes do not affect it.
   *
   * The simulation can use this to decide whether to reheat. Consumers keeping
   * per-node state should key it by node ID so untouched nodes are never reset.
   */
  structureChanged: boolean;
  addedNodeIds: string[];
  removedNodeIds: string[];
  updatedNodeIds: string[];
  addedEdgeIds: string[];
  removedEdgeIds: string[];
  updatedEdgeIds: string[];
}
