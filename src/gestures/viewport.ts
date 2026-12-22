/**
 * A pan/zoom transform that maps graph coordinates to screen coordinates:
 *
 * ```
 * screen = graph * scale + { x, y }
 * ```
 *
 * The force simulation always works in graph coordinates (the viewport passed
 * to `<NetworkGraph />`), so panning and zooming never disturb the layout.
 */
export interface GraphViewport {
  /** Horizontal pan offset in screen pixels. */
  x: number;
  /** Vertical pan offset in screen pixels. */
  y: number;
  /** Zoom factor, where `1` is 100%. */
  scale: number;
}

/** Default minimum zoom scale used by `<NetworkGraph />`. */
export const DEFAULT_MIN_ZOOM = 0.5;

/** Default maximum zoom scale used by `<NetworkGraph />`. */
export const DEFAULT_MAX_ZOOM = 2.5;

/** The viewport at 100% zoom with no panning. */
export const IDENTITY_VIEWPORT: Readonly<GraphViewport> = Object.freeze({
  x: 0,
  y: 0,
  scale: 1,
});

/** Resolved inclusive zoom range. */
export interface ZoomLimits {
  readonly minZoom: number;
  readonly maxZoom: number;
}

/** Default zoom range: 0.5x to 2.5x. */
export const DEFAULT_ZOOM_LIMITS: ZoomLimits = Object.freeze({
  minZoom: DEFAULT_MIN_ZOOM,
  maxZoom: DEFAULT_MAX_ZOOM,
});

/** A point in screen (canvas) coordinates. */
export interface ViewportPoint {
  x: number;
  y: number;
}

/** Something with a position and radius in graph coordinates. */
export interface ViewportNode {
  x: number;
  y: number;
  radius: number;
}

/** A node projected into screen coordinates. */
export interface ProjectedNode {
  x: number;
  y: number;
  radius: number;
}

function positiveFinite(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value > 0
    ? value
    : null;
}

function validScale(viewport: GraphViewport): number {
  return Number.isFinite(viewport.scale) && viewport.scale > 0
    ? viewport.scale
    : 1;
}

/**
 * Resolves user supplied zoom limits, falling back to the defaults for
 * missing or invalid values. If `minZoom` ends up above `maxZoom`, the two are
 * swapped so the range is always usable.
 */
export function resolveZoomLimits(
  minZoom?: number,
  maxZoom?: number,
): ZoomLimits {
  const min = positiveFinite(minZoom) ?? DEFAULT_MIN_ZOOM;
  const max = positiveFinite(maxZoom) ?? DEFAULT_MAX_ZOOM;
  return Object.freeze({
    minZoom: Math.min(min, max),
    maxZoom: Math.max(min, max),
  });
}

/** Clamps a zoom scale into the inclusive `[minZoom, maxZoom]` range. */
export function clampZoom(
  scale: number,
  limits: ZoomLimits = DEFAULT_ZOOM_LIMITS,
): number {
  const value = Number.isFinite(scale) ? scale : 1;
  return Math.min(limits.maxZoom, Math.max(limits.minZoom, value));
}

/** Converts a screen point to graph coordinates. */
export function screenToGraph(
  viewport: GraphViewport,
  x: number,
  y: number,
): ViewportPoint {
  const scale = validScale(viewport);
  return {
    x: (x - viewport.x) / scale,
    y: (y - viewport.y) / scale,
  };
}

/** Converts a graph coordinate to screen coordinates. */
export function graphToScreen(
  viewport: GraphViewport,
  x: number,
  y: number,
): ViewportPoint {
  const scale = validScale(viewport);
  return {
    x: x * scale + viewport.x,
    y: y * scale + viewport.y,
  };
}

/** Projects a node from graph coordinates into screen coordinates. */
export function projectNode(
  node: ViewportNode,
  viewport: GraphViewport,
): ProjectedNode {
  const scale = validScale(viewport);
  const radius =
    Number.isFinite(node.radius) && node.radius > 0 ? node.radius : 0;
  return {
    x: node.x * scale + viewport.x,
    y: node.y * scale + viewport.y,
    radius: radius * scale,
  };
}

/**
 * Returns a viewport at `nextScale` that keeps the graph point currently under
 * `(anchorX, anchorY)` fixed at that same screen position. The scale is
 * clamped to `limits`.
 */
export function zoomViewportAt(
  viewport: GraphViewport,
  anchorX: number,
  anchorY: number,
  nextScale: number,
  limits: ZoomLimits = DEFAULT_ZOOM_LIMITS,
): GraphViewport {
  const scale = clampZoom(nextScale, limits);
  const focal = screenToGraph(viewport, anchorX, anchorY);
  return {
    x: anchorX - focal.x * scale,
    y: anchorY - focal.y * scale,
    scale,
  };
}

/** `true` when two viewports describe the same transform within `epsilon`. */
export function viewportsEqual(
  a: GraphViewport,
  b: GraphViewport,
  epsilon: number = 1e-6,
): boolean {
  return (
    Math.abs(a.x - b.x) <= epsilon &&
    Math.abs(a.y - b.y) <= epsilon &&
    Math.abs(a.scale - b.scale) <= epsilon
  );
}
