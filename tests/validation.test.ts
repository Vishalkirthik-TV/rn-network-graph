import { validateGraph } from '../src';
import type { GraphEdge, GraphNode } from '../src';
import { normalizeGraph } from '../src/graph';

describe('validateGraph', () => {
  it('accepts a well-formed graph without issues', () => {
    const nodes: GraphNode[] = [{ id: 'a', label: 'A' }, { id: 'b' }];
    const edges: GraphEdge[] = [
      { id: 'e1', source: 'a', target: 'b', directed: true },
    ];

    expect(validateGraph(nodes, edges)).toEqual({ valid: true, issues: [] });
  });

  it('accepts an empty graph', () => {
    expect(validateGraph([], [])).toEqual({ valid: true, issues: [] });
  });
});

describe('normalizeGraph', () => {
  it('keeps valid items by reference and indexes them by id', () => {
    const nodes: GraphNode[] = [
      { id: 'a', label: 'A', x: 10, y: 20, radius: 24, color: '#22D3EE' },
      { id: 'b', data: { kind: 'hub' } },
    ];
    const edges: GraphEdge[] = [
      { id: 'e1', source: 'a', target: 'b', directed: true },
    ];

    const graph = normalizeGraph(nodes, edges);

    expect(graph.issues).toEqual([]);
    expect(graph.nodes).toEqual(nodes);
    expect(graph.edges).toEqual(edges);
    expect(graph.nodesById.get('a')).toBe(nodes[0]);
    expect(graph.nodesById.get('b')).toBe(nodes[1]);
    expect(graph.edgesById.get('e1')).toBe(edges[0]);
    expect(graph.nodesById.size).toBe(2);
    expect(graph.edgesById.size).toBe(1);
  });

  it('rejects node entries with missing or blank ids', () => {
    const nodes = [
      null,
      undefined,
      {},
      { id: '' },
      { id: '   ' },
      { id: 42 },
      { id: 'ok' },
    ] as unknown as GraphNode[];

    const graph = normalizeGraph(nodes, []);

    expect(graph.nodes).toEqual([{ id: 'ok' }]);
    expect(graph.issues).toHaveLength(6);
    expect(graph.issues.map((issue) => issue.code)).toEqual(
      Array.from({ length: 6 }, () => 'invalid-node-id'),
    );
    expect(graph.issues.map((issue) => issue.index)).toEqual([
      0, 1, 2, 3, 4, 5,
    ]);
    expect(graph.issues.every((issue) => issue.itemType === 'node')).toBe(true);
    expect(graph.issues.every((issue) => issue.id === undefined)).toBe(true);
  });

  it('keeps the first node when ids collide', () => {
    const nodes: GraphNode[] = [
      { id: 'a', label: 'first' },
      { id: 'b' },
      { id: 'a', label: 'second' },
    ];

    const graph = normalizeGraph(nodes, []);

    expect(graph.nodes.map((node) => node.id)).toEqual(['a', 'b']);
    expect(graph.nodesById.get('a')?.label).toBe('first');
    expect(graph.issues).toHaveLength(1);
    expect(graph.issues[0]).toMatchObject({
      code: 'duplicate-node-id',
      itemType: 'node',
      index: 2,
      id: 'a',
      message: expect.stringContaining('first at index 0'),
    });
  });

  it('still validates edges against the kept node of a duplicate id', () => {
    const nodes: GraphNode[] = [
      { id: 'a', label: 'first' },
      { id: 'a', label: 'second' },
      { id: 'b' },
    ];
    const edges: GraphEdge[] = [{ id: 'e1', source: 'a', target: 'b' }];

    const graph = normalizeGraph(nodes, edges);

    expect(graph.edges.map((edge) => edge.id)).toEqual(['e1']);
    expect(graph.issues.map((issue) => issue.code)).toEqual([
      'duplicate-node-id',
    ]);
  });

  it('rejects edge entries with missing or blank ids', () => {
    const nodes: GraphNode[] = [{ id: 'a' }, { id: 'b' }];
    const edges = [
      { source: 'a', target: 'b' },
      null,
      { id: ' ', source: 'a', target: 'b' },
      { id: 7, source: 'a', target: 'b' },
    ] as unknown as GraphEdge[];

    const graph = normalizeGraph(nodes, edges);

    expect(graph.edges).toEqual([]);
    expect(graph.issues.map((issue) => issue.code)).toEqual([
      'invalid-edge-id',
      'invalid-edge-id',
      'invalid-edge-id',
      'invalid-edge-id',
    ]);
    expect(graph.issues.map((issue) => issue.index)).toEqual([0, 1, 2, 3]);
  });

  it('rejects duplicate edge ids and keeps the first edge', () => {
    const nodes: GraphNode[] = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
    const edges: GraphEdge[] = [
      { id: 'e1', source: 'a', target: 'b' },
      { id: 'e1', source: 'b', target: 'c' },
    ];

    const graph = normalizeGraph(nodes, edges);

    expect(graph.edges).toEqual([edges[0]]);
    expect(graph.issues).toHaveLength(1);
    expect(graph.issues[0]).toMatchObject({
      code: 'duplicate-edge-id',
      itemType: 'edge',
      index: 1,
      id: 'e1',
      message: expect.stringContaining('first at index 0'),
    });
  });

  it('rejects edges whose endpoints do not resolve to a node', () => {
    const nodes: GraphNode[] = [{ id: 'a' }, { id: 'b' }];
    const edges = [
      { id: 'e1', source: 'a', target: 'missing' },
      { id: 'e2', source: 'ghost', target: 'phantom' },
      { id: 'e3', source: 'a', target: 'b' },
      { id: 'e4', source: 123, target: 'a' },
      { id: 'e5', source: 'a', target: null },
    ] as unknown as GraphEdge[];

    const graph = normalizeGraph(nodes, edges);

    expect(graph.edges.map((edge) => edge.id)).toEqual(['e3']);
    expect(graph.issues).toHaveLength(5);
    expect(graph.issues[0]).toMatchObject({
      code: 'unknown-edge-endpoint',
      itemType: 'edge',
      index: 0,
      id: 'e1',
      endpoint: 'target',
      nodeId: 'missing',
      message: expect.stringContaining('missing'),
    });
    expect(graph.issues[1]).toMatchObject({
      index: 1,
      id: 'e2',
      endpoint: 'source',
      nodeId: 'ghost',
    });
    expect(graph.issues[2]).toMatchObject({
      index: 1,
      id: 'e2',
      endpoint: 'target',
      nodeId: 'phantom',
    });
    expect(graph.issues[3]).toMatchObject({
      index: 3,
      id: 'e4',
      endpoint: 'source',
    });
    expect(graph.issues[3]?.nodeId).toBeUndefined();
    expect(graph.issues[3]?.message).toContain('invalid source');
    expect(graph.issues[4]).toMatchObject({
      index: 4,
      id: 'e5',
      endpoint: 'target',
    });
    expect(graph.issues[4]?.nodeId).toBeUndefined();
    expect(graph.issues[4]?.message).toContain('invalid target');
  });

  it('rejects self-loops', () => {
    const nodes: GraphNode[] = [{ id: 'a' }, { id: 'b' }];
    const edges: GraphEdge[] = [
      { id: 'e1', source: 'a', target: 'a' },
      { id: 'e2', source: 'a', target: 'b' },
      { id: 'e3', source: 'b', target: 'b' },
    ];

    const graph = normalizeGraph(nodes, edges);

    expect(graph.edges.map((edge) => edge.id)).toEqual(['e2']);
    expect(graph.issues).toHaveLength(2);
    expect(graph.issues[0]).toMatchObject({
      code: 'self-loop',
      itemType: 'edge',
      index: 0,
      id: 'e1',
      nodeId: 'a',
    });
    expect(graph.issues[1]).toMatchObject({
      code: 'self-loop',
      itemType: 'edge',
      index: 2,
      id: 'e3',
      nodeId: 'b',
    });
  });

  it('reserves an edge id for its first occurrence even if that edge is dropped', () => {
    const nodes: GraphNode[] = [{ id: 'a' }];
    const edges: GraphEdge[] = [
      { id: 'e1', source: 'a', target: 'missing' },
      { id: 'e1', source: 'a', target: 'a' },
    ];

    const graph = normalizeGraph(nodes, edges);

    expect(graph.edges).toEqual([]);
    expect(graph.issues.map((issue) => issue.code)).toEqual([
      'unknown-edge-endpoint',
      'duplicate-edge-id',
    ]);
  });

  it('never mutates its inputs', () => {
    const nodes = Object.freeze([
      Object.freeze({ id: 'a', label: 'A' }),
      Object.freeze({ id: 'b', label: 'B' }),
    ]);
    const edges = Object.freeze([
      Object.freeze({ id: 'e1', source: 'a', target: 'b' }),
      Object.freeze({ id: 'e1', source: 'b', target: 'a' }),
    ]);
    const nodesSnapshot = JSON.stringify(nodes);
    const edgesSnapshot = JSON.stringify(edges);

    expect(() => normalizeGraph(nodes, edges)).not.toThrow();
    expect(JSON.stringify(nodes)).toBe(nodesSnapshot);
    expect(JSON.stringify(edges)).toBe(edgesSnapshot);
  });
});
