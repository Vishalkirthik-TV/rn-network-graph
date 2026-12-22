import {
  clampZoom,
  DEFAULT_EDGE_HIT_TOLERANCE,
  DEFAULT_MAX_ZOOM,
  DEFAULT_MIN_ZOOM,
  DEFAULT_MIN_TOUCH_RADIUS,
  DEFAULT_NODE_HIT_SLOP,
  DEFAULT_ZOOM_LIMITS,
  graphToScreen,
  hitTestEdge,
  hitTestNode,
  IDENTITY_VIEWPORT,
  pointToSegmentDistance,
  projectNode,
  resolveZoomLimits,
  screenToGraph,
  viewportsEqual,
  zoomViewportAt,
} from '../src/gestures';
import type { GraphViewport } from '../src/gestures';
import type { GraphEdge, SimulationEdge, SimulationNode } from '../src';

function makeNode(
  id: string,
  x: number,
  y: number,
  radius = 6,
): SimulationNode {
  return {
    id,
    x,
    y,
    vx: 0,
    vy: 0,
    forceX: 0,
    forceY: 0,
    radius,
    fixed: false,
    graphNode: { id },
  };
}

function makeEdge(
  id: string,
  source: SimulationNode,
  target: SimulationNode,
  edge: Partial<GraphEdge> = {},
): SimulationEdge {
  return {
    id,
    edge: { id, source: source.id, target: target.id, ...edge },
    source,
    target,
  };
}

