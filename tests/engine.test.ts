import {
  applyGravity,
  applyLinkForces,
  applyRepulsion,
  DEFAULT_FORCE_CONFIG,
  FORCE_PRESETS,
  resetForces,
  resolveCollisions,
  resolveForceConfig,
  resolvePresetForceConfig,
} from '../src/engine';
import type {
  ForceConfig,
  ForcePresetName,
  SimulationEdge,
  SimulationNode,
} from '../src/engine';

function makeNode(
  id: string,
  x: number,
  y: number,
  radius = 16,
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
): SimulationEdge {
  return {
    id,
    edge: { id, source: source.id, target: target.id },
    source,
    target,
  };
}

describe('force configuration', () => {
  it('exposes frozen defaults and resolves them when no overrides are given', () => {
    expect(Object.isFrozen(DEFAULT_FORCE_CONFIG)).toBe(true);

    expect(resolveForceConfig()).toEqual(DEFAULT_FORCE_CONFIG);
    expect(resolveForceConfig(null)).toEqual(DEFAULT_FORCE_CONFIG);
    expect(resolveForceConfig({})).toEqual(DEFAULT_FORCE_CONFIG);
    expect(resolveForceConfig()).not.toBe(DEFAULT_FORCE_CONFIG);
  });

  it('keeps valid overrides', () => {
    const resolved = resolveForceConfig({
      repulsion: 420,
      linkDistance: 140,
      linkStrength: 0.12,
      gravity: 0.01,
      damping: 0.7,
      nodeRadius: 22,
      collisionPadding: 12,
      alphaDecay: 0.03,
      alphaMin: 0.002,
      seed: -7.5,
    });

    expect(resolved).toEqual({
      repulsion: 420,
      linkDistance: 140,
      linkStrength: 0.12,
      gravity: 0.01,
      damping: 0.7,
      nodeRadius: 22,
      collisionPadding: 12,
      alphaDecay: 0.03,
      alphaMin: 0.002,
      seed: -7.5,
    });
    expect(DEFAULT_FORCE_CONFIG.repulsion).toBe(300);
  });

  it('falls back to defaults for non-numeric or non-finite values', () => {
    const resolved = resolveForceConfig({
      repulsion: Number.NaN,
      linkDistance: Number.POSITIVE_INFINITY,
      linkStrength: '0.5' as unknown as number,
      gravity: null as unknown as number,
      damping: undefined,
      nodeRadius: Number.NEGATIVE_INFINITY,
      collisionPadding: '8' as unknown as number,
      alphaDecay: Number.NaN,
      alphaMin: '0.01' as unknown as number,
      seed: Number.NaN,
    });

    expect(resolved).toEqual(DEFAULT_FORCE_CONFIG);
  });

  it('clamps out-of-range values to usable bounds', () => {
    const resolved = resolveForceConfig({
      repulsion: -10,
      linkDistance: -1,
      linkStrength: -0.5,
      gravity: -2,
      damping: 4,
      nodeRadius: -3,
      collisionPadding: -4,
      alphaDecay: 0,
      alphaMin: 0,
      seed: 0,
    });

    expect(resolved).toEqual({
      repulsion: 0,
      linkDistance: 0,
      linkStrength: 0,
      gravity: 0,
      damping: 1,
      nodeRadius: 0,
      collisionPadding: 0,
      alphaDecay: 0.000001,
      alphaMin: 0.000001,
      seed: 0,
    });

    const low = resolveForceConfig({
      damping: -1,
      alphaDecay: 5,
      alphaMin: 99,
    } as Partial<ForceConfig>);

    expect(low.damping).toBe(0);
    expect(low.alphaDecay).toBe(0.999999);
    expect(low.alphaMin).toBe(0.5);
  });
});

