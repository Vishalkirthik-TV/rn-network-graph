import type { GraphEdge, GraphNode } from '../src';
import { diffGraph, normalizeGraph } from '../src/graph';

const a: GraphNode = { id: 'a', label: 'A', x: 0, y: 0 };
const b: GraphNode = { id: 'b', label: 'B', x: 10, y: 10 };
const c: GraphNode = { id: 'c', label: 'C', x: 20, y: 20 };

const ab: GraphEdge = { id: 'e1', source: 'a', target: 'b' };
const bc: GraphEdge = { id: 'e2', source: 'b', target: 'c' };

const noChanges = {
  changed: false,
  structureChanged: false,
  addedNodeIds: [],
  removedNodeIds: [],
  updatedNodeIds: [],
  addedEdgeIds: [],
  removedEdgeIds: [],
  updatedEdgeIds: [],
};

describe('diffGraph', () => {
  it('reports no changes for re-created objects in a different order', () => {
    const previous = normalizeGraph([a, b], [ab]);
    const next = normalizeGraph([{ ...b }, { ...a }], [{ ...ab }]);

    expect(diffGraph(previous, next)).toEqual(noChanges);
  });

  it('reports node field changes without marking the structure as changed', () => {
    const previous = normalizeGraph([a, b], [ab]);
    const next = normalizeGraph(
      [{ ...a, label: 'Alpha', x: 42, color: '#F87171' }, b],
      [ab],
    );

    expect(diffGraph(previous, next)).toEqual({
      ...noChanges,
      changed: true,
      updatedNodeIds: ['a'],
    });
  });

  it('compares node data by reference', () => {
    const data = { count: 1 };
    const previous = normalizeGraph([{ ...a, data }], []);

    const sameReference = diffGraph(
      previous,
      normalizeGraph([{ ...a, data }], []),
    );
    expect(sameReference).toEqual(noChanges);

    const newReference = diffGraph(
      previous,
      normalizeGraph([{ ...a, data: { count: 1 } }], []),
    );
    expect(newReference).toMatchObject({
      changed: true,
      structureChanged: false,
      updatedNodeIds: ['a'],
    });
  });

  it('reports added, removed and updated items across a mixed update', () => {
    const previous = normalizeGraph([a, b], [ab]);
    const next = normalizeGraph([b, c], [bc]);

    expect(diffGraph(previous, next)).toEqual({
      ...noChanges,
      changed: true,
      structureChanged: true,
      addedNodeIds: ['c'],
      removedNodeIds: ['a'],
      addedEdgeIds: ['e2'],
      removedEdgeIds: ['e1'],
    });
  });

  it('treats edge restyling as an update and rewiring as a structural change', () => {
    const previous = normalizeGraph([a, b, c], [ab]);

    const restyled = diffGraph(
      previous,
      normalizeGraph(
        [a, b, c],
        [{ ...ab, label: 'link', color: '#fff', directed: true }],
      ),
    );
    expect(restyled).toEqual({
      ...noChanges,
      changed: true,
      updatedEdgeIds: ['e1'],
    });

    const rewired = diffGraph(
      previous,
      normalizeGraph([a, b, c], [{ ...ab, target: 'c' }]),
    );
    expect(rewired).toEqual({
      ...noChanges,
      changed: true,
      structureChanged: true,
      updatedEdgeIds: ['e1'],
    });
  });

  it('treats an explicit directed: false the same as an omitted directed', () => {
    const previous = normalizeGraph([a, b], [ab]);
    const next = normalizeGraph([a, b], [{ ...ab, directed: false }]);

    expect(diffGraph(previous, next)).toEqual(noChanges);
  });

  it('drops edges to removed nodes and reports them as removed', () => {
    const previous = normalizeGraph([a, b], [ab]);
    const next = normalizeGraph([a], [ab]);

    expect(next.edges).toEqual([]);
    expect(next.issues).toHaveLength(1);
    expect(next.issues[0]).toMatchObject({
      code: 'unknown-edge-endpoint',
      index: 0,
      id: 'e1',
      endpoint: 'target',
      nodeId: 'b',
    });

    expect(diffGraph(previous, next)).toEqual({
      ...noChanges,
      changed: true,
      structureChanged: true,
      removedNodeIds: ['b'],
      removedEdgeIds: ['e1'],
    });
  });

  it('ignores the order of edges when diffing', () => {
    const previous = normalizeGraph([a, b, c], [ab, bc]);
    const next = normalizeGraph([a, b, c], [{ ...bc }, { ...ab }]);

    expect(diffGraph(previous, next)).toEqual(noChanges);
  });
});
