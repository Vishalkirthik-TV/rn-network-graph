import type { GraphEdge, GraphNode } from '../types';
import type { GraphChanges, NormalizedGraph } from './types';

function areNodesEqual(a: GraphNode, b: GraphNode): boolean {
  return (
    a.label === b.label &&
    Object.is(a.x, b.x) &&
    Object.is(a.y, b.y) &&
    Object.is(a.radius, b.radius) &&
    a.color === b.color &&
    Object.is(a.data, b.data)
  );
}

function areEdgesEqual(a: GraphEdge, b: GraphEdge): boolean {
  return (
    a.source === b.source &&
    a.target === b.target &&
    a.label === b.label &&
    a.color === b.color &&
    Boolean(a.directed) === Boolean(b.directed)
  );
}

/**
 * Compares two normalised graphs and reports what changed.
 *
 * Comparison is by ID first, then by field: re-ordering arrays or re-creating
 * objects with the same values is not a change. `data` is compared by
 * reference, like React props, so a new object in `data` counts as an update.
 *
 * Callers keep their own per-node state (for example simulation positions)
 * keyed by node ID and apply this diff instead of rebuilding from scratch.
 */
export function diffGraph(
  previous: NormalizedGraph,
  next: NormalizedGraph,
): GraphChanges {
  const addedNodeIds: string[] = [];
  const removedNodeIds: string[] = [];
  const updatedNodeIds: string[] = [];

  for (const node of next.nodes) {
    const previousNode = previous.nodesById.get(node.id);
    if (previousNode === undefined) {
      addedNodeIds.push(node.id);
    } else if (!areNodesEqual(previousNode, node)) {
      updatedNodeIds.push(node.id);
    }
  }

  for (const node of previous.nodes) {
    if (!next.nodesById.has(node.id)) {
      removedNodeIds.push(node.id);
    }
  }

  const addedEdgeIds: string[] = [];
  const removedEdgeIds: string[] = [];
  const updatedEdgeIds: string[] = [];
  let edgesRewired = false;

  for (const edge of next.edges) {
    const previousEdge = previous.edgesById.get(edge.id);
    if (previousEdge === undefined) {
      addedEdgeIds.push(edge.id);
    } else if (!areEdgesEqual(previousEdge, edge)) {
      updatedEdgeIds.push(edge.id);
      if (
        previousEdge.source !== edge.source ||
        previousEdge.target !== edge.target
      ) {
        edgesRewired = true;
      }
    }
  }

  for (const edge of previous.edges) {
    if (!next.edgesById.has(edge.id)) {
      removedEdgeIds.push(edge.id);
    }
  }

  const structureChanged =
    addedNodeIds.length > 0 ||
    removedNodeIds.length > 0 ||
    addedEdgeIds.length > 0 ||
    removedEdgeIds.length > 0 ||
    edgesRewired;

  const changed =
    structureChanged ||
    updatedNodeIds.length > 0 ||
    updatedEdgeIds.length > 0;

  return {
    changed,
    structureChanged,
    addedNodeIds,
    removedNodeIds,
    updatedNodeIds,
    addedEdgeIds,
    removedEdgeIds,
    updatedEdgeIds,
  };
}
