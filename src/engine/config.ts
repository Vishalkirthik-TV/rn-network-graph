import type { ForceConfig, ForcePresetName } from './types';

/**
 * Default force configuration.
 *
 * Tuned for graphs on phone-sized viewports (roughly 320–430 px wide).
 * Spread a graph out by increasing `repulsion` or `linkDistance`; make it
 * more compact by increasing `gravity`.
 */
export const DEFAULT_FORCE_CONFIG: Readonly<ForceConfig> = Object.freeze({
  repulsion: 300,
  linkDistance: 100,
  linkStrength: 0.08,
  gravity: 0.006,
  damping: 0.85,
  // Matches the small-dot default rendering (<NetworkGraph /> draws dots of
  // this radius when a node has no `radius` of its own).
  nodeRadius: 6,
  collisionPadding: 8,
  alphaDecay: 0.0228,
  alphaMin: 0.001,
  seed: 1,
});

/**
 * Named force configurations for common layouts. Each preset is a complete,
 * frozen {@link ForceConfig}; individual fields can still be overridden on
 * top of it through `config`.
 *
 * - `balanced` — the default tuning.
 * - `compact` — shorter links and stronger gravity for tight, small graphs.
 * - `clustered` — short, stiff links keep connected groups tightly packed.
 * - `spread` — longer links and stronger repulsion for airy layouts.
 */
export const FORCE_PRESETS: Readonly<
  Record<ForcePresetName, Readonly<ForceConfig>>
> = Object.freeze({
  balanced: DEFAULT_FORCE_CONFIG,
  compact: Object.freeze({
    ...DEFAULT_FORCE_CONFIG,
    repulsion: 170,
    linkDistance: 62,
    linkStrength: 0.12,
    gravity: 0.018,
  }),
  clustered: Object.freeze({
    ...DEFAULT_FORCE_CONFIG,
    repulsion: 380,
    linkDistance: 54,
    linkStrength: 0.22,
    gravity: 0.012,
  }),
  spread: Object.freeze({
    ...DEFAULT_FORCE_CONFIG,
    repulsion: 520,
    linkDistance: 150,
    linkStrength: 0.06,
    gravity: 0.0035,
  }),
});

/** `true` for the name of a built-in force preset. */
export function isForcePresetName(value: unknown): value is ForcePresetName {
  return (
    typeof value === 'string' &&
    Object.prototype.hasOwnProperty.call(FORCE_PRESETS, value)
  );
}

/** Resolves a preset name to its config, falling back to the default preset. */
export function resolveForcePreset(preset: unknown): Readonly<ForceConfig> {
  return isForcePresetName(preset)
    ? FORCE_PRESETS[preset]
    : DEFAULT_FORCE_CONFIG;
}

function finiteOr(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * Merges `overrides` over a base config and guards against unusable values.
 *
 * Non-numeric or non-finite entries fall back to the base value. Values
 * outside their sensible range are clamped: strengths and paddings cannot go
 * negative, `damping` is kept between 0 and 1, and `alphaDecay` / `alphaMin`
 * stay inside bounds that let the simulation actually cool down.
 */
function mergeForceConfig(
  base: Readonly<ForceConfig>,
  overrides?: Partial<ForceConfig> | null,
): ForceConfig {
  const source = overrides ?? {};
  return {
    repulsion: Math.max(0, finiteOr(source.repulsion, base.repulsion)),
    linkDistance: Math.max(0, finiteOr(source.linkDistance, base.linkDistance)),
    linkStrength: Math.max(0, finiteOr(source.linkStrength, base.linkStrength)),
    gravity: Math.max(0, finiteOr(source.gravity, base.gravity)),
    damping: clamp(finiteOr(source.damping, base.damping), 0, 1),
    nodeRadius: Math.max(0, finiteOr(source.nodeRadius, base.nodeRadius)),
    collisionPadding: Math.max(
      0,
      finiteOr(source.collisionPadding, base.collisionPadding),
    ),
    alphaDecay: clamp(
      finiteOr(source.alphaDecay, base.alphaDecay),
      0.000001,
      0.999999,
    ),
    alphaMin: clamp(finiteOr(source.alphaMin, base.alphaMin), 0.000001, 0.5),
    seed: finiteOr(source.seed, base.seed),
  };
}

/**
 * Merges partial config over the defaults and guards against unusable values.
 *
 * Non-numeric or non-finite entries fall back to the default. Values outside
 * their sensible range are clamped: strengths and paddings cannot go negative,
 * `damping` is kept between 0 and 1, and `alphaDecay` / `alphaMin` stay inside
 * bounds that let the simulation actually cool down.
 */
export function resolveForceConfig(
  overrides?: Partial<ForceConfig> | null,
): ForceConfig {
  return mergeForceConfig(DEFAULT_FORCE_CONFIG, overrides);
}

/**
 * Resolves a force preset (falling back to the default) and merges `overrides`
 * on top of it. Invalid override values fall back to the preset's value.
 */
export function resolvePresetForceConfig(
  preset: unknown,
  overrides?: Partial<ForceConfig> | null,
): ForceConfig {
  return mergeForceConfig(resolveForcePreset(preset), overrides);
}