describe('viewport transforms', () => {
  it('exposes sensible zoom defaults and a frozen identity viewport', () => {
    expect(DEFAULT_MIN_ZOOM).toBe(0.5);
    expect(DEFAULT_MAX_ZOOM).toBe(2.5);
    expect(IDENTITY_VIEWPORT).toEqual({ x: 0, y: 0, scale: 1 });
    expect(Object.isFrozen(IDENTITY_VIEWPORT)).toBe(true);
    expect(DEFAULT_ZOOM_LIMITS).toEqual({ minZoom: 0.5, maxZoom: 2.5 });
    expect(Object.isFrozen(DEFAULT_ZOOM_LIMITS)).toBe(true);
  });

  it('resolves zoom limits with guards and swaps inverted ranges', () => {
    expect(resolveZoomLimits()).toEqual({ minZoom: 0.5, maxZoom: 2.5 });
    const custom = resolveZoomLimits(0.25, 4);
    expect(custom).toEqual({ minZoom: 0.25, maxZoom: 4 });
    expect(Object.isFrozen(custom)).toBe(true);

    expect(resolveZoomLimits(-1, Number.NaN)).toEqual({
      minZoom: 0.5,
      maxZoom: 2.5,
    });
    expect(resolveZoomLimits(Number.POSITIVE_INFINITY, 0)).toEqual({
      minZoom: 0.5,
      maxZoom: 2.5,
    });
    expect(resolveZoomLimits(3, 1)).toEqual({ minZoom: 1, maxZoom: 3 });
    expect(resolveZoomLimits(2)).toEqual({ minZoom: 2, maxZoom: 2.5 });
    expect(resolveZoomLimits(undefined, 2)).toEqual({ minZoom: 0.5, maxZoom: 2 });
  });

  it('clamps zoom scales into the configured range', () => {
    expect(clampZoom(1)).toBe(1);
    expect(clampZoom(0.1)).toBe(DEFAULT_MIN_ZOOM);
    expect(clampZoom(10)).toBe(DEFAULT_MAX_ZOOM);
    expect(clampZoom(Number.NaN)).toBe(1);

    const limits = { minZoom: 1, maxZoom: 2 };
    expect(clampZoom(0.5, limits)).toBe(1);
    expect(clampZoom(1.5, limits)).toBe(1.5);
    expect(clampZoom(3, limits)).toBe(2);
  });

  it('converts between screen and graph coordinates', () => {
    const viewport: GraphViewport = { x: 40, y: -20, scale: 2 };
    expect(screenToGraph(viewport, 140, 80)).toEqual({ x: 50, y: 50 });
    expect(graphToScreen(viewport, 50, 50)).toEqual({ x: 140, y: 80 });
    expect(screenToGraph(IDENTITY_VIEWPORT, 12, 34)).toEqual({
      x: 12,
      y: 34,
    });
    expect(graphToScreen(IDENTITY_VIEWPORT, 12, 34)).toEqual({
      x: 12,
      y: 34,
    });

    // Unusable scales fall back to 1 instead of producing NaN.
    const broken: GraphViewport = { x: 10, y: 5, scale: Number.NaN };
    expect(screenToGraph(broken, 20, 15)).toEqual({ x: 10, y: 10 });
    expect(graphToScreen(broken, 10, 10)).toEqual({ x: 20, y: 15 });
  });

  it('projects nodes into screen space with scaled radii', () => {
    expect(projectNode({ x: 30, y: 40, radius: 6 }, IDENTITY_VIEWPORT)).toEqual(
      { x: 30, y: 40, radius: 6 },
    );
    expect(
      projectNode(
        { x: 30, y: 40, radius: 6 },
        { x: 10, y: -5, scale: 2 },
      ),
    ).toEqual({ x: 70, y: 75, radius: 12 });

    // Negative or invalid radii collapse to zero.
    expect(projectNode({ x: 0, y: 0, radius: -4 }, IDENTITY_VIEWPORT).radius).toBe(0);
    expect(
      projectNode({ x: 0, y: 0, radius: Number.NaN }, IDENTITY_VIEWPORT)
        .radius,
    ).toBe(0);
    expect(
      projectNode(
        { x: 10, y: 20, radius: 5 },
        { x: 0, y: 0, scale: -2 },
      ),
    ).toEqual({ x: 10, y: 20, radius: 5 });
  });

  it('zooms around an anchor so the graph point under it stays put', () => {
    const viewport: GraphViewport = { x: 10, y: 20, scale: 1 };
    const focal = screenToGraph(viewport, 100, 50);
    const zoomed = zoomViewportAt(viewport, 100, 50, 2);
    expect(zoomed).toEqual({ x: -80, y: -10, scale: 2 });
    expect(screenToGraph(zoomed, 100, 50)).toEqual(focal);
    expect(graphToScreen(zoomed, focal.x, focal.y)).toEqual({ x: 100, y: 50 });

    // Works from an already transformed viewport too.
    const previous: GraphViewport = { x: -60, y: 30, scale: 1.5 };
    const anchor = { x: 140, y: 90 };
    const before = screenToGraph(previous, anchor.x, anchor.y);
    const zoomedIn = zoomViewportAt(previous, anchor.x, anchor.y, 2.25);
    expect(zoomedIn.scale).toBe(2.25);
    expect(screenToGraph(zoomedIn, anchor.x, anchor.y)).toEqual(before);

    // Clamps the requested scale while still keeping the anchor fixed.
    const clampedIn = zoomViewportAt(previous, anchor.x, anchor.y, 10);
    expect(clampedIn.scale).toBe(DEFAULT_MAX_ZOOM);
    expect(screenToGraph(clampedIn, anchor.x, anchor.y)).toEqual(before);

    const clampedOut = zoomViewportAt(
      previous,
      anchor.x,
      anchor.y,
      0.01,
      { minZoom: 0.75, maxZoom: 1.25 },
    );
    expect(clampedOut.scale).toBe(0.75);
    expect(screenToGraph(clampedOut, anchor.x, anchor.y)).toEqual(before);
  });

  it('compares viewports with an epsilon', () => {
    const base: GraphViewport = { x: 10, y: 20, scale: 1.5 };
    expect(viewportsEqual(base, { ...base })).toBe(true);
    expect(viewportsEqual(base, { ...base, x: 10 + 1e-7 })).toBe(true);
    expect(viewportsEqual(base, { ...base, x: 10.01 })).toBe(false);
    expect(viewportsEqual(base, { ...base, y: 20.01 })).toBe(false);
    expect(viewportsEqual(base, { ...base, scale: 1.51 })).toBe(false);
  });
});

