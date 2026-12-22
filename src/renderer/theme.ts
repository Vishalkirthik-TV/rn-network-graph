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

/** Name of a built-in theme preset in {@link THEME_PRESETS}. */
export type ThemePresetName = 'dark' | 'light' | 'midnight';

/**
 * A theme preset name, or partial overrides merged over the default theme.
 */
export type NetworkGraphThemeInput = ThemePresetName | Partial<NetworkGraphTheme>;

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

/**
 * Named themes that can be passed directly as `theme="light"` or spread to
 * build a custom variant: `{ ...THEME_PRESETS.light, node: '#0EA5E9' }`.
 *
 * - `dark` — the default dark theme.
 * - `light` — dark ink and blue nodes on an off-white canvas.
 * - `midnight` — violet nodes on a deep indigo canvas.
 */
export const THEME_PRESETS: Readonly<
  Record<ThemePresetName, Readonly<NetworkGraphTheme>>
> = Object.freeze({
  dark: DEFAULT_NETWORK_GRAPH_THEME,
  light: Object.freeze({
    background: '#F8FAFC',
    node: '#2563EB',
    label: '#1E293B',
    edge: '#64748B',
    edgeLabel: '#475569',
    edgeOpacity: 0.45,
    edgeWidth: 1.25,
    labelFontSize: 11,
    edgeLabelFontSize: 10,
  }),
  midnight: Object.freeze({
    background: '#0B1020',
    node: '#C084FC',
    label: '#E2E8F0',
    edge: '#8792B8',
    edgeLabel: '#C7D2FE',
    edgeOpacity: 0.4,
    edgeWidth: 1.25,
    labelFontSize: 11,
    edgeLabelFontSize: 10,
  }),
});

/** `true` for the name of a built-in theme preset. */
export function isThemePresetName(value: unknown): value is ThemePresetName {
  return (
    typeof value === 'string' &&
    Object.prototype.hasOwnProperty.call(THEME_PRESETS, value)
  );
}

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
 * Resolves a theme preset name, or merges theme overrides over the default
 * theme, guarding against unusable values. Unknown preset names fall back to
 * the default theme. Empty or non-string colours fall back to the defaults,
 * opacity is clamped to `[0, 1]` and sizes stay finite and non-negative.
 */
export function resolveNetworkGraphTheme(
  overrides?: NetworkGraphThemeInput | null,
): Readonly<NetworkGraphTheme> {
  if (isThemePresetName(overrides)) {
    return THEME_PRESETS[overrides];
  }
  const source: Partial<NetworkGraphTheme> =
    typeof overrides === 'object' && overrides !== null ? overrides : {};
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
