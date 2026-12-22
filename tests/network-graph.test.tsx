import { act } from 'react';
import TestRenderer from 'react-test-renderer';
import { View } from 'react-native';
import { ForceSimulation, NetworkGraph } from '../src';
import type {
  ForceConfig,
  GraphEdge,
  GraphNode,
  NetworkGraphProps,
  NodeRenderInfo,
} from '../src';

type MockRaf = (callback: (time: number) => void) => number;
type MockCancelRaf = (handle: number) => void;

const globalScope = globalThis as unknown as {
  requestAnimationFrame?: MockRaf;
  cancelAnimationFrame?: MockCancelRaf;
  IS_REACT_ACT_ENVIRONMENT?: boolean;
};

globalScope.IS_REACT_ACT_ENVIRONMENT = true;

interface JsonNode {
  type: string;
  props: Record<string, any>;
  children: Array<JsonNode | string> | null;
}

let rafCallbacks = new Map<number, (time: number) => void>();
let nextRafId = 1;
const originalRaf = globalScope.requestAnimationFrame;
const originalCancelRaf = globalScope.cancelAnimationFrame;

beforeEach(() => {
  rafCallbacks = new Map();
  nextRafId = 1;
  globalScope.requestAnimationFrame = (callback) => {
    const id = nextRafId;
    nextRafId += 1;
    rafCallbacks.set(id, callback);
    return id;
  };
  globalScope.cancelAnimationFrame = (id) => {
    rafCallbacks.delete(id);
  };
});

afterEach(() => {
  globalScope.requestAnimationFrame = originalRaf;
  globalScope.cancelAnimationFrame = originalCancelRaf;
});

function renderGraph(props: NetworkGraphProps): TestRenderer.ReactTestRenderer {
  let renderer!: TestRenderer.ReactTestRenderer;
  act(() => {
    renderer = TestRenderer.create(<NetworkGraph {...props} />);
  });
  return renderer;
}

function updateGraph(
  renderer: TestRenderer.ReactTestRenderer,
  props: NetworkGraphProps,
): void {
  act(() => {
    renderer.update(<NetworkGraph {...props} />);
  });
}

function asJson(renderer: TestRenderer.ReactTestRenderer): JsonNode {
  const tree = renderer.toJSON();
  if (tree === null || Array.isArray(tree)) {
    throw new Error('Expected NetworkGraph to render a single root node');
  }
  return tree as unknown as JsonNode;
}

function byType(root: JsonNode, type: string): JsonNode[] {
  const found: JsonNode[] = [];
  const visit = (node: JsonNode | string): void => {
    if (typeof node === 'string') {
      return;
    }
    if (node.type === type) {
      found.push(node);
    }
    for (const child of node.children ?? []) {
      visit(child);
    }
  };
  visit(root);
  return found;
}

function textOf(node: JsonNode): string {
  return (node.children ?? [])
    .filter((child): child is string => typeof child === 'string')
    .join('');
}

interface LineSegment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  strokeWidth: number;
  stroke: string;
}

/**
 * Every edge line is drawn as an `M x1 y1 L x2 y2` command inside a batched
 * `<Path>`; this extracts each segment along with the drawing props of the
 * path it belongs to.
 */
function edgeLineSegments(root: JsonNode): LineSegment[] {
  const segments: LineSegment[] = [];
  for (const path of byType(root, 'Path')) {
    if (path.props.fill !== 'none' || typeof path.props.d !== 'string') {
      continue;
    }
    const pattern =
      /M (-?\d+(?:\.\d+)?) (-?\d+(?:\.\d+)?) L (-?\d+(?:\.\d+)?) (-?\d+(?:\.\d+)?)/g;
    let match: RegExpExecArray | null;
    while ((match = pattern.exec(path.props.d)) !== null) {
      segments.push({
        x1: Number(match[1]),
        y1: Number(match[2]),
        x2: Number(match[3]),
        y2: Number(match[4]),
        strokeWidth: path.props.strokeWidth,
        stroke: path.props.stroke,
      });
    }
  }
  return segments;
}

function linePaths(root: JsonNode): JsonNode[] {
  return byType(root, 'Path').filter(
    (path) => path.props.fill === 'none' && typeof path.props.d === 'string',
  );
}

