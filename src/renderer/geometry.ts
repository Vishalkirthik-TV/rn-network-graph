/** Default length of a directed-edge arrowhead, in pixels. */
export const DEFAULT_ARROW_SIZE = 8;

/** Gap left between a directed-edge arrow tip and the target dot's edge. */
export const DEFAULT_ARROW_GAP = 2;

/** Gap between a node dot and its label. */
export const DEFAULT_NODE_LABEL_GAP = 5;

/** Space kept between a label and the edge of the viewport. */
export const DEFAULT_LABEL_MARGIN = 4;

const MIN_EDGE_LENGTH = 0.5;
const NODE_LABEL_CHAR_WIDTH = 0.58;
const NODE_LABEL_LINE_HEIGHT = 1.45;
const EDGE_LABEL_PADDING_X = 6;
const EDGE_LABEL_PADDING_Y = 2.5;

/** The part of a node needed to lay out its edges. */
export interface EdgeEndpoint {
  x: number;
  y: number;
  radius: number;
}

export interface EdgeGeometryOptions {
  /** When true, trim the end of the line and build an arrowhead. */
  directed?: boolean;
  /** Maximum arrowhead length in pixels. Defaults to {@link DEFAULT_ARROW_SIZE}. */
  arrowSize?: number;
  /** Gap between the arrow tip and the target dot. Defaults to {@link DEFAULT_ARROW_GAP}. */
  arrowGap?: number;
}

export interface Point {
  x: number;
  y: number;
}

/** Triangle of a directed-edge arrowhead, with its tip pointing at the target. */
export interface EdgeArrow {
  tip: Point;
  left: Point;
  right: Point;
}

/** Screen-space geometry for drawing one edge. */
export interface EdgeGeometry {
  /** Start of the drawn line (source node centre). */
  x1: number;
  y1: number;
  /** End of the drawn line. For directed edges this stops short of the target dot. */
  x2: number;
  y2: number;
  /** Length of the drawn line segment. */
  length: number;
  /** Distance between the two node centres. */
  centerDistance: number;
  /** Midpoint between the two node centres, used for edge labels. */
  labelX: number;
  labelY: number;
  /** Arrowhead for directed edges; `null` for undirected edges. */
  arrow: EdgeArrow | null;
}

/** Layout for an edge label's background pill and text. */
export interface EdgeLabelLayout {
  /** Left edge of the background pill. */
  x: number;
  /** Top edge of the background pill. */
  y: number;
  /** Width of the background pill. */
  width: number;
  /** Height of the background pill. */
  height: number;
  /** Horizontal centre of the text (and pill). */
  textX: number;
  /** Baseline-aligned y position for the text. */
  textY: number;
  /** Resolved font size in pixels. */
  fontSize: number;
}

/** Layout for a node label placed beside its dot. */
export interface NodeLabelLayout {
  /** Which side of the dot the label sits on. */
  side: 'left' | 'right';
  /** Left edge of the label's text box. */
  left: number;
  /** Top edge of the label's text box. */
  top: number;
  /** Width of the label's text box. */
  width: number;
  /** Line height in pixels. */
  lineHeight: number;
  textAlign: 'left' | 'right';
}

function finiteNonNegative(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
    ? value
    : fallback;
}