describe('force presets', () => {
  it('exposes frozen presets with balanced as the default', () => {
    const names: ForcePresetName[] = [
      'balanced',
      'compact',
      'clustered',
      'spread',
    ];
    expect(Object.keys(FORCE_PRESETS).sort()).toEqual([...names].sort());
    expect(Object.isFrozen(FORCE_PRESETS)).toBe(true);
    expect(FORCE_PRESETS.balanced).toBe(DEFAULT_FORCE_CONFIG);
    for (const name of names) {
      const preset = FORCE_PRESETS[name];
      expect(Object.isFrozen(preset)).toBe(true);
      expect(resolveForceConfig(preset)).toEqual(preset);
    }
    expect(FORCE_PRESETS.compact.linkDistance).toBeLessThan(
      DEFAULT_FORCE_CONFIG.linkDistance,
    );
    expect(FORCE_PRESETS.spread.linkDistance).toBeGreaterThan(
      DEFAULT_FORCE_CONFIG.linkDistance,
    );
    expect(FORCE_PRESETS.clustered.linkStrength).toBeGreaterThan(
      DEFAULT_FORCE_CONFIG.linkStrength,
    );
  });

  it('merges overrides over a preset and falls back to the preset for invalid values', () => {
    const compact = FORCE_PRESETS.compact;
    const resolved = resolvePresetForceConfig('compact', {
      seed: 4,
      gravity: Number.NaN,
      repulsion: -5,
    });
    expect(resolved.seed).toBe(4);
    expect(resolved.gravity).toBe(compact.gravity);
    expect(resolved.repulsion).toBe(0);
    expect(resolved.linkDistance).toBe(compact.linkDistance);
    expect(resolved).not.toBe(compact);
  });

  it('falls back to the default preset for unknown names', () => {
    const unknown = 'no-such-preset' as unknown as ForcePresetName;
    expect(resolvePresetForceConfig(undefined)).toEqual(DEFAULT_FORCE_CONFIG);
    expect(resolvePresetForceConfig(unknown)).toEqual(DEFAULT_FORCE_CONFIG);
    expect(resolvePresetForceConfig('toString')).toEqual(DEFAULT_FORCE_CONFIG);
    expect(
      resolvePresetForceConfig(unknown, { seed: 9 }).seed,
    ).toBe(9);
  });
});