function arrowPaths(root: JsonNode): JsonNode[] {
  return byType(root, 'Path').filter(
    (path) => path.props.fill !== 'none' && typeof path.props.d === 'string',
  );
}

function flattenStyle(style: unknown): Record<string, any> {
  if (Array.isArray(style)) {
    const result: Record<string, any> = {};
    for (const entry of style.flat(Infinity)) {
      if (entry) {
        Object.assign(result, flattenStyle(entry));
      }
    }
    return result;
  }
  if (style && typeof style === 'object') {
    return style as Record<string, any>;
  }
  return {};
}

/** Reads the translation component from a flattenStyle'd transform list. */
function positionOf(style: Record<string, any>): { x: number; y: number } {
  let x = 0;
  let y = 0;
  const transform = style.transform;
  if (Array.isArray(transform)) {
    for (const entry of transform) {
      if (entry && typeof entry === 'object') {
        if (typeof entry.translateX === 'number') {
          x += entry.translateX;
        }
        if (typeof entry.translateY === 'number') {
          y += entry.translateY;
        }
      }
    }
  }
  return { x, y };
}

function dotStyle(
  renderer: TestRenderer.ReactTestRenderer,
  testID: string,
  id: string,
): Record<string, any> | undefined {
  const root = asJson(renderer);
  const dot = byType(root, 'View').find(
    (node) => node.props.testID === `${testID}-node-${id}`,
  );
  return dot === undefined ? undefined : flattenStyle(dot.props.style);
}

function snapshotPositions(
  renderer: TestRenderer.ReactTestRenderer,
  testID: string,
): Record<string, { left: number; top: number }> {
  const root = asJson(renderer);
  const prefix = `${testID}-node-`;
  const positions: Record<string, { left: number; top: number }> = {};
  for (const node of byType(root, 'View')) {
    const id = node.props.testID;
    if (typeof id === 'string' && id.startsWith(prefix)) {
      const position = positionOf(flattenStyle(node.props.style));
      positions[id.slice(prefix.length)] = {
        left: position.x,
        top: position.y,
      };
    }
  }
  return positions;
}

function expectPositions(
  renderer: TestRenderer.ReactTestRenderer,
  testID: string,
  expected: readonly { id: string; x: number; y: number; radius: number }[],
): void {
  for (const node of expected) {
    const style = dotStyle(renderer, testID, node.id);
    expect(style).toBeDefined();
    const position = positionOf(style!);
    expect(position.x + node.radius).toBeCloseTo(node.x, 6);
    expect(position.y + node.radius).toBeCloseTo(node.y, 6);
  }
}

function pendingFrames(): number {
  return rafCallbacks.size;
}

function flushFrame(): void {
  const callbacks = Array.from(rafCallbacks.values());
  rafCallbacks.clear();
  act(() => {
    for (const callback of callbacks) {
      callback(16);
    }
  });
}

function flushAllFrames(limit = 1000): number {
  let frames = 0;
  while (rafCallbacks.size > 0) {
    if (frames >= limit) {
      throw new Error('Animation did not settle within the frame limit');
    }
    flushFrame();
    frames += 1;
  }
  return frames;
}

const basicNodes: GraphNode[] = [
  { id: 'a', label: 'Alpha', radius: 8, color: '#FF0000' },
  { id: 'b', label: 'Beta' },
  { id: 'c' },
];

const basicEdges: GraphEdge[] = [
  { id: 'e1', source: 'a', target: 'b' },
  {
    id: 'e2',
    source: 'b',
    target: 'c',
    directed: true,
    label: 'uses',
    color: '#00FF00',
  },
];

