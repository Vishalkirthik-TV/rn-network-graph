import { act } from 'react';
import TestRenderer from 'react-test-renderer';
import { NetworkGraph } from '../src';
import type {
  GraphEdge,
  GraphNode,
  NetworkGraphProps,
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

interface DotInfo {
  left: number;
  top: number;
  width: number;
  height: number;
  x: number;
  y: number;
  radius: number;
}

function dotInfo(
  renderer: TestRenderer.ReactTestRenderer,
  testID: string,
  id: string,
): DotInfo {
  const root = asJson(renderer);
  const dot = byType(root, 'View').find(
    (node) => node.props.testID === `${testID}-node-${id}`,
  );
  if (dot === undefined) {
    throw new Error(`Missing dot for node ${id}`);
  }
  const style = flattenStyle(dot.props.style);
  const position = positionOf(style);
  const left = position.x;
  const top = position.y;
  const width = style.width as number;
  const height = style.height as number;
  return {
    left,
    top,
    width,
    height,
    x: left + width / 2,
    y: top + height / 2,
    radius: width / 2,
  };
}

interface EdgeLine {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  strokeWidth: number;
  stroke: string;
}

/** Extracts the individual line segments from the batched edge `<Path>`s. */
function edgeLines(renderer: TestRenderer.ReactTestRenderer): EdgeLine[] {
  const lines: EdgeLine[] = [];
  for (const path of byType(asJson(renderer), 'Path')) {
    if (path.props.fill !== 'none' || typeof path.props.d !== 'string') {
      continue;
    }
    const pattern =
      /M (-?\d+(?:\.\d+)?) (-?\d+(?:\.\d+)?) L (-?\d+(?:\.\d+)?) (-?\d+(?:\.\d+)?)/g;
    let match: RegExpExecArray | null;
    while ((match = pattern.exec(path.props.d)) !== null) {
      lines.push({
        x1: Number(match[1]),
        y1: Number(match[2]),
        x2: Number(match[3]),
        y2: Number(match[4]),
        strokeWidth: path.props.strokeWidth,
        stroke: path.props.stroke,
      });
    }
  }
  return lines;
}

function surfaceOf(
  renderer: TestRenderer.ReactTestRenderer,
  testID: string,
): JsonNode {
  const root = asJson(renderer);
  const surface = byType(root, 'View').find(
    (node) => node.props.testID === `${testID}-surface`,
  );
  if (surface === undefined) {
    throw new Error(`Missing touch surface for ${testID}`);
  }
  return surface;
}

function findSurface(
  renderer: TestRenderer.ReactTestRenderer,
  testID: string,
): JsonNode | undefined {
  const root = asJson(renderer);
  return byType(root, 'View').find(
    (node) => node.props.testID === `${testID}-surface`,
  );
}

interface TouchPoint {
  id: number;
  x: number;
  y: number;
}

function nativeTouch(point: TouchPoint) {
  return {
    identifier: String(point.id),
    locationX: point.x,
    locationY: point.y,
    pageX: point.x,
    pageY: point.y,
    target: 'surface',
    timestamp: 0,
  };
}

function responderEvent(
  active: readonly TouchPoint[],
  primary?: TouchPoint,
): any {
  const main = primary ?? active[0] ?? { id: 0, x: 0, y: 0 };
  return {
    nativeEvent: {
      identifier: String(main.id),
      locationX: main.x,
      locationY: main.y,
      pageX: main.x,
      pageY: main.y,
      target: 'surface',
      timestamp: 0,
      touches: active.map(nativeTouch),
      changedTouches: [nativeTouch(main)],
    },
  };
}

function grantTouch(
  renderer: TestRenderer.ReactTestRenderer,
  testID: string,
  point: TouchPoint,
): void {
  act(() => {
    surfaceOf(renderer, testID).props.onResponderGrant(
      responderEvent([point], point),
    );
  });
}

function startTouch(
  renderer: TestRenderer.ReactTestRenderer,
  testID: string,
  active: readonly TouchPoint[],
  added?: TouchPoint,
): void {
  act(() => {
    surfaceOf(renderer, testID).props.onResponderStart(
      responderEvent(active, added),
    );
  });
}

function moveTouches(
  renderer: TestRenderer.ReactTestRenderer,
  testID: string,
  active: readonly TouchPoint[],
  primary?: TouchPoint,
): void {
  act(() => {
    surfaceOf(renderer, testID).props.onResponderMove(
      responderEvent(active, primary),
    );
  });
}

function endTouch(
  renderer: TestRenderer.ReactTestRenderer,
  testID: string,
  remaining: readonly TouchPoint[],
  ended?: TouchPoint,
): void {
  act(() => {
    surfaceOf(renderer, testID).props.onResponderEnd(
      responderEvent(remaining, ended),
    );
  });
}

function releaseTouch(
  renderer: TestRenderer.ReactTestRenderer,
  testID: string,
  last?: TouchPoint,
): void {
  act(() => {
    surfaceOf(renderer, testID).props.onResponderRelease(
      responderEvent([], last),
    );
  });
}

function terminateTouch(
  renderer: TestRenderer.ReactTestRenderer,
  testID: string,
): void {
  act(() => {
    surfaceOf(renderer, testID).props.onResponderTerminate();
  });
}

function tapAt(
  renderer: TestRenderer.ReactTestRenderer,
  testID: string,
  x: number,
  y: number,
): void {
  const point: TouchPoint = { id: 1, x, y };
  grantTouch(renderer, testID, point);
  releaseTouch(renderer, testID, point);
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

const graphNodes: GraphNode[] = [
  {
    id: 'a',
    label: 'Alpha',
    radius: 8,
    color: '#FF0000',
    data: { kind: 'first' },
  },
  { id: 'b', label: 'Beta', radius: 6 },
];

const graphEdges: GraphEdge[] = [
  { id: 'e1', source: 'a', target: 'b', label: 'links' },
];

const BACKGROUND: TouchPoint = { id: 1, x: 12, y: 12 };

describe('NetworkGraph touch surface and taps', () => {
  it('reports node, edge and background taps on release', () => {
    const onNodePress = jest.fn();
    const onEdgePress = jest.fn();
    const onBackgroundPress = jest.fn();
    const renderer = renderGraph({
      nodes: graphNodes,
      edges: graphEdges,
      width: 300,
      height: 400,
      animate: false,
      onNodePress,
      onEdgePress,
      onBackgroundPress,
      testID: 'tap',
    });

    const surface = surfaceOf(renderer, 'tap');
    expect(surface.props.onStartShouldSetResponder()).toBe(true);
    expect(surface.props.onMoveShouldSetResponder()).toBe(true);
    expect(surface.props.onResponderTerminationRequest()).toBe(false);
    expect(typeof surface.props.onResponderGrant).toBe('function');

    const a = dotInfo(renderer, 'tap', 'a');
    const b = dotInfo(renderer, 'tap', 'b');
    const midX = (a.x + b.x) / 2;
    const midY = (a.y + b.y) / 2;

    // Granting alone does not fire a callback; releasing does.
    grantTouch(renderer, 'tap', { id: 1, x: a.x, y: a.y });
    expect(onNodePress).not.toHaveBeenCalled();
    releaseTouch(renderer, 'tap', { id: 1, x: a.x, y: a.y });
    expect(onNodePress).toHaveBeenCalledTimes(1);
    expect(onNodePress.mock.calls[0]![0]).toBe(graphNodes[0]);
    expect(onEdgePress).not.toHaveBeenCalled();
    expect(onBackgroundPress).not.toHaveBeenCalled();

    // Tapping the edge midpoint reports the edge.
    tapAt(renderer, 'tap', midX, midY);
    expect(onEdgePress).toHaveBeenCalledTimes(1);
    expect(onEdgePress.mock.calls[0]![0]).toBe(graphEdges[0]);
    expect(onNodePress).toHaveBeenCalledTimes(1);
    expect(onBackgroundPress).not.toHaveBeenCalled();

    // Tapping empty background reports the background.
    tapAt(renderer, 'tap', BACKGROUND.x, BACKGROUND.y);
    expect(onBackgroundPress).toHaveBeenCalledTimes(1);
    expect(onEdgePress).toHaveBeenCalledTimes(1);

    // A nearby edge does not steal a tap that is within a node's hit target.
    tapAt(renderer, 'tap', a.x - 10, a.y + 2);
    expect(onNodePress).toHaveBeenCalledTimes(2);
    expect(onEdgePress).toHaveBeenCalledTimes(1);
  });

  it('treats small finger movement as a tap and does not pan', () => {
    const onNodePress = jest.fn();
    const onBackgroundPress = jest.fn();
    const onViewportChange = jest.fn();
    const renderer = renderGraph({
      nodes: graphNodes,
      edges: graphEdges,
      width: 300,
      height: 400,
      animate: false,
      onNodePress,
      onBackgroundPress,
      onViewportChange,
      testID: 'jitter',
    });
    const a = dotInfo(renderer, 'jitter', 'a');

    grantTouch(renderer, 'jitter', { id: 1, x: a.x, y: a.y });
    moveTouches(
      renderer,
      'jitter',
      [{ id: 1, x: a.x + 3, y: a.y + 2 }],
      { id: 1, x: a.x + 3, y: a.y + 2 },
    );
    releaseTouch(renderer, 'jitter', { id: 1, x: a.x + 3, y: a.y + 2 });
    expect(onNodePress).toHaveBeenCalledTimes(1);
    expect(onViewportChange).not.toHaveBeenCalled();
    expect(dotInfo(renderer, 'jitter', 'a').x).toBeCloseTo(a.x, 6);

    grantTouch(renderer, 'jitter', BACKGROUND);
    moveTouches(
      renderer,
      'jitter',
      [{ id: 1, x: BACKGROUND.x + 3, y: BACKGROUND.y + 4 }],
      { id: 1, x: BACKGROUND.x + 3, y: BACKGROUND.y + 4 },
    );
    releaseTouch(renderer, 'jitter', {
      id: 1,
      x: BACKGROUND.x + 3,
      y: BACKGROUND.y + 4,
    });
    expect(onBackgroundPress).toHaveBeenCalledTimes(1);
    expect(onViewportChange).not.toHaveBeenCalled();
  });

  it('exposes accessible node activation when onNodePress is provided', () => {
    const onNodePress = jest.fn();
    const renderer = renderGraph({
      nodes: graphNodes,
      edges: graphEdges,
      width: 300,
      height: 400,
      animate: false,
      onNodePress,
      testID: 'a11y',
    });

    const dot = byType(asJson(renderer), 'View').find(
      (node) => node.props.testID === 'a11y-node-a',
    )!;
    expect(dot.props).toMatchObject({
      accessible: true,
      accessibilityRole: 'button',
      accessibilityLabel: 'Alpha node',
      pointerEvents: 'none',
    });
    expect(typeof dot.props.onAccessibilityTap).toBe('function');
    act(() => {
      dot.props.onAccessibilityTap();
    });
    expect(onNodePress).toHaveBeenCalledTimes(1);
    expect(onNodePress.mock.calls[0]![0]).toBe(graphNodes[0]);

    updateGraph(renderer, {
      nodes: graphNodes,
      edges: graphEdges,
      width: 300,
      height: 400,
      animate: false,
      testID: 'a11y',
    });
    const plainDot = byType(asJson(renderer), 'View').find(
      (node) => node.props.testID === 'a11y-node-a',
    )!;
    expect(plainDot.props.accessibilityRole).toBe('image');
    expect(plainDot.props.onAccessibilityTap).toBeUndefined();
  });
});

describe('NetworkGraph pan and zoom', () => {
  it('pans with one finger on the background and transforms every layer', () => {
    const onViewportChange = jest.fn();
    const onBackgroundPress = jest.fn();
    const renderer = renderGraph({
      nodes: graphNodes,
      edges: graphEdges,
      width: 300,
      height: 400,
      animate: false,
      onViewportChange,
      onBackgroundPress,
      testID: 'pan',
    });
    const beforeA = dotInfo(renderer, 'pan', 'a');
    const beforeB = dotInfo(renderer, 'pan', 'b');
    const beforeLine = edgeLines(renderer)[0]!;
    const beforeLabel = positionOf(
      flattenStyle(byType(asJson(renderer), 'Text')[0]!.props.style),
    );

    grantTouch(renderer, 'pan', BACKGROUND);

    // Below the tap slop nothing moves.
    moveTouches(
      renderer,
      'pan',
      [{ id: 1, x: BACKGROUND.x + 4, y: BACKGROUND.y }],
      { id: 1, x: BACKGROUND.x + 4, y: BACKGROUND.y },
    );
    expect(onViewportChange).not.toHaveBeenCalled();
    expect(dotInfo(renderer, 'pan', 'a').x).toBeCloseTo(beforeA.x, 6);

    // Crossing the slop cancels the tap and anchors panning without a jump.
    moveTouches(
      renderer,
      'pan',
      [{ id: 1, x: BACKGROUND.x + 10, y: BACKGROUND.y + 10 }],
      { id: 1, x: BACKGROUND.x + 10, y: BACKGROUND.y + 10 },
    );
    expect(onViewportChange).not.toHaveBeenCalled();
    expect(dotInfo(renderer, 'pan', 'a').x).toBeCloseTo(beforeA.x, 6);

    // Subsequent movement pans by the delta from the anchor. The new
    // viewport is committed on the next animation frame so fast touch streams
    // cannot queue more than one render per frame.
    moveTouches(
      renderer,
      'pan',
      [{ id: 1, x: BACKGROUND.x + 30, y: BACKGROUND.y + 20 }],
      { id: 1, x: BACKGROUND.x + 30, y: BACKGROUND.y + 20 },
    );
    expect(pendingFrames()).toBe(1);
    expect(onViewportChange).not.toHaveBeenCalled();
    flushFrame();
    expect(pendingFrames()).toBe(0);
    expect(onViewportChange).toHaveBeenCalledTimes(1);
    expect(onViewportChange).toHaveBeenLastCalledWith({
      x: 20,
      y: 10,
      scale: 1,
    });

    const afterA = dotInfo(renderer, 'pan', 'a');
    const afterB = dotInfo(renderer, 'pan', 'b');
    expect(afterA.x).toBeCloseTo(beforeA.x + 20, 6);
    expect(afterA.y).toBeCloseTo(beforeA.y + 10, 6);
    expect(afterB.x).toBeCloseTo(beforeB.x + 20, 6);
    expect(afterB.y).toBeCloseTo(beforeB.y + 10, 6);
    expect(afterA.width).toBe(beforeA.width);
    expect(afterB.width).toBe(beforeB.width);

    const afterLine = edgeLines(renderer)[0]!;
    expect(afterLine.x1).toBeCloseTo(beforeLine.x1 + 20, 6);
    expect(afterLine.y1).toBeCloseTo(beforeLine.y1 + 10, 6);
    expect(afterLine.x2).toBeCloseTo(beforeLine.x2 + 20, 6);
    expect(afterLine.y2).toBeCloseTo(beforeLine.y2 + 10, 6);
    expect(afterLine.strokeWidth).toBeCloseTo(1.25, 6);

    const afterLabel = positionOf(
      flattenStyle(byType(asJson(renderer), 'Text')[0]!.props.style),
    );
    expect(afterLabel.x).toBeCloseTo(beforeLabel.x + 20, 6);
    expect(afterLabel.y).toBeCloseTo(beforeLabel.y + 10, 6);

    moveTouches(
      renderer,
      'pan',
      [{ id: 1, x: BACKGROUND.x + 40, y: BACKGROUND.y + 40 }],
      { id: 1, x: BACKGROUND.x + 40, y: BACKGROUND.y + 40 },
    );
    flushFrame();
    expect(onViewportChange).toHaveBeenLastCalledWith({
      x: 30,
      y: 30,
      scale: 1,
    });

    // Several touch moves within one display frame coalesce into a single
    // commit carrying the newest viewport.
    moveTouches(
      renderer,
      'pan',
      [{ id: 1, x: BACKGROUND.x + 50, y: BACKGROUND.y + 45 }],
      { id: 1, x: BACKGROUND.x + 50, y: BACKGROUND.y + 45 },
    );
    moveTouches(
      renderer,
      'pan',
      [{ id: 1, x: BACKGROUND.x + 60, y: BACKGROUND.y + 50 }],
      { id: 1, x: BACKGROUND.x + 60, y: BACKGROUND.y + 50 },
    );
    expect(pendingFrames()).toBe(1);
    expect(onViewportChange).toHaveBeenCalledTimes(2);
    flushFrame();
    expect(pendingFrames()).toBe(0);
    expect(onViewportChange).toHaveBeenCalledTimes(3);
    expect(onViewportChange).toHaveBeenLastCalledWith({
      x: 50,
      y: 40,
      scale: 1,
    });

    releaseTouch(renderer, 'pan', {
      id: 1,
      x: BACKGROUND.x + 60,
      y: BACKGROUND.y + 50,
    });
    expect(onBackgroundPress).not.toHaveBeenCalled();
    expect(pendingFrames()).toBe(0);
  });

  it('moves nodes with one layer transform in transform viewport mode', () => {
    const onViewportChange = jest.fn();
    const renderer = renderGraph({
      nodes: graphNodes,
      edges: graphEdges,
      width: 300,
      height: 400,
      animate: false,
      viewportMode: 'transform',
      onViewportChange,
      testID: 'tf',
    });
    const beforeA = dotInfo(renderer, 'tf', 'a');
    const beforeLine = edgeLines(renderer)[0]!;
    const layerStyle = () =>
      flattenStyle(
        byType(asJson(renderer), 'View').find(
          (node) => node.props.testID === 'tf-node-layer',
        )!.props.style,
      );
    const layerTransform = () => layerStyle().transform as Array<
      Record<string, number>
    >;

    expect(layerTransform()).toEqual([
      { translateX: 0 },
      { translateY: 0 },
      { scale: 1 },
    ]);

    // Pan by (20, 10): the edge layer is re-projected while the node layer
    // keeps graph coordinates and only its single transform changes.
    grantTouch(renderer, 'tf', BACKGROUND);
    moveTouches(
      renderer,
      'tf',
      [{ id: 1, x: BACKGROUND.x + 10, y: BACKGROUND.y + 10 }],
      { id: 1, x: BACKGROUND.x + 10, y: BACKGROUND.y + 10 },
    );
    moveTouches(
      renderer,
      'tf',
      [{ id: 1, x: BACKGROUND.x + 30, y: BACKGROUND.y + 20 }],
      { id: 1, x: BACKGROUND.x + 30, y: BACKGROUND.y + 20 },
    );
    flushFrame();
    expect(onViewportChange).toHaveBeenLastCalledWith({
      x: 20,
      y: 10,
      scale: 1,
    });
    expect(layerTransform()).toEqual([
      { translateX: 20 },
      { translateY: 10 },
      { scale: 1 },
    ]);
    const afterA = dotInfo(renderer, 'tf', 'a');
    expect(afterA.x).toBeCloseTo(beforeA.x, 6);
    expect(afterA.y).toBeCloseTo(beforeA.y, 6);
    expect(afterA.width).toBe(beforeA.width);
    const afterLine = edgeLines(renderer)[0]!;
    expect(afterLine.x1).toBeCloseTo(beforeLine.x1 + 20, 6);
    expect(afterLine.y1).toBeCloseTo(beforeLine.y1 + 10, 6);
    releaseTouch(renderer, 'tf', {
      id: 1,
      x: BACKGROUND.x + 30,
      y: BACKGROUND.y + 20,
    });

    // Pinch to 2x around the canvas centre: with the centre-origin
    // compensation the translation stays at zero and only the scale changes.
    const p1: TouchPoint = { id: 1, x: 100, y: 200 };
    const p2: TouchPoint = { id: 2, x: 200, y: 200 };
    grantTouch(renderer, 'tf', p1);
    startTouch(renderer, 'tf', [p1, p2], p2);
    moveTouches(
      renderer,
      'tf',
      [
        { id: 1, x: 50, y: 200 },
        { id: 2, x: 250, y: 200 },
      ],
      { id: 2, x: 250, y: 200 },
    );
    flushFrame();
    expect(onViewportChange).toHaveBeenLastCalledWith({
      x: -110,
      y: -180,
      scale: 2,
    });
    expect(layerTransform()).toEqual([
      { translateX: 40 },
      { translateY: 20 },
      { scale: 2 },
    ]);
    const zoomedB = dotInfo(renderer, 'tf', 'b');
    expect(zoomedB.width).toBe(12);
  });

  it('flushes a pending viewport immediately when the gesture ends', () => {
    const onViewportChange = jest.fn();
    const renderer = renderGraph({
      nodes: graphNodes,
      edges: graphEdges,
      width: 300,
      height: 200,
      animate: false,
      onViewportChange,
      testID: 'flush',
    });
    const beforeA = dotInfo(renderer, 'flush', 'a');

    // Release: the last movement before lifting is applied even if no frame
    // has run since it arrived.
    grantTouch(renderer, 'flush', BACKGROUND);
    moveTouches(
      renderer,
      'flush',
      [{ id: 1, x: BACKGROUND.x + 10, y: BACKGROUND.y + 10 }],
      { id: 1, x: BACKGROUND.x + 10, y: BACKGROUND.y + 10 },
    );
    moveTouches(
      renderer,
      'flush',
      [{ id: 1, x: BACKGROUND.x + 30, y: BACKGROUND.y + 15 }],
      { id: 1, x: BACKGROUND.x + 30, y: BACKGROUND.y + 15 },
    );
    expect(pendingFrames()).toBe(1);
    expect(onViewportChange).not.toHaveBeenCalled();
    releaseTouch(renderer, 'flush', {
      id: 1,
      x: BACKGROUND.x + 30,
      y: BACKGROUND.y + 15,
    });
    expect(pendingFrames()).toBe(0);
    expect(onViewportChange).toHaveBeenCalledTimes(1);
    expect(onViewportChange).toHaveBeenLastCalledWith({
      x: 20,
      y: 5,
      scale: 1,
    });
    expect(dotInfo(renderer, 'flush', 'a').x).toBeCloseTo(beforeA.x + 20, 6);

    // Termination: a pending pan is flushed too, and no tap fires.
    grantTouch(renderer, 'flush', { id: 1, x: 12, y: 12 });
    moveTouches(
      renderer,
      'flush',
      [{ id: 1, x: 22, y: 22 }],
      { id: 1, x: 22, y: 22 },
    );
    moveTouches(
      renderer,
      'flush',
      [{ id: 1, x: 32, y: 27 }],
      { id: 1, x: 32, y: 27 },
    );
    expect(pendingFrames()).toBe(1);
    terminateTouch(renderer, 'flush');
    expect(pendingFrames()).toBe(0);
    expect(onViewportChange).toHaveBeenCalledTimes(2);
    expect(onViewportChange).toHaveBeenLastCalledWith({
      x: 30,
      y: 10,
      scale: 1,
    });
  });

  it('pinch-zooms around the fingers, scales nodes and edges and clamps zoom', () => {
    const onViewportChange = jest.fn();
    const onBackgroundPress = jest.fn();
    const renderer = renderGraph({
      nodes: graphNodes,
      edges: graphEdges,
      width: 300,
      height: 400,
      animate: false,
      minZoom: 1,
      maxZoom: 2,
      onViewportChange,
      onBackgroundPress,
      testID: 'zoom',
    });
    const beforeA = dotInfo(renderer, 'zoom', 'a');
    const beforeLine = edgeLines(renderer)[0]!;
    const beforePill = byType(asJson(renderer), 'Rect')[0]!.props;

    const p1: TouchPoint = { id: 1, x: 100, y: 200 };
    const p2: TouchPoint = { id: 2, x: 200, y: 200 };
    grantTouch(renderer, 'zoom', p1);
    startTouch(renderer, 'zoom', [p1, p2], p2);

    // Double the finger distance around the midpoint (150, 200) -> 2x zoom.
    moveTouches(
      renderer,
      'zoom',
      [
        { id: 1, x: 50, y: 200 },
        { id: 2, x: 250, y: 200 },
      ],
      { id: 2, x: 250, y: 200 },
    );
    flushFrame();
    expect(onViewportChange).toHaveBeenCalledTimes(1);
    expect(onViewportChange).toHaveBeenLastCalledWith({
      x: -150,
      y: -200,
      scale: 2,
    });

    const afterA = dotInfo(renderer, 'zoom', 'a');
    expect(afterA.x).toBeCloseTo(beforeA.x * 2 - 150, 6);
    expect(afterA.y).toBeCloseTo(beforeA.y * 2 - 200, 6);
    expect(afterA.width).toBeCloseTo(beforeA.width * 2, 6);
    expect(afterA.width).toBeCloseTo(32, 6);

    const zoomedLine = edgeLines(renderer)[0]!;
    // Batched edge paths round coordinates to 2 decimals.
    expect(zoomedLine.x1).toBeCloseTo(beforeLine.x1 * 2 - 150, 1);
    expect(zoomedLine.y1).toBeCloseTo(beforeLine.y1 * 2 - 200, 1);
    expect(zoomedLine.x2).toBeCloseTo(beforeLine.x2 * 2 - 150, 1);
    expect(zoomedLine.y2).toBeCloseTo(beforeLine.y2 * 2 - 200, 1);
    expect(zoomedLine.strokeWidth).toBeCloseTo(2.5, 6);

    const zoomedLabel = byType(asJson(renderer), 'SvgText')[0]!;
    expect(zoomedLabel.props.fontSize).toBe(20);
    const zoomedPill = byType(asJson(renderer), 'Rect')[0]!.props;
    expect(zoomedPill.width).toBeGreaterThan(beforePill.width);
    expect(zoomedPill.rx).toBeCloseTo(8, 6);

    // Spreading further cannot exceed maxZoom (2), so nothing changes.
    moveTouches(
      renderer,
      'zoom',
      [
        { id: 1, x: 0, y: 200 },
        { id: 2, x: 300, y: 200 },
      ],
      { id: 2, x: 300, y: 200 },
    );
    expect(onViewportChange).toHaveBeenCalledTimes(1);
    expect(dotInfo(renderer, 'zoom', 'a').width).toBeCloseTo(32, 6);

    // Pinching down below minZoom (1) clamps back to the identity view at 1x.
    moveTouches(
      renderer,
      'zoom',
      [
        { id: 1, x: 140, y: 200 },
        { id: 2, x: 160, y: 200 },
      ],
      { id: 1, x: 140, y: 200 },
    );
    flushFrame();
    expect(onViewportChange).toHaveBeenCalledTimes(2);
    expect(onViewportChange).toHaveBeenLastCalledWith({
      x: 0,
      y: 0,
      scale: 1,
    });
    const resetA = dotInfo(renderer, 'zoom', 'a');
    expect(resetA.x).toBeCloseTo(beforeA.x, 6);
    expect(resetA.width).toBeCloseTo(beforeA.width, 6);

    // Lifting the fingers after a pinch never fires a tap.
    endTouch(renderer, 'zoom', [{ id: 2, x: 160, y: 200 }], {
      id: 1,
      x: 140,
      y: 200,
    });
    releaseTouch(renderer, 'zoom', { id: 2, x: 160, y: 200 });
    expect(onBackgroundPress).not.toHaveBeenCalled();
    expect(pendingFrames()).toBe(0);
  });

  it('pans with the fingers while pinching', () => {
    const onViewportChange = jest.fn();
    const renderer = renderGraph({
      nodes: graphNodes,
      edges: graphEdges,
      width: 300,
      height: 400,
      animate: false,
      onViewportChange,
      testID: 'pinch-pan',
    });
    const p1: TouchPoint = { id: 1, x: 100, y: 200 };
    const p2: TouchPoint = { id: 2, x: 200, y: 200 };
    grantTouch(renderer, 'pinch-pan', p1);
    startTouch(renderer, 'pinch-pan', [p1, p2], p2);

    // Move both fingers by (+30, +10) without changing their distance.
    moveTouches(
      renderer,
      'pinch-pan',
      [
        { id: 1, x: 130, y: 210 },
        { id: 2, x: 230, y: 210 },
      ],
      { id: 1, x: 130, y: 210 },
    );
    flushFrame();
    expect(onViewportChange).toHaveBeenLastCalledWith({
      x: 30,
      y: 10,
      scale: 1,
    });
    endTouch(renderer, 'pinch-pan', [], { id: 1, x: 130, y: 210 });
    releaseTouch(renderer, 'pinch-pan', { id: 2, x: 230, y: 210 });
  });

  it('continues as a pan after one finger lifts from a pinch, without a tap', () => {
    const onBackgroundPress = jest.fn();
    const onViewportChange = jest.fn();
    const renderer = renderGraph({
      nodes: graphNodes,
      edges: graphEdges,
      width: 300,
      height: 400,
      animate: false,
      onBackgroundPress,
      onViewportChange,
      testID: 'lift',
    });
    const beforeA = dotInfo(renderer, 'lift', 'a');

    const p1: TouchPoint = { id: 1, x: 100, y: 200 };
    const p2: TouchPoint = { id: 2, x: 200, y: 200 };
    grantTouch(renderer, 'lift', p1);
    startTouch(renderer, 'lift', [p1, p2], p2);

    // Lift the first finger; the second becomes a pan anchored at (200, 200).
    endTouch(renderer, 'lift', [p2], p1);
    expect(onViewportChange).not.toHaveBeenCalled();

    moveTouches(
      renderer,
      'lift',
      [{ id: 2, x: 230, y: 220 }],
      { id: 2, x: 230, y: 220 },
    );
    flushFrame();
    expect(onViewportChange).toHaveBeenLastCalledWith({
      x: 30,
      y: 20,
      scale: 1,
    });
    const afterA = dotInfo(renderer, 'lift', 'a');
    expect(afterA.x).toBeCloseTo(beforeA.x + 30, 6);
    expect(afterA.y).toBeCloseTo(beforeA.y + 20, 6);

    endTouch(renderer, 'lift', [], { id: 2, x: 230, y: 220 });
    releaseTouch(renderer, 'lift', { id: 2, x: 230, y: 220 });
    expect(onBackgroundPress).not.toHaveBeenCalled();
  });
});

describe('NetworkGraph node dragging', () => {
  it('drags a node and pins it on release, settling neighbours immediately when animate is off', () => {
    const onNodePress = jest.fn();
    const onEdgePress = jest.fn();
    const onBackgroundPress = jest.fn();
    const renderer = renderGraph({
      nodes: graphNodes,
      edges: graphEdges,
      width: 300,
      height: 400,
      animate: false,
      onNodePress,
      onEdgePress,
      onBackgroundPress,
      testID: 'drag',
    });
    const a0 = dotInfo(renderer, 'drag', 'a');
    const b0 = dotInfo(renderer, 'drag', 'b');

    grantTouch(renderer, 'drag', { id: 1, x: a0.x, y: a0.y });

    // Below the slop threshold: the node has not moved yet.
    moveTouches(
      renderer,
      'drag',
      [{ id: 1, x: a0.x + 4, y: a0.y + 1 }],
      { id: 1, x: a0.x + 4, y: a0.y + 1 },
    );
    expect(dotInfo(renderer, 'drag', 'a').x).toBeCloseTo(a0.x, 6);
    expect(dotInfo(renderer, 'drag', 'b').x).toBeCloseTo(b0.x, 6);

    // Crossing the threshold starts the drag relative to the grab point.
    const target: TouchPoint = { id: 1, x: a0.x + 40, y: a0.y + 24 };
    moveTouches(renderer, 'drag', [target], target);
    const midDragA = dotInfo(renderer, 'drag', 'a');
    expect(midDragA.x).toBeCloseTo(a0.x + 40, 6);
    expect(midDragA.y).toBeCloseTo(a0.y + 24, 6);
    // With animation off, neighbours wait instead of moving during the drag.
    expect(dotInfo(renderer, 'drag', 'b').x).toBeCloseTo(b0.x, 6);
    expect(dotInfo(renderer, 'drag', 'b').y).toBeCloseTo(b0.y, 6);
    expect(pendingFrames()).toBe(0);

    endTouch(renderer, 'drag', [], target);
    releaseTouch(renderer, 'drag', target);

    expect(onNodePress).not.toHaveBeenCalled();
    expect(onEdgePress).not.toHaveBeenCalled();
    expect(onBackgroundPress).not.toHaveBeenCalled();
    expect(pendingFrames()).toBe(0);

    // The dropped node stays pinned where it was released; the neighbour
    // settles synchronously around it.
    const aAfter = dotInfo(renderer, 'drag', 'a');
    const bAfter = dotInfo(renderer, 'drag', 'b');
    expect(aAfter.x).toBeCloseTo(a0.x + 40, 6);
    expect(aAfter.y).toBeCloseTo(a0.y + 24, 6);
    expect(Math.hypot(bAfter.x - b0.x, bAfter.y - b0.y)).toBeGreaterThan(1);

    // The edge follows the moved endpoint.
    const line = edgeLines(renderer)[0]!;
    expect(line.x1).toBeCloseTo(aAfter.x, 1);
    expect(line.y1).toBeCloseTo(aAfter.y, 1);
    expect(line.x2).toBeCloseTo(bAfter.x, 1);
    expect(line.y2).toBeCloseTo(bAfter.y, 1);

    // Hit testing uses the new pinned position for later taps.
    tapAt(renderer, 'drag', aAfter.x, aAfter.y);
    expect(onNodePress).toHaveBeenCalledTimes(1);
    expect(onNodePress.mock.calls[0]![0]).toBe(graphNodes[0]);
  });

  it('animates neighbours while dragging when animation is on', () => {
    const onNodePress = jest.fn();
    const config = { alphaDecay: 0.5 };
    const renderer = renderGraph({
      nodes: graphNodes,
      edges: graphEdges,
      width: 300,
      height: 400,
      config,
      onNodePress,
      testID: 'live-drag',
    });
    expect(flushAllFrames()).toBeGreaterThan(0);
    expect(pendingFrames()).toBe(0);

    const a0 = dotInfo(renderer, 'live-drag', 'a');
    const b0 = dotInfo(renderer, 'live-drag', 'b');

    grantTouch(renderer, 'live-drag', { id: 1, x: a0.x, y: a0.y });
    const first: TouchPoint = { id: 1, x: a0.x + 36, y: a0.y + 18 };
    moveTouches(renderer, 'live-drag', [first], first);

    // The move is applied on the next animation frame alongside the tick, so
    // the node follows the finger and neighbours respond in one render.
    expect(pendingFrames()).toBe(1);
    expect(dotInfo(renderer, 'live-drag', 'a').x).toBeCloseTo(a0.x, 6);
    flushFrame();
    const midDragA = dotInfo(renderer, 'live-drag', 'a');
    expect(midDragA.x).toBeCloseTo(a0.x + 36, 6);
    expect(midDragA.y).toBeCloseTo(a0.y + 18, 6);
    const bAfterTick = dotInfo(renderer, 'live-drag', 'b');
    expect(
      Math.hypot(bAfterTick.x - b0.x, bAfterTick.y - b0.y),
    ).toBeGreaterThan(0);
    expect(dotInfo(renderer, 'live-drag', 'a').x).toBeCloseTo(a0.x + 36, 6);
    expect(dotInfo(renderer, 'live-drag', 'a').y).toBeCloseTo(a0.y + 18, 6);

    // Moving again follows the finger and keeps the simulation warm.
    const second: TouchPoint = { id: 1, x: a0.x + 50, y: a0.y + 30 };
    moveTouches(renderer, 'live-drag', [second], second);
    expect(pendingFrames()).toBeGreaterThan(0);
    flushFrame();
    expect(dotInfo(renderer, 'live-drag', 'a').x).toBeCloseTo(a0.x + 50, 6);
    expect(dotInfo(renderer, 'live-drag', 'a').y).toBeCloseTo(a0.y + 30, 6);

    endTouch(renderer, 'live-drag', [], second);
    releaseTouch(renderer, 'live-drag', second);
    expect(onNodePress).not.toHaveBeenCalled();

    flushAllFrames();
    expect(pendingFrames()).toBe(0);
    const settledA = dotInfo(renderer, 'live-drag', 'a');
    expect(settledA.x).toBeCloseTo(a0.x + 50, 6);
    expect(settledA.y).toBeCloseTo(a0.y + 30, 6);
  });

  it('fires onNodeLongPress for a held node and suppresses the later tap', () => {
    jest.useFakeTimers();
    try {
      const onNodePress = jest.fn();
      const onNodeLongPress = jest.fn();
      const renderer = renderGraph({
        nodes: graphNodes,
        edges: graphEdges,
        width: 300,
        height: 400,
        animate: false,
        onNodePress,
        onNodeLongPress,
        testID: 'hold',
      });
      const a = dotInfo(renderer, 'hold', 'a');
      const point: TouchPoint = { id: 1, x: a.x, y: a.y };
      grantTouch(renderer, 'hold', point);

      act(() => {
        jest.advanceTimersByTime(498);
      });
      expect(onNodeLongPress).not.toHaveBeenCalled();
      act(() => {
        jest.advanceTimersByTime(2);
      });
      expect(onNodeLongPress).toHaveBeenCalledTimes(1);
      expect(onNodeLongPress.mock.calls[0]![0]).toBe(graphNodes[0]);

      releaseTouch(renderer, 'hold', point);
      expect(onNodePress).not.toHaveBeenCalled();
    } finally {
      jest.useRealTimers();
    }
  });

  it('cancels a pending long press once the finger moves', () => {
    jest.useFakeTimers();
    try {
      const onNodeLongPress = jest.fn();
      const renderer = renderGraph({
        nodes: graphNodes,
        edges: graphEdges,
        width: 300,
        height: 400,
        animate: false,
        onNodeLongPress,
        testID: 'hold-move',
      });
      const a = dotInfo(renderer, 'hold-move', 'a');
      grantTouch(renderer, 'hold-move', { id: 1, x: a.x, y: a.y });
      const moved: TouchPoint = { id: 1, x: a.x + 30, y: a.y };
      moveTouches(renderer, 'hold-move', [moved], moved);

      act(() => {
        jest.advanceTimersByTime(600);
      });
      expect(onNodeLongPress).not.toHaveBeenCalled();
      releaseTouch(renderer, 'hold-move', moved);
    } finally {
      jest.useRealTimers();
    }
  });

  it('reports node drag start, moves and end with graph coordinates', () => {
    const onNodeDragStart = jest.fn();
    const onNodeDrag = jest.fn();
    const onNodeDragEnd = jest.fn();
    const renderer = renderGraph({
      nodes: graphNodes,
      edges: graphEdges,
      width: 300,
      height: 400,
      animate: false,
      onNodeDragStart,
      onNodeDrag,
      onNodeDragEnd,
      testID: 'events',
    });
    const a0 = dotInfo(renderer, 'events', 'a');
    grantTouch(renderer, 'events', { id: 1, x: a0.x, y: a0.y });
    expect(onNodeDragStart).not.toHaveBeenCalled();

    const first: TouchPoint = { id: 1, x: a0.x + 40, y: a0.y + 24 };
    moveTouches(renderer, 'events', [first], first);
    expect(onNodeDragStart).toHaveBeenCalledTimes(1);
    expect(onNodeDragStart.mock.calls[0]![0]).toBe(graphNodes[0]);
    expect(onNodeDragStart.mock.calls[0]![1].x).toBeCloseTo(a0.x + 40, 6);
    expect(onNodeDragStart.mock.calls[0]![1].y).toBeCloseTo(a0.y + 24, 6);
    expect(onNodeDrag).not.toHaveBeenCalled();

    const second: TouchPoint = { id: 1, x: a0.x + 60, y: a0.y + 30 };
    moveTouches(renderer, 'events', [second], second);
    expect(onNodeDrag).toHaveBeenCalledTimes(1);
    expect(onNodeDrag.mock.calls[0]![0]).toBe(graphNodes[0]);
    expect(onNodeDrag.mock.calls[0]![1].x).toBeCloseTo(a0.x + 60, 6);
    expect(onNodeDrag.mock.calls[0]![1].y).toBeCloseTo(a0.y + 30, 6);

    releaseTouch(renderer, 'events', second);
    expect(onNodeDragEnd).toHaveBeenCalledTimes(1);
    expect(onNodeDragEnd.mock.calls[0]![1].x).toBeCloseTo(a0.x + 60, 6);
    expect(onNodeDragEnd.mock.calls[0]![1].y).toBeCloseTo(a0.y + 30, 6);

    // Termination also closes an in-flight drag exactly once.
    const pinned = dotInfo(renderer, 'events', 'a');
    grantTouch(renderer, 'events', { id: 1, x: pinned.x, y: pinned.y });
    const third: TouchPoint = { id: 1, x: pinned.x + 20, y: pinned.y + 12 };
    moveTouches(renderer, 'events', [third], third);
    expect(onNodeDragStart).toHaveBeenCalledTimes(2);
    terminateTouch(renderer, 'events');
    expect(onNodeDragEnd).toHaveBeenCalledTimes(2);
    expect(onNodeDragEnd.mock.calls[1]![1].x).toBeCloseTo(pinned.x + 20, 6);
    expect(onNodeDragEnd.mock.calls[1]![1].y).toBeCloseTo(pinned.y + 12, 6);
  });

  it('drags nodes in graph coordinates while zoomed', () => {
    const onNodePress = jest.fn();
    const renderer = renderGraph({
      nodes: graphNodes,
      edges: graphEdges,
      width: 300,
      height: 400,
      animate: false,
      onNodePress,
      testID: 'zoom-drag',
    });

    // Zoom to 2x around (150, 200).
    const p1: TouchPoint = { id: 1, x: 100, y: 200 };
    const p2: TouchPoint = { id: 2, x: 200, y: 200 };
    grantTouch(renderer, 'zoom-drag', p1);
    startTouch(renderer, 'zoom-drag', [p1, p2], p2);
    moveTouches(
      renderer,
      'zoom-drag',
      [
        { id: 1, x: 50, y: 200 },
        { id: 2, x: 250, y: 200 },
      ],
      { id: 2, x: 250, y: 200 },
    );
    endTouch(renderer, 'zoom-drag', [], { id: 2, x: 250, y: 200 });
    releaseTouch(renderer, 'zoom-drag', { id: 2, x: 250, y: 200 });

    const before = dotInfo(renderer, 'zoom-drag', 'a');
    expect(before.width).toBeCloseTo(32, 6);

    grantTouch(renderer, 'zoom-drag', { id: 1, x: before.x, y: before.y });
    const target: TouchPoint = {
      id: 1,
      x: before.x + 20,
      y: before.y + 10,
    };
    moveTouches(renderer, 'zoom-drag', [target], target);
    const after = dotInfo(renderer, 'zoom-drag', 'a');
    // A 20 px screen move at 2x zoom is a 10 px move in graph coordinates,
    // so the dot tracks the finger one-to-one on screen.
    expect(after.x).toBeCloseTo(before.x + 20, 6);
    expect(after.y).toBeCloseTo(before.y + 10, 6);
    expect(after.width).toBeCloseTo(32, 6);

    endTouch(renderer, 'zoom-drag', [], target);
    releaseTouch(renderer, 'zoom-drag', target);
    expect(onNodePress).not.toHaveBeenCalled();
  });

  it('cancels taps and pins dragged nodes when the responder is terminated', () => {
    const onNodePress = jest.fn();
    const renderer = renderGraph({
      nodes: graphNodes,
      edges: graphEdges,
      width: 300,
      height: 400,
      animate: false,
      onNodePress,
      testID: 'term',
    });
    const a0 = dotInfo(renderer, 'term', 'a');
    const b0 = dotInfo(renderer, 'term', 'b');

    // Terminating a pending tap does not fire it.
    grantTouch(renderer, 'term', { id: 1, x: a0.x, y: a0.y });
    terminateTouch(renderer, 'term');
    releaseTouch(renderer, 'term', { id: 1, x: a0.x, y: a0.y });
    expect(onNodePress).not.toHaveBeenCalled();

    // Terminating a drag keeps the node where it was dropped and settles.
    grantTouch(renderer, 'term', { id: 1, x: a0.x, y: a0.y });
    const target: TouchPoint = { id: 1, x: a0.x + 30, y: a0.y - 10 };
    moveTouches(renderer, 'term', [target], target);
    terminateTouch(renderer, 'term');

    expect(onNodePress).not.toHaveBeenCalled();
    const aAfter = dotInfo(renderer, 'term', 'a');
    expect(aAfter.x).toBeCloseTo(a0.x + 30, 6);
    expect(aAfter.y).toBeCloseTo(a0.y - 10, 6);
    expect(
      Math.hypot(
        dotInfo(renderer, 'term', 'b').x - b0.x,
        dotInfo(renderer, 'term', 'b').y - b0.y,
      ),
    ).toBeGreaterThan(1);
    expect(pendingFrames()).toBe(0);
  });
});

describe('NetworkGraph interaction flags', () => {
  it('keeps pinch zoom around the start midpoint when pan is disabled', () => {
    const onBackgroundPress = jest.fn();
    const onViewportChange = jest.fn();
    const renderer = renderGraph({
      nodes: graphNodes,
      edges: graphEdges,
      width: 300,
      height: 400,
      animate: false,
      panEnabled: false,
      onBackgroundPress,
      onViewportChange,
      testID: 'no-pan',
    });
    const beforeA = dotInfo(renderer, 'no-pan', 'a');

    // One-finger background drags do nothing, but taps still work.
    grantTouch(renderer, 'no-pan', BACKGROUND);
    moveTouches(
      renderer,
      'no-pan',
      [{ id: 1, x: BACKGROUND.x + 40, y: BACKGROUND.y + 20 }],
      { id: 1, x: BACKGROUND.x + 40, y: BACKGROUND.y + 20 },
    );
    releaseTouch(renderer, 'no-pan', {
      id: 1,
      x: BACKGROUND.x + 40,
      y: BACKGROUND.y + 20,
    });
    expect(onViewportChange).not.toHaveBeenCalled();
    expect(dotInfo(renderer, 'no-pan', 'a').x).toBeCloseTo(beforeA.x, 6);

    tapAt(renderer, 'no-pan', BACKGROUND.x, BACKGROUND.y);
    expect(onBackgroundPress).toHaveBeenCalledTimes(1);

    // Pinching zooms around the midpoint where the pinch started (150, 200),
    // ignoring the drift of the current midpoint.
    const p1: TouchPoint = { id: 1, x: 100, y: 200 };
    const p2: TouchPoint = { id: 2, x: 200, y: 200 };
    grantTouch(renderer, 'no-pan', p1);
    startTouch(renderer, 'no-pan', [p1, p2], p2);
    moveTouches(
      renderer,
      'no-pan',
      [
        { id: 1, x: 120, y: 200 },
        { id: 2, x: 240, y: 200 },
      ],
      { id: 2, x: 240, y: 200 },
    );
    flushFrame();
    expect(onViewportChange).toHaveBeenCalledTimes(1);
    expect(onViewportChange).toHaveBeenLastCalledWith({
      x: -30,
      y: -40,
      scale: 1.2,
    });
    endTouch(renderer, 'no-pan', [], { id: 2, x: 240, y: 200 });
    releaseTouch(renderer, 'no-pan', { id: 2, x: 240, y: 200 });
  });

  it('pans instead of dragging nodes when dragEnabled is false, and only pans with two fingers when zoomEnabled is false', () => {
    const onNodePress = jest.fn();
    const onViewportChange = jest.fn();
    const renderer = renderGraph({
      nodes: graphNodes,
      edges: graphEdges,
      width: 300,
      height: 400,
      animate: false,
      dragEnabled: false,
      zoomEnabled: false,
      onNodePress,
      onViewportChange,
      testID: 'no-drag',
    });
    const a0 = dotInfo(renderer, 'no-drag', 'a');

    grantTouch(renderer, 'no-drag', { id: 1, x: a0.x, y: a0.y });
    // First move crosses the slop and anchors panning at (a0.x + 20, a0.y).
    moveTouches(
      renderer,
      'no-drag',
      [{ id: 1, x: a0.x + 20, y: a0.y }],
      { id: 1, x: a0.x + 20, y: a0.y },
    );
    expect(onViewportChange).not.toHaveBeenCalled();
    expect(dotInfo(renderer, 'no-drag', 'a').x).toBeCloseTo(a0.x, 6);

    moveTouches(
      renderer,
      'no-drag',
      [{ id: 1, x: a0.x + 40, y: a0.y + 10 }],
      { id: 1, x: a0.x + 40, y: a0.y + 10 },
    );
    flushFrame();
    expect(onViewportChange).toHaveBeenCalledTimes(1);
    expect(onViewportChange).toHaveBeenLastCalledWith({
      x: 20,
      y: 10,
      scale: 1,
    });
    const pannedA = dotInfo(renderer, 'no-drag', 'a');
    expect(pannedA.x).toBeCloseTo(a0.x + 20, 6);
    expect(pannedA.y).toBeCloseTo(a0.y + 10, 6);

    endTouch(renderer, 'no-drag', [], { id: 1, x: a0.x + 40, y: a0.y + 10 });
    releaseTouch(renderer, 'no-drag', { id: 1, x: a0.x + 40, y: a0.y + 10 });
    expect(onNodePress).not.toHaveBeenCalled();

    // With zoom disabled, a two-finger pinch keeps the scale and pans with the
    // midpoint instead. Current viewport: { x: 20, y: 10, scale: 1 }.
    const p1: TouchPoint = { id: 1, x: 100, y: 200 };
    const p2: TouchPoint = { id: 2, x: 200, y: 200 };
    grantTouch(renderer, 'no-drag', p1);
    startTouch(renderer, 'no-drag', [p1, p2], p2);
    moveTouches(
      renderer,
      'no-drag',
      [
        { id: 1, x: 120, y: 210 },
        { id: 2, x: 220, y: 210 },
      ],
      { id: 1, x: 120, y: 210 },
    );
    // Midpoint moved by (+20, +10); distance is unchanged (100 -> 100).
    flushFrame();
    expect(onViewportChange).toHaveBeenCalledTimes(2);
    expect(onViewportChange).toHaveBeenLastCalledWith({
      x: 40,
      y: 20,
      scale: 1,
    });
    endTouch(renderer, 'no-drag', [], { id: 2, x: 220, y: 210 });
    releaseTouch(renderer, 'no-drag', { id: 2, x: 220, y: 210 });
  });

  it('ignores background drags and node drags when everything is disabled', () => {
    const onViewportChange = jest.fn();
    const onNodePress = jest.fn();
    const renderer = renderGraph({
      nodes: graphNodes,
      edges: graphEdges,
      width: 300,
      height: 400,
      animate: false,
      panEnabled: false,
      zoomEnabled: false,
      dragEnabled: false,
      onViewportChange,
      onNodePress,
      testID: 'locked',
    });
    const a0 = dotInfo(renderer, 'locked', 'a');

    grantTouch(renderer, 'locked', { id: 1, x: a0.x, y: a0.y });
    moveTouches(
      renderer,
      'locked',
      [{ id: 1, x: a0.x + 40, y: a0.y + 20 }],
      { id: 1, x: a0.x + 40, y: a0.y + 20 },
    );
    releaseTouch(renderer, 'locked', { id: 1, x: a0.x + 40, y: a0.y + 20 });

    expect(onViewportChange).not.toHaveBeenCalled();
    expect(onNodePress).not.toHaveBeenCalled();
    const afterA = dotInfo(renderer, 'locked', 'a');
    expect(afterA.x).toBeCloseTo(a0.x, 6);
    expect(afterA.y).toBeCloseTo(a0.y, 6);
  });

  it('skips the touch surface when no interaction or callback is enabled', () => {
    const renderer = renderGraph({
      nodes: graphNodes,
      edges: graphEdges,
      width: 300,
      height: 400,
      animate: false,
      panEnabled: false,
      zoomEnabled: false,
      dragEnabled: false,
      testID: 'static',
    });
    expect(findSurface(renderer, 'static')).toBeUndefined();
    expect(dotInfo(renderer, 'static', 'a').width).toBe(16);
    expect(edgeLines(renderer)).toHaveLength(1);
  });
});
