import type { ForceConfig } from './types';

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

function finiteOr(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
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
  const source = overrides ?? {};
  return {
    repulsion: Math.max(
      0,
      finiteOr(source.repulsion, DEFAULT_FORCE_CONFIG.repulsion),
    ),
    linkDistance: Math.max(
      0,
      finiteOr(source.linkDistance, DEFAULT_FORCE_CONFIG.linkDistance),
    ),
    linkStrength: Math.max(
      0,
      finiteOr(source.linkStrength, DEFAULT_FORCE_CONFIG.linkStrength),
    ),
    gravity: Math.max(
      0,
      finiteOr(source.gravity, DEFAULT_FORCE_CONFIG.gravity),
    ),
    damping: clamp(
      finiteOr(source.damping, DEFAULT_FORCE_CONFIG.damping),
      0,
      1,
    ),
    nodeRadius: Math.max(
      0,
      finiteOr(source.nodeRadius, DEFAULT_FORCE_CONFIG.nodeRadius),
    ),
    collisionPadding: Math.max(
      0,
      finiteOr(source.collisionPadding, DEFAULT_FORCE_CONFIG.collisionPadding),
    ),
    alphaDecay: clamp(
      finiteOr(source.alphaDecay, DEFAULT_FORCE_CONFIG.alphaDecay),
      0.000001,
      0.999999,
    ),
    alphaMin: clamp(
      finiteOr(source.alphaMin, DEFAULT_FORCE_CONFIG.alphaMin),
      0.000001,
      0.5,
    ),
    seed: finiteOr(source.seed, DEFAULT_FORCE_CONFIG.seed),
  };
}