describe('NetworkGraph rendering', () => {
  it('renders the canvas, SVG edges, node dots and labels', () => {
    const renderer = renderGraph({
      nodes: basicNodes,
      edges: basicEdges,
      width: 360,
      height: 480,
      animate: false,
      testID: 'graph',
    });
    const root = asJson(renderer);

    expect(root.type).toBe('View');
    expect(root.props.testID).toBe('graph');
    expect(root.props.onLayout).toBeUndefined();

    const containerStyle = flattenStyle(root.props.style);
    expect(containerStyle).toMatchObject({
      position: 'relative',
      overflow: 'hidden',
      backgroundColor: '#0F141C',
      width: 360,
      height: 480,
    });

    const svgs = byType(root, 'Svg');
    expect(svgs).toHaveLength(1);
    expect(svgs[0]!.props).toMatchObject({ width: 360, height: 480 });
    expect(svgs[0]!.props.pointerEvents).toBe('none');
    expect(flattenStyle(svgs[0]!.props.style)).toMatchObject({
      position: 'absolute',
      left: 0,
      top: 0,
    });

    const lines = linePaths(root);
    expect(lines).toHaveLength(2);
    expect(lines[0]!.props).toMatchObject({
      stroke: '#7C8DA6',
      strokeOpacity: 0.36,
      strokeWidth: 1.25,
      strokeLinecap: 'round',
    });
    expect(lines[1]!.props.stroke).toBe('#00FF00');
    const segments = edgeLineSegments(root);
    expect(segments).toHaveLength(2);
    for (const key of ['x1', 'y1', 'x2', 'y2'] as const) {
      expect(typeof segments[0]![key]).toBe('number');
      expect(Number.isFinite(segments[0]![key])).toBe(true);
    }

    const arrows = arrowPaths(root);
    expect(arrows).toHaveLength(1);
    expect(arrows[0]!.props).toMatchObject({
      fill: '#00FF00',
      fillOpacity: 0.36,
    });
    expect(arrows[0]!.props.d).toMatch(/^M .+ L .+ L .+ Z$/);

    const edgePills = byType(root, 'Rect');
    expect(edgePills).toHaveLength(1);
    expect(edgePills[0]!.props).toMatchObject({
      rx: 4,
      fill: '#0F141C',
      fillOpacity: 0.82,
    });
    expect(edgePills[0]!.props.width).toBeGreaterThan(0);
    const edgeLabels = byType(root, 'SvgText');
    expect(edgeLabels).toHaveLength(1);
    expect(textOf(edgeLabels[0]!)).toBe('uses');
    expect(edgeLabels[0]!.props).toMatchObject({
      fill: '#B6C2D2',
      fontSize: 10,
      fontWeight: '600',
      textAnchor: 'middle',
    });

    const dotA = dotStyle(renderer, 'graph', 'a')!;
    expect(dotA).toMatchObject({
      width: 16,
      height: 16,
      borderRadius: 8,
      backgroundColor: '#FF0000',
    });
    const dotB = dotStyle(renderer, 'graph', 'b')!;
    expect(dotB).toMatchObject({
      width: 12,
      height: 12,
      borderRadius: 6,
      backgroundColor: '#7DD3FC',
    });
    expect(dotStyle(renderer, 'graph', 'c')).toBeDefined();

    const dots = byType(root, 'View').filter((node) =>
      String(node.props.testID ?? '').startsWith('graph-node-'),
    );
    expect(dots).toHaveLength(3);
    for (const dot of dots) {
      expect(dot.props).toMatchObject({
        accessible: true,
        accessibilityRole: 'image',
        pointerEvents: 'none',
      });
      expect(typeof dot.props.accessibilityLabel).toBe('string');
    }
    expect(
      dots.find((dot) => dot.props.testID === 'graph-node-a')!.props
        .accessibilityLabel,
    ).toBe('Alpha node');

    const nodeLabels = byType(root, 'Text');
    expect(nodeLabels.map(textOf)).toEqual(['Alpha', 'Beta', 'c']);
    for (const label of nodeLabels) {
      const style = flattenStyle(label.props.style);
      expect(style).toMatchObject({
        position: 'absolute',
        color: '#D7E1EE',
        fontSize: 11,
        fontWeight: '500',
      });
      const position = positionOf(style);
      expect(position.x).toBeGreaterThanOrEqual(0);
      expect(style.width).toBeGreaterThan(0);
      expect(label.props).toMatchObject({
        numberOfLines: 1,
        ellipsizeMode: 'tail',
        accessible: false,
      });
    }

    expect(pendingFrames()).toBe(0);
  });

  it('applies theme and style overrides', () => {
    const renderer = renderGraph({
      nodes: basicNodes,
      edges: basicEdges,
      width: 300,
      height: 400,
      animate: false,
      testID: 'themed',
      theme: {
        background: '#000000',
        node: '#112233',
        label: '#FFFFFF',
        edge: '#445566',
        edgeLabel: '#ABCDEF',
        edgeOpacity: 0.5,
        edgeWidth: 2,
        labelFontSize: 13,
        edgeLabelFontSize: 12,
      },
      style: { borderRadius: 20, borderWidth: 1, margin: 4 },
    });
    const root = asJson(renderer);

    expect(flattenStyle(root.props.style)).toMatchObject({
      backgroundColor: '#000000',
      borderRadius: 20,
      borderWidth: 1,
      margin: 4,
    });
    expect(dotStyle(renderer, 'themed', 'b')).toMatchObject({
      backgroundColor: '#112233',
    });
    expect(dotStyle(renderer, 'themed', 'a')).toMatchObject({
      backgroundColor: '#FF0000',
    });

    const lines = linePaths(root);
    expect(lines[0]!.props).toMatchObject({
      stroke: '#445566',
      strokeOpacity: 0.5,
      strokeWidth: 2,
    });
    expect(lines[1]!.props.stroke).toBe('#00FF00');

    const edgeLabels = byType(root, 'SvgText');
    expect(edgeLabels[0]!.props).toMatchObject({
      fill: '#ABCDEF',
      fontSize: 12,
    });
    expect(byType(root, 'Rect')[0]!.props.fill).toBe('#000000');

    for (const label of byType(root, 'Text')) {
      expect(flattenStyle(label.props.style)).toMatchObject({
        color: '#FFFFFF',
        fontSize: 13,
      });
    }
  });

  it('renders a named theme preset', () => {
    const renderer = renderGraph({
      nodes: basicNodes,
      edges: basicEdges,
      width: 300,
      height: 400,
      animate: false,
      theme: 'light',
      testID: 'light',
    });
    const root = asJson(renderer);

    expect(flattenStyle(root.props.style)).toMatchObject({
      backgroundColor: '#F8FAFC',
    });
    expect(dotStyle(renderer, 'light', 'b')).toMatchObject({
      backgroundColor: '#2563EB',
    });
    expect(linePaths(root)[0]!.props.stroke).toBe('#64748B');
    for (const label of byType(root, 'Text')) {
      expect(flattenStyle(label.props.style).color).toBe('#1E293B');
    }
  });

  it('replaces node bodies with renderNode and passes screen-space info', () => {
    const infos = new Map<string, NodeRenderInfo>();
    const renderer = renderGraph({
      nodes: basicNodes,
      edges: basicEdges,
      width: 360,
      height: 480,
      animate: false,
      testID: 'custom',
      renderNode: (node, info) => {
        infos.set(node.id, info);
        return <View testID={`badge-${node.id}`} />;
      },
    });
    const root = asJson(renderer);

    expect([...infos.keys()].sort()).toEqual(['a', 'b', 'c']);
    const style = dotStyle(renderer, 'custom', 'a')!;
    const position = positionOf(style);
    const info = infos.get('a')!;
    expect(info.radius).toBe(8);
    expect(info.scale).toBe(1);
    expect(info.pinned).toBe(false);
    expect(info.x).toBeCloseTo(position.x + 8, 9);
    expect(info.y).toBeCloseTo(position.y + 8, 9);

    // The custom body replaces the default fill but keeps the hit box.
    expect(style.backgroundColor).toBeUndefined();
    expect(style).toMatchObject({
      width: 16,
      height: 16,
      alignItems: 'center',
      justifyContent: 'center',
    });

    const badges = byType(root, 'View')
      .map((node) => node.props.testID)
      .filter((id): id is string => String(id ?? '').startsWith('badge-'));
    expect(badges.sort()).toEqual(['badge-a', 'badge-b', 'badge-c']);

    // Labels are still drawn beside custom nodes.
    expect(byType(root, 'Text').map(textOf)).toEqual(['Alpha', 'Beta', 'c']);
  });

  it('applies a native layer transform only in transform viewport mode', () => {
    const projected = renderGraph({
      nodes: basicNodes,
      edges: basicEdges,
      width: 300,
      height: 400,
      animate: false,
      testID: 'mode',
    });
    expect(
      byType(asJson(projected), 'View').some(
        (node) => node.props.testID === 'mode-node-layer',
      ),
    ).toBe(false);

    const transformed = renderGraph({
      nodes: basicNodes,
      edges: basicEdges,
      width: 300,
      height: 400,
      animate: false,
      viewportMode: 'transform',
      testID: 'mode',
    });
    const layer = byType(asJson(transformed), 'View').find(
      (node) => node.props.testID === 'mode-node-layer',
    )!;
    expect(layer.props).toMatchObject({
      renderToHardwareTextureAndroid: true,
      shouldRasterizeIOS: true,
    });
    expect(flattenStyle(layer.props.style).transform).toEqual([
      { translateX: 0 },
      { translateY: 0 },
      { scale: 1 },
    ]);
    // Dots keep graph coordinates inside the layer.
    expect(dotStyle(transformed, 'mode', 'a')).toMatchObject({
      width: 16,
      height: 16,
    });
  });

  it('skips invalid nodes and edges and falls back to node ids as labels', () => {    const messyNodes = [
      { id: 'a', label: 'A' },
      { id: 'b' },
      { id: 'a', label: 'Duplicate' },
      { id: '', label: 'Missing id' },
    ] as GraphNode[];
    const messyEdges = [
      { id: 'e1', source: 'a', target: 'b' },
      { id: 'e2', source: 'a', target: 'missing' },
      { id: 'e3', source: 'b', target: 'b' },
      { id: 'e1', source: 'b', target: 'a' },
    ] as GraphEdge[];

    const renderer = renderGraph({
      nodes: messyNodes,
      edges: messyEdges,
      width: 300,
      height: 300,
      animate: false,
      testID: 'messy',
    });
    const root = asJson(renderer);
    const dots = byType(root, 'View').filter((node) =>
      String(node.props.testID ?? '').startsWith('messy-node-'),
    );

    expect(dots.map((dot) => dot.props.testID)).toEqual([
      'messy-node-a',
      'messy-node-b',
    ]);
    expect(edgeLineSegments(root)).toHaveLength(1);
    expect(byType(root, 'Text').map(textOf)).toEqual(['A', 'b']);
  });

  it('hides node and edge labels when disabled', () => {
    const renderer = renderGraph({
      nodes: basicNodes,
      edges: basicEdges,
      width: 300,
      height: 300,
      animate: false,
      showLabels: false,
      showEdgeLabels: false,
    });
    const root = asJson(renderer);

    expect(edgeLineSegments(root)).toHaveLength(2);
    expect(byType(root, 'Text')).toHaveLength(0);
    expect(byType(root, 'SvgText')).toHaveLength(0);
    expect(byType(root, 'Rect')).toHaveLength(0);
  });

  it('jumps straight to the settled layout when animate is false', () => {
    const nodes: GraphNode[] = [
      { id: 'a', label: 'A' },
      { id: 'b', label: 'B' },
      { id: 'c', label: 'C' },
    ];
    const edges: GraphEdge[] = [
      { id: 'e1', source: 'a', target: 'b' },
      { id: 'e2', source: 'b', target: 'c' },
    ];
    const direct = new ForceSimulation({ nodes, edges, width: 300, height: 400 });
    direct.tick(1000);
    expect(direct.active).toBe(false);

    const renderer = renderGraph({
      nodes,
      edges,
      width: 300,
      height: 400,
      animate: false,
      testID: 'static',
    });

    expect(pendingFrames()).toBe(0);
    expectPositions(renderer, 'static', direct.nodes);
  });
});