describe('node hit testing', () => {
  it('hits nodes within the touch target and misses outside it', () => {
    const node = makeNode('a', 100, 100, 6);

    expect(hitTestNode([node], { x: 100, y: 100 }, IDENTITY_VIEWPORT)).toBe(
      node,
    );
    // Minimum touch radius is 18 px, larger than radius 6 + slop 6.
    expect(
      hitTestNode([node], { x: 100 + DEFAULT_MIN_TOUCH_RADIUS, y: 100 }, IDENTITY_VIEWPORT),
    ).toBe(node);
    expect(
      hitTestNode(
        [node],
        { x: 100 + DEFAULT_MIN_TOUCH_RADIUS + 1, y: 100 },
        IDENTITY_VIEWPORT,
      ),
    ).toBeNull();

    // Larger dots use radius + slop instead: 20 + 6 = 26.
    const big = makeNode('big', 100, 100, 20);
    expect(hitTestNode([big], { x: 126, y: 100 }, IDENTITY_VIEWPORT)).toBe(big);
    expect(
      hitTestNode([big], { x: 126.5, y: 100 }, IDENTITY_VIEWPORT),
    ).toBeNull();
    expect(DEFAULT_NODE_HIT_SLOP).toBe(6);
  });

  it('picks the closest node when touch targets overlap', () => {
    const a = makeNode('a', 100, 100);
    const b = makeNode('b', 115, 100);
    const nodes = [a, b];

    expect(hitTestNode(nodes, { x: 107, y: 100 }, IDENTITY_VIEWPORT)).toBe(a);
    expect(hitTestNode(nodes, { x: 114, y: 100 }, IDENTITY_VIEWPORT)).toBe(b);
    expect(hitTestNode([], { x: 100, y: 100 }, IDENTITY_VIEWPORT)).toBeNull();
  });

  it('applies pan and zoom before hit testing', () => {
    const node = makeNode('a', 50, 50, 6);
    const viewport: GraphViewport = { x: 10, y: 20, scale: 2 };
    const screen = graphToScreen(viewport, 50, 50);
    expect(screen).toEqual({ x: 110, y: 120 });

    expect(hitTestNode([node], { x: 112, y: 121 }, viewport)).toBe(node);
    expect(hitTestNode([node], { x: 130, y: 120 }, viewport)).toBeNull();

    // With slop and minimum radius disabled, the hit radius scales with zoom:
    // radius 6 * 2 = 12.
    const options = { slop: 0, minRadius: 0 };
    expect(
      hitTestNode([node], { x: 110 + 12, y: 120 }, viewport, options),
    ).toBe(node);
    expect(
      hitTestNode([node], { x: 110 + 12.5, y: 120 }, viewport, options),
    ).toBeNull();

    // Negative options fall back to the defaults.
    expect(
      hitTestNode(
        [node],
        { x: 110 + DEFAULT_MIN_TOUCH_RADIUS, y: 120 },
        viewport,
        { slop: -3, minRadius: -5 },
      ),
    ).toBe(node);
  });
});

