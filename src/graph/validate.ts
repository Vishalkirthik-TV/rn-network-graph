import type { GraphEdge, GraphNode } from '../types';
import type {
  GraphIssue,
  GraphValidationResult,
  NormalizedGraph,
} from './types';

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function resolveEndpoint(
  value: unknown,
  endpoint: 'source' | 'target',
  edgeId: string,
  index: number,
  nodesById: ReadonlyMap<string, GraphNode>,
  issues: GraphIssue[],
): string | undefined {
  if (isNonEmptyString(value) && nodesById.has(value)) {
    return value;
  }

  const nodeId = isNonEmptyString(value) ? value : undefined;
  issues.push({
    code: 'unknown-edge-endpoint',
    itemType: 'edge',
    index,
    id: edgeId,
    endpoint,
    ...(nodeId !== undefined ? { nodeId } : {}),
    message:
      nodeId !== undefined
        ? `Edge "${edgeId}" references unknown node "${nodeId}" as its ${endpoint}.`
        : `Edge "${edgeId}" has an invalid ${endpoint}; expected the id of an existing node.`,
  });
  return undefined;
}

/**
 * Validates raw graph input and returns a clean graph plus a list of issues.
 *
 * The first valid occurrence of an ID wins: later duplicates are reported and
 * ignored. Edges are dropped when their ID is invalid or duplicated, when an
 * endpoint does not resolve to a kept node, or when they are self-loops.
 *
 * The input arrays and items are never mutated, and valid items are kept by
 * reference.
 */
export function normalizeGraph(
  nodes: readonly GraphNode[],
  edges: readonly GraphEdge[],
): NormalizedGraph {
  const normalizedNodes: GraphNode[] = [];
  const normalizedEdges: GraphEdge[] = [];
  const nodesById = new Map<string, GraphNode>();
  const edgesById = new Map<string, GraphEdge>();
  const nodeFirstIndex = new Map<string, number>();
  const edgeFirstIndex = new Map<string, number>();
  const issues: GraphIssue[] = [];

  for (let index = 0; index < nodes.length; index += 1) {
    const raw: unknown = nodes[index];

    if (!isRecord(raw) || !isNonEmptyString(raw.id)) {
      issues.push({
        code: 'invalid-node-id',
        itemType: 'node',
        index,
        message: `Node at index ${index} must be an object with a non-empty string id.`,
      });
      continue;
    }

    const id = raw.id;
    const firstIndex = nodeFirstIndex.get(id);
    if (firstIndex !== undefined) {
      issues.push({
        code: 'duplicate-node-id',
        itemType: 'node',
        index,
        id,
        message: `Node id "${id}" is used more than once (first at index ${firstIndex}, duplicate at index ${index}). The duplicate is ignored.`,
      });
      continue;
    }

    const node = raw as unknown as GraphNode;
    nodeFirstIndex.set(id, index);
    nodesById.set(id, node);
    normalizedNodes.push(node);
  }

  for (let index = 0; index < edges.length; index += 1) {
    const raw: unknown = edges[index];

    if (!isRecord(raw) || !isNonEmptyString(raw.id)) {
      issues.push({
        code: 'invalid-edge-id',
        itemType: 'edge',
        index,
        message: `Edge at index ${index} must be an object with a non-empty string id.`,
      });
      continue;
    }

    const id = raw.id;
    const firstIndex = edgeFirstIndex.get(id);
    if (firstIndex !== undefined) {
      issues.push({
        code: 'duplicate-edge-id',
        itemType: 'edge',
        index,
        id,
        message: `Edge id "${id}" is used more than once (first at index ${firstIndex}, duplicate at index ${index}). The duplicate is ignored.`,
      });
      continue;
    }

    // Reserve the ID for the first edge that declares it, even if that edge is
    // later dropped for a bad endpoint, so duplicate detection is predictable.
    edgeFirstIndex.set(id, index);

    const source = resolveEndpoint(
      raw.source,
      'source',
      id,
      index,
      nodesById,
      issues,
    );
    const target = resolveEndpoint(
      raw.target,
      'target',
      id,
      index,
      nodesById,
      issues,
    );

    if (source === undefined || target === undefined) {
      continue;
    }

    if (source === target) {
      issues.push({
        code: 'self-loop',
        itemType: 'edge',
        index,
        id,
        nodeId: source,
        message: `Edge "${id}" connects node "${source}" to itself. Self-loops are not supported and the edge is ignored.`,
      });
      continue;
    }

    const edge = raw as unknown as GraphEdge;
    edgesById.set(id, edge);
    normalizedEdges.push(edge);
  }

  return {
    nodes: normalizedNodes,
    edges: normalizedEdges,
    nodesById,
    edgesById,
    issues,
  };
}

/**
 * Checks graph data without throwing.
 *
 * Clean input produces `{ valid: true, issues: [] }`. When something is wrong
 * the result lists every issue found, each with a machine-readable code, the
 * input index, and a message. The library applies the same rules internally
 * and skips rejected items when rendering, so calling this is optional.
 */
export function validateGraph(
  nodes: readonly GraphNode[],
  edges: readonly GraphEdge[],
): GraphValidationResult {
  const { issues } = normalizeGraph(nodes, edges);
  return { valid: issues.length === 0, issues };
}