describe('NetworkGraph animation', () => {
  const nodes: GraphNode[] = [
    { id: 'a', label: 'A' },
    { id: 'b', label: 'B' },
    { id: 'c', label: 'C' },
  ];
  const edges: GraphEdge[] = [
    { id: 'e1', source: 'a', target: 'b' },
    { id: 'e2', source: 'b', target: 'c' },
  ];
  const config: Partial<ForceConfig> = { alphaDecay: 0.5 };

  it('animates frame by frame until the simulation settles', () => {
    const direct = new ForceSimulation({
      nodes,
      edges,
      width: 300,
      height: 400,
      config,
    });
    const renderer = renderGraph({
      nodes,
      edges,
      width: 300,
      height: 400,
      config,
      testID: 'anim',
    });

    expect(pendingFrames()).toBe(1);
    expectPositions(renderer, 'anim', direct.nodes);

    let frames = 0;
    while (pendingFrames() > 0) {
      expect(frames).toBeLessThan(50);
      flushFrame();
      frames += 1;
      direct.tick();
      expectPositions(renderer, 'anim', direct.nodes);
    }

    expect(frames).toBe(10);
    expect(direct.active).toBe(false);
    const settled = snapshotPositions(renderer, 'anim');
    flushFrame();
    expect(snapshotPositions(renderer, 'anim')).toEqual(settled);
  });

  it('cancels the pending frame when unmounted', () => {
    const renderer = renderGraph({
      nodes,
      edges,
      width: 300,
      height: 400,
      testID: 'unmount',
    });

    expect(pendingFrames()).toBe(1);
    act(() => {
      renderer.unmount();
    });
    expect(pendingFrames()).toBe(0);
  });

  it('settles synchronously when animate switches from true to false', () => {
    const renderer = renderGraph({
      nodes,
      edges,
      width: 300,
      height: 400,
      config,
      testID: 'toggle',
    });
    expect(pendingFrames()).toBe(1);

    updateGraph(renderer, {
      nodes,
      edges,
      width: 300,
      height: 400,
      config,
      animate: false,
      testID: 'toggle',
    });

    expect(pendingFrames()).toBe(0);
    const direct = new ForceSimulation({
      nodes,
      edges,
      width: 300,
      height: 400,
      config,
    });
    direct.tick(1000);
    expectPositions(renderer, 'toggle', direct.nodes);
  });

  it('preserves positions on non-structural updates and reheats on structural ones', () => {
    const initialNodes: GraphNode[] = [
      { id: 'a', label: 'A' },
      { id: 'b', label: 'B' },
    ];
    const initialEdges: GraphEdge[] = [{ id: 'e1', source: 'a', target: 'b' }];
    const renderer = renderGraph({
      nodes: initialNodes,
      edges: initialEdges,
      width: 300,
      height: 400,
      config,
      testID: 'live',
    });
    expect(flushAllFrames()).toBe(10);
    const settled = snapshotPositions(renderer, 'live');

    const restyledNodes: GraphNode[] = [
      { id: 'a', label: 'Alpha', color: '#123456' },
      { id: 'b', label: 'B' },
    ];
    updateGraph(renderer, {
      nodes: restyledNodes,
      edges: initialEdges,
      width: 300,
      height: 400,
      config,
      testID: 'live',
    });

    expect(pendingFrames()).toBe(0);
    expect(byType(asJson(renderer), 'Text').map(textOf)).toEqual([
      'Alpha',
      'B',
    ]);
    expect(dotStyle(renderer, 'live', 'a')?.backgroundColor).toBe('#123456');
    expect(snapshotPositions(renderer, 'live')).toEqual(settled);

    const grownNodes: GraphNode[] = [
      ...restyledNodes,
      { id: 'c', label: 'C' },
    ];
    const grownEdges: GraphEdge[] = [
      ...initialEdges,
      { id: 'e2', source: 'b', target: 'c' },
    ];
    updateGraph(renderer, {
      nodes: grownNodes,
      edges: grownEdges,
      width: 300,
      height: 400,
      config,
      testID: 'live',
    });

    expect(pendingFrames()).toBe(1);
    const grownRoot = asJson(renderer);
    expect(dotStyle(renderer, 'live', 'c')).toBeDefined();
    expect(edgeLineSegments(grownRoot)).toHaveLength(2);

    flushAllFrames();
    expect(pendingFrames()).toBe(0);
    expect(edgeLineSegments(asJson(renderer))).toHaveLength(2);
    expect(dotStyle(renderer, 'live', 'a')).toBeDefined();
  });

  it('starts animating when the first nodes arrive on an empty graph', () => {
    const renderer = renderGraph({
      nodes: [],
      edges: [],
      width: 300,
      height: 400,
      config,
      testID: 'empty',
    });
    expect(pendingFrames()).toBe(0);
    expect(edgeLineSegments(asJson(renderer))).toHaveLength(0);
    expect(byType(asJson(renderer), 'Text')).toHaveLength(0);

    updateGraph(renderer, {
      nodes,
      edges,
      width: 300,
      height: 400,
      config,
      testID: 'empty',
    });
    expect(pendingFrames()).toBe(1);
    expect(byType(asJson(renderer), 'Text').map(textOf)).toEqual([
      'A',
      'B',
      'C',
    ]);

    flushAllFrames();
    expect(pendingFrames()).toBe(0);
    expect(dotStyle(renderer, 'empty', 'a')).toBeDefined();
  });
});

