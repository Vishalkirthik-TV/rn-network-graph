/**
 * Colours and typography used by the default `<NetworkGraph />` rendering.
 *
 * All fields are optional when passed as `theme` to `<NetworkGraph />`;
 * anything left out falls back to {@link DEFAULT_NETWORK_GRAPH_THEME}.
 */
export interface NetworkGraphTheme {
  /** Canvas background colour. */
  background: string;
  /** Default fill for nodes that do not set their own `color`. */
  node: string;
  /** Colour of node labels. */
  label: string;
  /** Default stroke colour for edges that do not set their own `color`. */
  edge: string;
  /** Colour of edge labels. */
  edgeLabel: string;
  /** Opacity of edge lines and arrowheads, between 0 and 1. */
  edgeOpacity: number;
  /** Stroke width of edge lines, in pixels. */
  edgeWidth: number;
  /** Font size of node labels, in pixels. */
  labelFontSize: number;
  /** Font size of edge labels, in pixels. */
  edgeLabelFontSize: number;
}

/** Default dark theme: small coloured dots, muted edges and light labels. */
export const DEFAULT_NETWORK_GRAPH_THEME: Readonly<NetworkGraphTheme> =
  Object.freeze({
    background: '#0F141C',
    node: '#7DD3FC',
    label: '#D7E1EE',
    edge: '#7C8DA6',
    edgeLabel: '#B6C2D2',
    edgeOpacity: 0.36,
    edgeWidth: 1.25,
    labelFontSize: 11,
    edgeLabelFontSize: 10,
  });

function resolveColor(value: unknown, fallback: string): string {
  return typeof value === 'string' && value.trim().length > 0 ? value : fallback;
}

function finiteOr(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * Merges theme overrides over the defaults and guards against unusable
 * values. Empty or non-string colours fall back to the defaults, opacity is
 * clamped to `[0, 1]` and sizes stay finite and non-negative.
 */
export function resolveNetworkGraphTheme(
  overrides?: Partial<NetworkGraphTheme> | null,
): Readonly<NetworkGraphTheme> {
  const source = overrides ?? {};
  return Object.freeze({
    background: resolveColor(
      source.background,
      DEFAULT_NETWORK_GRAPH_THEME.background,
    ),
    node: resolveColor(source.node, DEFAULT_NETWORK_GRAPH_THEME.node),
    label: resolveColor(source.label, DEFAULT_NETWORK_GRAPH_THEME.label),
    edge: resolveColor(source.edge, DEFAULT_NETWORK_GRAPH_THEME.edge),
    edgeLabel: resolveColor(
      source.edgeLabel,
      DEFAULT_NETWORK_GRAPH_THEME.edgeLabel,
    ),
    edgeOpacity: clamp(
      finiteOr(source.edgeOpacity, DEFAULT_NETWORK_GRAPH_THEME.edgeOpacity),
      0,
      1,
    ),
    edgeWidth: Math.max(
      0,
      finiteOr(source.edgeWidth, DEFAULT_NETWORK_GRAPH_THEME.edgeWidth),
    ),
    labelFontSize: Math.max(
      1,
      finiteOr(source.labelFontSize, DEFAULT_NETWORK_GRAPH_THEME.labelFontSize),
    ),
    edgeLabelFontSize: Math.max(
      1,
      finiteOr(
        source.edgeLabelFontSize,
        DEFAULT_NETWORK_GRAPH_THEME.edgeLabelFontSize,
      ),
    ),
  });
}