describe('force primitives', () => {
  it('resetForces clears both accumulators', () => {
    const a = makeNode('a', 0, 0);
    const b = makeNode('b', 10, 0);
    a.forceX = 3;
    a.forceY = -4;
    b.forceX = 1;
    b.forceY = 2;

    resetForces([a, b]);

    expect([a.forceX, a.forceY, b.forceX, b.forceY]).toEqual([0, 0, 0, 0]);
  });

  it('applyRepulsion pushes a pair apart equally and in opposite directions', () => {
    const a = makeNode('a', 0, 0);
    const b = makeNode('b', 10, 0);

    // weight = (356 * 1) / (10² + 16²) = 1, so the force magnitude is dx = 10.
    applyRepulsion([a, b], 356, 1);

    expect(a.forceX).toBeCloseTo(-10, 12);
    expect(a.forceY).toBe(0);
    expect(b.forceX).toBeCloseTo(10, 12);
    expect(b.forceY).toBe(0);
    expect(a.forceX + b.forceX).toBeCloseTo(0, 12);
  });

  it('applyRepulsion scales with heat and strength', () => {
    const strong = makeNode('a', 0, 0);
    const strongB = makeNode('b', 10, 0);
    applyRepulsion([strong, strongB], 712, 0.5);

    expect(strong.forceX).toBeCloseTo(-10, 12);
    expect(strongB.forceX).toBeCloseTo(10, 12);

    const cold = makeNode('a', 0, 0);
    const coldB = makeNode('b', 10, 0);
    applyRepulsion([cold, coldB], 300, 0);
    expect([cold.forceX, cold.forceY, coldB.forceX, coldB.forceY]).toEqual([
      0, 0, 0, 0,
    ]);

    const weak = makeNode('a', 0, 0);
    const weakB = makeNode('b', 10, 0);
    applyRepulsion([weak, weakB], 0, 1);
    expect([weak.forceX, weakB.forceX]).toEqual([0, 0]);
  });

  it('applyRepulsion works along any axis and skips coincident pairs', () => {
    const a = makeNode('a', 0, 0);
    const b = makeNode('b', 0, -20);
    applyRepulsion([a, b], 356, 1);

    expect(a.forceX).toBe(0);
    expect(b.forceX).toBe(0);
    expect(a.forceY).toBeGreaterThan(0);
    expect(b.forceY).toBeLessThan(0);
    expect(a.forceY + b.forceY).toBeCloseTo(0, 12);

    const c = makeNode('c', 5, 5);
    const d = makeNode('d', 5, 5);
    const e = makeNode('e', 200, 5);
    applyRepulsion([c, d, e], 300, 1);
    expect(Number.isFinite(c.forceX)).toBe(true);
    expect(Number.isFinite(c.forceY)).toBe(true);
    expect(Number.isFinite(d.forceX)).toBe(true);
    expect(Number.isFinite(e.forceX)).toBe(true);
    expect(c.forceX).toBeLessThan(0);
    expect(d.forceX).toBe(c.forceX);
    expect(c.forceX + d.forceX + e.forceX).toBeCloseTo(0, 12);
  });

  it('applyRepulsion keeps the total force on the system at zero', () => {
    const nodes = [
      makeNode('a', 0, 0),
      makeNode('b', 50, 0),
      makeNode('c', 20, 60),
      makeNode('d', -30, 15),
    ];
    applyRepulsion(nodes, 300, 0.8);

    const sumX = nodes.reduce((sum, node) => sum + node.forceX, 0);
    const sumY = nodes.reduce((sum, node) => sum + node.forceY, 0);
    expect(sumX).toBeCloseTo(0, 10);
    expect(sumY).toBeCloseTo(0, 10);
  });

  it('applyLinkForces pulls stretched edges together and pushes compressed edges apart', () => {
    const s1 = makeNode('s1', 0, 0);
    const t1 = makeNode('t1', 200, 0);
    applyLinkForces([makeEdge('e1', s1, t1)], 100, 0.08, 1);
    // force = (200 - 100) * 0.08 / 200 = 0.04; fx = 200 * 0.04 = 8.
    expect(s1.forceX).toBeCloseTo(8, 12);
    expect(s1.forceY).toBe(0);
    expect(t1.forceX).toBeCloseTo(-8, 12);
    expect(t1.forceY).toBe(0);

    const s2 = makeNode('s2', 0, 0);
    const t2 = makeNode('t2', 50, 0);
    applyLinkForces([makeEdge('e2', s2, t2)], 100, 0.08, 1);
    // force = (50 - 100) * 0.08 / 50 = -0.08; fx = 50 * -0.08 = -4.
    expect(s2.forceX).toBeCloseTo(-4, 12);
    expect(t2.forceX).toBeCloseTo(4, 12);

    const s3 = makeNode('s3', 0, 0);
    const t3 = makeNode('t3', 100, 0);
    applyLinkForces([makeEdge('e3', s3, t3)], 100, 0.08, 1);
    expect([s3.forceX, s3.forceY, t3.forceX, t3.forceY]).toEqual([0, 0, 0, 0]);
  });

  it('applyLinkForces follows the edge direction on both axes', () => {
    const source = makeNode('s', 0, 0);
    const target = makeNode('t', 40, 30);
    applyLinkForces([makeEdge('e', source, target)], 100, 0.08, 1);

    // distance = 50, force = (50 - 100) * 0.08 / 50 = -0.08.
    expect(source.forceX).toBeCloseTo(-3.2, 12);
    expect(source.forceY).toBeCloseTo(-2.4, 12);
    expect(target.forceX).toBeCloseTo(3.2, 12);
    expect(target.forceY).toBeCloseTo(2.4, 12);
  });

  it('applyLinkForces handles coincident endpoints and zero heat', () => {
    const source = makeNode('s', 10, 10);
    const target = makeNode('t', 10, 10);
    applyLinkForces([makeEdge('e', source, target)], 100, 0.08, 1);

    expect(Number.isFinite(source.forceX)).toBe(true);
    expect(Number.isFinite(target.forceX)).toBe(true);
    expect(source.forceX).toBeLessThan(0);
    expect(target.forceX).toBeCloseTo(-source.forceX, 12);
    expect(source.forceX + target.forceX).toBeCloseTo(0, 12);
    expect(source.forceY).toBe(0);
    expect(target.forceY).toBe(0);

    const coldSource = makeNode('cs', 0, 0);
    const coldTarget = makeNode('ct', 200, 0);
    applyLinkForces([makeEdge('ce', coldSource, coldTarget)], 100, 0.08, 0);
    expect([coldSource.forceX, coldTarget.forceX]).toEqual([0, 0]);
  });

  it('applyGravity pulls nodes toward the centre in proportion to distance', () => {
    const a = makeNode('a', 130, 60);
    const b = makeNode('b', 70, 140);
    const centered = makeNode('c', 100, 100);

    applyGravity([a, b, centered], 100, 100, 0.1, 0.5);

    expect(a.forceX).toBeCloseTo(-1.5, 12);
    expect(a.forceY).toBeCloseTo(2, 12);
    expect(b.forceX).toBeCloseTo(1.5, 12);
    expect(b.forceY).toBeCloseTo(-2, 12);
    expect([centered.forceX, centered.forceY]).toEqual([0, 0]);
    expect(a.forceX + b.forceX).toBeCloseTo(0, 12);
    expect(a.forceY + b.forceY).toBeCloseTo(0, 12);
  });

  it('applyGravity does nothing without strength or heat', () => {
    const a = makeNode('a', 0, 0);
    applyGravity([a], 100, 100, 0, 1);
    expect([a.forceX, a.forceY]).toEqual([0, 0]);

    const b = makeNode('b', 0, 0);
    applyGravity([b], 100, 100, 0.5, 0);
    expect([b.forceX, b.forceY]).toEqual([0, 0]);
  });
});