describe('NetworkGraph measurement', () => {
  function layoutEvent(width: number, height: number) {
    return {
      nativeEvent: { layout: { x: 0, y: 0, width, height } },
    };
  }

  it('measures its container when width and height are omitted', () => {
    const renderer = renderGraph({
      nodes: [],
      edges: [],
      animate: false,
      testID: 'measured',
    });
    const container = asJson(renderer);

    expect(flattenStyle(container.props.style)).toMatchObject({
      width: '100%',
      height: 320,
    });
    expect(typeof container.props.onLayout).toBe('function');
    expect(byType(container, 'Svg')).toHaveLength(0);

    act(() => {
      container.props.onLayout(layoutEvent(400, 500));
    });

    const svg = byType(asJson(renderer), 'Svg');
    expect(svg).toHaveLength(1);
    expect(svg[0]!.props).toMatchObject({ width: 400, height: 500 });
    expect(pendingFrames()).toBe(0);
  });

  it('uses an explicit width and measures only the missing height', () => {
    const renderer = renderGraph({
      nodes: [],
      edges: [],
      width: 300,
      animate: false,
    });
    const container = asJson(renderer);
    expect(flattenStyle(container.props.style)).toMatchObject({
      width: 300,
      height: 320,
    });
    expect(byType(container, 'Svg')).toHaveLength(0);

    act(() => {
      container.props.onLayout(layoutEvent(320, 420));
    });

    const svg = byType(asJson(renderer), 'Svg');
    expect(svg).toHaveLength(1);
    expect(svg[0]!.props).toMatchObject({ width: 300, height: 420 });
  });

  it('lays out and animates a graph after its container is measured', () => {
    const renderer = renderGraph({
      nodes: [{ id: 'solo', label: 'Solo' }],
      edges: [],
      config: { alphaDecay: 0.5 },
      testID: 'measure-live',
    });
    const container = asJson(renderer);
    expect(byType(container, 'Svg')).toHaveLength(0);
    expect(pendingFrames()).toBe(0);

    act(() => {
      container.props.onLayout(layoutEvent(200, 300));
    });

    expect(pendingFrames()).toBe(1);
    expect(byType(asJson(renderer), 'Svg')[0]!.props).toMatchObject({
      width: 200,
      height: 300,
    });

    flushAllFrames();
    expect(pendingFrames()).toBe(0);
    const soloStyle = dotStyle(renderer, 'measure-live', 'solo')!;
    expect(soloStyle).toMatchObject({ width: 12, height: 12 });
    expect(positionOf(soloStyle)).toEqual({ x: 94, y: 144 });
  });

  it('ignores invalid layout events and treats invalid sizes as missing', () => {
    const renderer = renderGraph({
      nodes: [],
      edges: [],
      width: Number.NaN,
      height: -10,
      animate: false,
    });
    const container = asJson(renderer);
    expect(byType(container, 'Svg')).toHaveLength(0);

    act(() => {
      container.props.onLayout(layoutEvent(0, 300));
      container.props.onLayout(layoutEvent(Number.NaN, 300));
    });
    expect(byType(asJson(renderer), 'Svg')).toHaveLength(0);

    act(() => {
      container.props.onLayout(layoutEvent(250, 350));
    });
    const svg = byType(asJson(renderer), 'Svg');
    expect(svg).toHaveLength(1);
    expect(svg[0]!.props).toMatchObject({ width: 250, height: 350 });

    // Re-reporting the same size and a new size both keep the canvas valid.
    act(() => {
      container.props.onLayout(layoutEvent(250, 350));
      container.props.onLayout(layoutEvent(280, 360));
    });
    const resized = byType(asJson(renderer), 'Svg');
    expect(resized[0]!.props).toMatchObject({ width: 280, height: 360 });
  });
});
