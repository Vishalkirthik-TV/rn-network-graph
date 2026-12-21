import * as publicApi from '../src';
import type { GraphEdge, GraphNode } from '../src';

describe('package entry point', () => {
  it('loads the public module', () => {
    expect(publicApi).toBeDefined();
  });

  it('accepts the documented node and edge shapes', () => {
    const nodes: GraphNode[] = [
      { id: 'a', label: 'Node A', x: 100, y: 80, radius: 24, color: '#5eead4' },
      { id: 'b', label: 'Node B', data: { kind: 'custom' } },
    ];

    const edges: GraphEdge[] = [
      { id: 'a-b', source: 'a', target: 'b', directed: true },
    ];

    expect(nodes).toHaveLength(2);
    expect(edges[0]?.source).toBe('a');
    expect(edges[0]?.target).toBe('b');
  });
});