describe('collision resolution', () => {
  it('separates overlapping nodes to the sum of radii plus padding', () => {
    const a = makeNode('a', 0, 0, 10);
    const b = makeNode('b', 15, 0, 10);

    resolveCollisions([a, b], 4);

    expect(a.x).toBeCloseTo(-4.5, 12);
    expect(a.y).toBe(0);
    expect(b.x).toBeCloseTo(19.5, 12);
    expect(b.y).toBe(0);
    expect(b.x - a.x).toBeCloseTo(24, 12);
    expect(a.x + b.x).toBeCloseTo(15, 12);
  });

  it('uses each node radius and leaves non-overlapping nodes alone', () => {
    const a = makeNode('a', 0, 0, 20);
    const b = makeNode('b', 30, 0, 10);
    const c = makeNode('c', 200, 0, 10);

    resolveCollisions([a, b, c], 5);

    // Minimum distance a-b is 20 + 10 + 5 = 35; they started 30 apart.
    expect(b.x - a.x).toBeCloseTo(35, 12);
    expect(c.x).toBe(200);
    expect(c.y).toBe(0);
  });

  it('separates coincident nodes deterministically along a finite direction', () => {
    const build = () => [makeNode('a', 10, 10, 5), makeNode('b', 10, 10, 5)];
    const first = build();
    const second = build();

    resolveCollisions(first, 2);
    resolveCollisions(second, 2);

    const [a, b] = first;
    expect(b!.x - a!.x).toBeCloseTo(12 * Math.cos(Math.PI * (3 - Math.sqrt(5)) * 2), 10);
    expect(b!.y - a!.y).toBeCloseTo(12 * Math.sin(Math.PI * (3 - Math.sqrt(5)) * 2), 10);
    expect(Math.hypot(b!.x - a!.x, b!.y - a!.y)).toBeCloseTo(12, 10);
    expect(a!.x + b!.x).toBeCloseTo(20, 12);
    expect(a!.y + b!.y).toBeCloseTo(20, 12);
    expect(first.map((node) => [node.x, node.y])).toEqual(
      second.map((node) => [node.x, node.y]),
    );
  });

  it('relaxes a chain of overlaps without overlap remaining', () => {
    const nodes = [
      makeNode('a', 0, 0, 10),
      makeNode('b', 1, 0, 10),
      makeNode('c', 2, 0, 10),
    ];

    resolveCollisions(nodes, 2, 64);

    for (let i = 0; i < nodes.length; i += 1) {
      for (let j = i + 1; j < nodes.length; j += 1) {
        const distance = Math.hypot(
          nodes[j]!.x - nodes[i]!.x,
          nodes[j]!.y - nodes[i]!.y,
        );
        expect(distance).toBeGreaterThanOrEqual(22 - 1e-6);
      }
    }
  });

  it('does nothing when disabled or given fewer than two nodes', () => {
    const a = makeNode('a', 0, 0, 10);
    const b = makeNode('b', 5, 0, 10);
    resolveCollisions([a, b], 2, 0);
    expect([a.x, b.x]).toEqual([0, 5]);

    resolveCollisions([a, b], 2, -3);
    expect([a.x, b.x]).toEqual([0, 5]);

    const single = makeNode('s', 1, 2, 10);
    resolveCollisions([single], 2);
    expect([single.x, single.y]).toEqual([1, 2]);
    expect([a.x, b.x]).toEqual([0, 5]);
  });

  it('keeps a pinned node in place and moves the free node by the full overlap', () => {
    const pinnedFirst = makeNode('a', 0, 0, 10);
    pinnedFirst.fixed = true;
    const free = makeNode('b', 15, 0, 10);
    resolveCollisions([pinnedFirst, free], 4);
    expect([pinnedFirst.x, pinnedFirst.y]).toEqual([0, 0]);
    expect(free.x).toBeCloseTo(24, 12);
    expect(free.y).toBe(0);

    const freeSecond = makeNode('a', 0, 0, 10);
    const pinnedSecond = makeNode('b', 15, 0, 10);
    pinnedSecond.fixed = true;
    resolveCollisions([freeSecond, pinnedSecond], 4);
    expect(freeSecond.x).toBeCloseTo(-9, 12);
    expect([pinnedSecond.x, pinnedSecond.y]).toEqual([15, 0]);
  });

  it('leaves two pinned nodes alone and separates coincident pinned/free pairs fully', () => {
    const pinnedA = makeNode('a', 5, 5, 10);
    const pinnedB = makeNode('b', 8, 5, 10);
    pinnedA.fixed = true;
    pinnedB.fixed = true;
    resolveCollisions([pinnedA, pinnedB], 4, 64);
    expect([pinnedA.x, pinnedA.y, pinnedB.x, pinnedB.y]).toEqual([5, 5, 8, 5]);

    const anchor = makeNode('a', 10, 10, 5);
    anchor.fixed = true;
    const free = makeNode('b', 10, 10, 5);
    resolveCollisions([anchor, free], 2, 64);
    expect([anchor.x, anchor.y]).toEqual([10, 10]);
    expect(Math.hypot(free.x - anchor.x, free.y - anchor.y)).toBeCloseTo(12, 10);
  });
});