describe('edge hit testing', () => {
  it('measures distance to a segment, including degenerate segments', () => {
    expect(pointToSegmentDistance(50, 8, 0, 0, 100, 0)).toBeCloseTo(8, 12);
    expect(pointToSegmentDistance(50, 0, 0, 0, 100, 0)).toBe(0);
    // Beyond an endpoint, distance is measured to the endpoint itself.
    expect(pointToSegmentDistance(103, 4, 0, 0, 100, 0)).toBe(5);
    expect(pointToSegmentDistance(3, 4, 0, 0, 0, 0)).toBe(5);
  });

  it('hits edges within the tolerance and prefers the closest edge', () => {
    const a = makeNode('a', 0, 0);
    const b = makeNode('b', 100, 0);
    const top = makeEdge('top', a, b);
    const bottom = makeEdge('bottom', a, makeNode('b2', 100, 8));

    expect(DEFAULT_EDGE_HIT_TOLERANCE).toBe(10);
    expect(
      hitTestEdge([top], { x: 50, y: 10 }, IDENTITY_VIEWPORT),
    ).toBe(top);
    expect(
      hitTestEdge([top], { x: 50, y: 10.5 }, IDENTITY_VIEWPORT),
    ).toBeNull();
    expect(
      hitTestEdge([top], { x: 50, y: 4 }, IDENTITY_VIEWPORT, {
        tolerance: 3,
      }),
    ).toBeNull();

    // Point at y=6 is 6 px from the top edge and 2 px from the bottom edge.
    expect(
      hitTestEdge([top, bottom], { x: 50, y: 6 }, IDENTITY_VIEWPORT),
    ).toBe(bottom);
    expect(
      hitTestEdge([top, bottom], { x: 50, y: 1 }, IDENTITY_VIEWPORT),
    ).toBe(top);
    expect(hitTestEdge([], { x: 50, y: 0 }, IDENTITY_VIEWPORT)).toBeNull();
  });

  it('respects directed-edge trimming and arrowhead geometry', () => {
    const source = makeNode('a', 0, 0);
    const target = makeNode('b', 100, 0, 10);
    const directed = makeEdge('directed', source, target, { directed: true });
    const undirected = makeEdge('undirected', source, target);

    // Directed edge stops at 100 - (radius 10 + gap 2) = 88.
    // (99, 5) is 12.08 px past the tip of the drawn line: outside tolerance.
    expect(
      hitTestEdge([directed], { x: 99, y: 5 }, IDENTITY_VIEWPORT),
    ).toBeNull();
    // The same point is 5 px from the undirected line.
    expect(
      hitTestEdge([undirected], { x: 99, y: 5 }, IDENTITY_VIEWPORT),
    ).toBe(undirected);
    // Near the drawn line / arrowhead tip still hits.
    expect(
      hitTestEdge([directed], { x: 86, y: 4 }, IDENTITY_VIEWPORT),
    ).toBe(directed);

    // A very large target radius trims more of the line.
    const hugeTarget = makeNode('huge', 100, 0, 40);
    const shortDirected = makeEdge('short', source, hugeTarget, {
      directed: true,
    });
    expect(
      hitTestEdge([shortDirected], { x: 90, y: 0 }, IDENTITY_VIEWPORT),
    ).toBeNull();
    expect(
      hitTestEdge([shortDirected], { x: 58, y: 4 }, IDENTITY_VIEWPORT),
    ).toBe(shortDirected);

    // Coincident or too-short endpoints are not hittable.
    const same = makeEdge('same', makeNode('x', 5, 5), makeNode('y', 5, 5));
    expect(hitTestEdge([same], { x: 5, y: 5 }, IDENTITY_VIEWPORT)).toBeNull();
    const tooShort = makeEdge(
      'tiny',
      makeNode('x', 0, 0),
      makeNode('y', 5, 0, 4),
      { directed: true },
    );
    expect(
      hitTestEdge([tooShort], { x: 2, y: 0 }, IDENTITY_VIEWPORT),
    ).toBeNull();
  });

  it('includes edge label pills in the touch target when labels are shown', () => {
    const a = makeNode('a', 0, 0);
    const b = makeNode('b', 10, 0);
    const labelled = makeEdge('labelled', a, b, {
      label: 'a very long label',
    });

    // Far outside the 10 px tolerance of the short segment, but inside the
    // pill that extends past the segment on both sides.
    expect(hitTestEdge([labelled], { x: -30, y: 0 }, IDENTITY_VIEWPORT)).toBe(
      labelled,
    );
    expect(
      hitTestEdge([labelled], { x: -30, y: 0 }, IDENTITY_VIEWPORT, {
        includeLabelPills: false,
      }),
    ).toBeNull();

    // The pill height depends on the label font size.
    const insideLargePill = { x: 5, y: 11 };
    expect(
      hitTestEdge([labelled], insideLargePill, IDENTITY_VIEWPORT, {
        tolerance: 2,
        labelFontSize: 20,
      }),
    ).toBe(labelled);
    expect(
      hitTestEdge([labelled], insideLargePill, IDENTITY_VIEWPORT, {
        tolerance: 2,
        labelFontSize: 10,
      }),
    ).toBeNull();
  });

  it('applies pan, zoom and scaled arrow geometry before hit testing', () => {
    const a = makeNode('a', 0, 0);
    const b = makeNode('b', 50, 0);
    const viewport: GraphViewport = { x: 10, y: 20, scale: 2 };
    const undirected = makeEdge('u', a, b);

    // Screen space segment runs from (10, 20) to (110, 20).
    expect(
      hitTestEdge([undirected], { x: 60, y: 30 }, viewport),
    ).toBe(undirected);
    expect(
      hitTestEdge([undirected], { x: 60, y: 30.5 }, viewport),
    ).toBeNull();

    // Directed: trim = target radius 6 * 2 + gap 2 * 2 = 16 px, so the line
    // runs from x=10 to x=94. The point (108, 5) is >10 px from that line.
    const directed = makeEdge('d', a, b, { directed: true });
    expect(
      hitTestEdge([directed], { x: 108, y: 20 + 5 }, viewport),
    ).toBeNull();
    expect(
      hitTestEdge([undirected], { x: 108, y: 20 + 5 }, viewport),
    ).toBe(undirected);
  });
});