function finiteOr(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * Computes the drawn line and optional arrowhead for an edge.
 *
 * Undirected edges run centre to centre (dots are drawn on top). Directed
 * edges stop at the target dot's edge plus `arrowGap`, so the arrowhead stays
 * fully visible. Returns `null` when the edge is too short to draw.
 */
export function computeEdgeGeometry(
  source: EdgeEndpoint,
  target: EdgeEndpoint,
  options: EdgeGeometryOptions = {},
): EdgeGeometry | null {
  const dx = target.x - source.x;
  const dy = target.y - source.y;
  const centerDistance = Math.hypot(dx, dy);
  if (!Number.isFinite(centerDistance) || centerDistance < MIN_EDGE_LENGTH) {
    return null;
  }

  const ux = dx / centerDistance;
  const uy = dy / centerDistance;
  const labelX = source.x + dx / 2;
  const labelY = source.y + dy / 2;

  if (!options.directed) {
    return {
      x1: source.x,
      y1: source.y,
      x2: target.x,
      y2: target.y,
      length: centerDistance,
      centerDistance,
      labelX,
      labelY,
      arrow: null,
    };
  }

  const targetRadius =
    Number.isFinite(target.radius) && target.radius > 0 ? target.radius : 0;
  const arrowGap = finiteNonNegative(options.arrowGap, DEFAULT_ARROW_GAP);
  const trim = targetRadius + arrowGap;
  const length = centerDistance - trim;
  if (length < MIN_EDGE_LENGTH) {
    return null;
  }

  const x2 = target.x - ux * trim;
  const y2 = target.y - uy * trim;

  const requestedSize = finiteNonNegative(options.arrowSize, DEFAULT_ARROW_SIZE);
  const arrowSize = Math.min(requestedSize, Math.max(1, length * 0.6));
  const wing = arrowSize * 0.55;
  const baseX = x2 - ux * arrowSize;
  const baseY = y2 - uy * arrowSize;

  return {
    x1: source.x,
    y1: source.y,
    x2,
    y2,
    length,
    centerDistance,
    labelX,
    labelY,
    arrow: {
      tip: { x: x2, y: y2 },
      left: { x: baseX - uy * wing, y: baseY + ux * wing },
      right: { x: baseX + uy * wing, y: baseY - ux * wing },
    },
  };
}

/** Serialises an arrowhead triangle as an SVG path. */
export function edgeArrowPath(arrow: EdgeArrow): string {
  return [
    `M ${round2(arrow.tip.x)} ${round2(arrow.tip.y)}`,
    `L ${round2(arrow.left.x)} ${round2(arrow.left.y)}`,
    `L ${round2(arrow.right.x)} ${round2(arrow.right.y)}`,
    'Z',
  ].join(' ');
}

/**
 * Positions an edge label pill at the midpoint of the edge. Pill width is
 * estimated from the character count so it works the same on every platform.
 */
export function computeEdgeLabelLayout(
  label: string,
  geometry: Pick<EdgeGeometry, 'labelX' | 'labelY'>,
  fontSize: number,
): EdgeLabelLayout {
  const resolvedFontSize = Math.max(1, finiteOr(fontSize, 10));
  const width = Math.max(
    16,
    label.length * resolvedFontSize * 0.6 + EDGE_LABEL_PADDING_X * 2,
  );
  const height = resolvedFontSize + EDGE_LABEL_PADDING_Y * 2;
  return {
    x: geometry.labelX - width / 2,
    y: geometry.labelY - height / 2,
    width,
    height,
    textX: geometry.labelX,
    textY: geometry.labelY + resolvedFontSize * 0.35,
    fontSize: resolvedFontSize,
  };
}

/** Estimated rendered width of a single-line label, in pixels. */
export function estimateLabelWidth(label: string, fontSize: number): number {
  return label.length * fontSize * NODE_LABEL_CHAR_WIDTH;
}

/**
 * Places a node label to the right of its dot. When there is not enough room
 * before the right edge, the label flips to the left side of the dot instead
 * of being clipped.
 */
export function computeNodeLabelLayout(options: {
  x: number;
  y: number;
  radius: number;
  label: string;
  fontSize: number;
  viewportWidth: number;
  gap?: number;
  margin?: number;
}): NodeLabelLayout {
  const fontSize = Math.max(1, finiteOr(options.fontSize, 11));
  const gap = finiteNonNegative(options.gap, DEFAULT_NODE_LABEL_GAP);
  const margin = finiteNonNegative(options.margin, DEFAULT_LABEL_MARGIN);
  const radius = finiteNonNegative(options.radius, 0);
  const lineHeight = Math.ceil(fontSize * NODE_LABEL_LINE_HEIGHT);
  const top = options.y - lineHeight / 2;
  const estimatedWidth = estimateLabelWidth(options.label, fontSize);

  const rightStart = options.x + radius + gap;
  const rightSpace = options.viewportWidth - margin - rightStart;
  const leftEnd = options.x - radius - gap;
  const leftSpace = leftEnd - margin;

  const fitsRight = rightSpace >= estimatedWidth;
  const fitsLeft = leftSpace >= estimatedWidth;
  const placeLeft = !fitsRight && fitsLeft;

  if (placeLeft) {
    return {
      side: 'left',
      left: margin,
      top,
      width: Math.max(0, leftSpace),
      lineHeight,
      textAlign: 'right',
    };
  }

  return {
    side: 'right',
    left: rightStart,
    top,
    width: Math.max(0, rightSpace),
    lineHeight,
    textAlign: 'left',
  };
}
