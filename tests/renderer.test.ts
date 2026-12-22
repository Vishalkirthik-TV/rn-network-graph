import {
  computeEdgeGeometry,
  computeEdgeLabelLayout,
  computeNodeLabelLayout,
  DEFAULT_ARROW_GAP,
  DEFAULT_ARROW_SIZE,
  DEFAULT_LABEL_MARGIN,
  DEFAULT_NODE_LABEL_GAP,
  edgeArrowPath,
  estimateLabelWidth,
} from '../src/renderer/geometry';
import {
  DEFAULT_NETWORK_GRAPH_THEME,
  resolveNetworkGraphTheme,
  THEME_PRESETS,
} from '../src/renderer/theme';
import type {
  NetworkGraphTheme,
  NetworkGraphThemeInput,
} from '../src/renderer/theme';

describe('network graph theme', () => {
  it('exposes frozen defaults and resolves them when no overrides are given', () => {
    expect(Object.isFrozen(DEFAULT_NETWORK_GRAPH_THEME)).toBe(true);

    const resolved = resolveNetworkGraphTheme();
    expect(resolved).toEqual(DEFAULT_NETWORK_GRAPH_THEME);
    expect(resolveNetworkGraphTheme(null)).toEqual(DEFAULT_NETWORK_GRAPH_THEME);
    expect(resolveNetworkGraphTheme({})).toEqual(DEFAULT_NETWORK_GRAPH_THEME);
    expect(resolved).not.toBe(DEFAULT_NETWORK_GRAPH_THEME);
    expect(Object.isFrozen(resolved)).toBe(true);
  });

  it('keeps valid overrides and falls back for invalid colours', () => {
    const overrides: Partial<NetworkGraphTheme> = {
      background: '#000000',
      node: '#112233',
      label: '#FFFFFF',
      edge: '#445566',
      edgeLabel: '#778899',
      edgeOpacity: 0.6,
      edgeWidth: 2.5,
      labelFontSize: 13,
      edgeLabelFontSize: 12,
    };

    expect(resolveNetworkGraphTheme(overrides)).toEqual(overrides);

    const guarded = resolveNetworkGraphTheme({
      background: '',
      node: '   ',
      label: 42 as unknown as string,
      edge: null as unknown as string,
      edgeLabel: undefined,
    });
    expect(guarded.background).toBe(DEFAULT_NETWORK_GRAPH_THEME.background);
    expect(guarded.node).toBe(DEFAULT_NETWORK_GRAPH_THEME.node);
    expect(guarded.label).toBe(DEFAULT_NETWORK_GRAPH_THEME.label);
    expect(guarded.edge).toBe(DEFAULT_NETWORK_GRAPH_THEME.edge);
    expect(guarded.edgeLabel).toBe(DEFAULT_NETWORK_GRAPH_THEME.edgeLabel);
  });

  it('clamps opacity and guards numeric sizes', () => {
    expect(resolveNetworkGraphTheme({ edgeOpacity: 5 }).edgeOpacity).toBe(1);
    expect(resolveNetworkGraphTheme({ edgeOpacity: -1 }).edgeOpacity).toBe(0);
    expect(
      resolveNetworkGraphTheme({ edgeOpacity: Number.NaN }).edgeOpacity,
    ).toBe(DEFAULT_NETWORK_GRAPH_THEME.edgeOpacity);

    const tiny = resolveNetworkGraphTheme({
      edgeWidth: -3,
      labelFontSize: 0,
      edgeLabelFontSize: -2,
    });
    expect(tiny.edgeWidth).toBe(0);
    expect(tiny.labelFontSize).toBe(1);
    expect(tiny.edgeLabelFontSize).toBe(1);

    const nonNumeric = resolveNetworkGraphTheme({
      edgeWidth: Number.POSITIVE_INFINITY,
      labelFontSize: '12' as unknown as number,
      edgeLabelFontSize: Number.NaN,
    });
    expect(nonNumeric.edgeWidth).toBe(DEFAULT_NETWORK_GRAPH_THEME.edgeWidth);
    expect(nonNumeric.labelFontSize).toBe(
      DEFAULT_NETWORK_GRAPH_THEME.labelFontSize,
    );
    expect(nonNumeric.edgeLabelFontSize).toBe(
      DEFAULT_NETWORK_GRAPH_THEME.edgeLabelFontSize,
    );
  });

  it('resolves theme presets by name and keeps the default for unknown names', () => {
    expect(Object.isFrozen(THEME_PRESETS)).toBe(true);
    expect(THEME_PRESETS.dark).toBe(DEFAULT_NETWORK_GRAPH_THEME);
    for (const name of ['dark', 'light', 'midnight'] as const) {
      expect(Object.isFrozen(THEME_PRESETS[name])).toBe(true);
      expect(resolveNetworkGraphTheme(name)).toBe(THEME_PRESETS[name]);
    }

    const light = resolveNetworkGraphTheme('light');
    expect(light.background).toBe('#F8FAFC');
    expect(light.label).toBe('#1E293B');

    const unknown = 'solarized' as unknown as NetworkGraphThemeInput;
    expect(resolveNetworkGraphTheme(unknown)).toEqual(
      DEFAULT_NETWORK_GRAPH_THEME,
    );

    // Presets can be spread into partial overrides.
    const custom = resolveNetworkGraphTheme({
      ...THEME_PRESETS.light,
      node: '#0EA5E9',
    });
    expect(custom.background).toBe('#F8FAFC');
    expect(custom.node).toBe('#0EA5E9');
    expect(THEME_PRESETS.light.node).toBe('#2563EB');
  });
});

describe('edge geometry', () => {
  it('draws undirected edges centre to centre with a midpoint label anchor', () => {
    const geometry = computeEdgeGeometry(
      { x: 10, y: 20, radius: 5 },
      { x: 110, y: 70, radius: 10 },
    );

    expect(geometry).not.toBeNull();
    expect(geometry).toMatchObject({
      x1: 10,
      y1: 20,
      x2: 110,
      y2: 70,
      labelX: 60,
      labelY: 45,
      arrow: null,
    });
    expect(geometry!.length).toBeCloseTo(Math.hypot(100, 50), 12);
    expect(geometry!.centerDistance).toBeCloseTo(geometry!.length, 12);
  });

  it('returns null for coincident nodes or non-finite coordinates', () => {
    expect(
      computeEdgeGeometry({ x: 5, y: 5, radius: 2 }, { x: 5, y: 5, radius: 2 }),
    ).toBeNull();
    expect(
      computeEdgeGeometry(
        { x: Number.NaN, y: 0, radius: 0 },
        { x: 10, y: 0, radius: 0 },
      ),
    ).toBeNull();
    expect(
      computeEdgeGeometry(
        { x: 0, y: 0, radius: 0 },
        { x: 0.2, y: 0, radius: 0 },
      ),
    ).toBeNull();
  });

  it('trims directed edges at the target dot and builds a symmetric arrowhead', () => {
    const geometry = computeEdgeGeometry(
      { x: 0, y: 0, radius: 6 },
      { x: 100, y: 0, radius: 10 },
      { directed: true },
    );

    expect(geometry).not.toBeNull();
    const arrow = geometry!.arrow!;
    expect(arrow).not.toBeNull();
    const trim = 10 + DEFAULT_ARROW_GAP;
    expect(geometry!.x2).toBeCloseTo(100 - trim, 12);
    expect(geometry!.y2).toBe(0);
    expect(geometry!.length).toBeCloseTo(100 - trim, 12);
    expect(geometry!.labelX).toBe(50);
    expect(geometry!.labelY).toBe(0);

    expect(arrow.tip.x).toBeCloseTo(geometry!.x2, 12);
    expect(arrow.tip.y).toBeCloseTo(geometry!.y2, 12);

    // Arrow points along +x, so base and wings share the tip's y symmetry.
    const baseX = geometry!.x2 - DEFAULT_ARROW_SIZE;
    expect(arrow.left.x).toBeCloseTo(baseX, 12);
    expect(arrow.right.x).toBeCloseTo(baseX, 12);
    expect(arrow.left.y).toBeCloseTo(-arrow.right.y, 12);
    expect(arrow.left.y).toBeGreaterThan(0);

    const wing = Math.hypot(
      arrow.left.x - arrow.right.x,
      arrow.left.y - arrow.right.y,
    );
    expect(wing).toBeCloseTo(DEFAULT_ARROW_SIZE * 1.1, 12);
  });

  it('orients diagonal arrowheads along the edge direction', () => {
    const geometry = computeEdgeGeometry(
      { x: 0, y: 0, radius: 0 },
      { x: 30, y: 40, radius: 0 },
      { directed: true, arrowSize: 8, arrowGap: 2 },
    );

    expect(geometry).not.toBeNull();
    const arrow = geometry!.arrow!;
    // Unit direction (0.6, 0.8), tip trimmed 2 px before the target centre.
    expect(arrow.tip.x).toBeCloseTo(30 - 0.6 * 2, 12);
    expect(arrow.tip.y).toBeCloseTo(40 - 0.8 * 2, 12);
    expect(geometry!.length).toBeCloseTo(48, 12);

    const base = { x: arrow.tip.x - 0.6 * 8, y: arrow.tip.y - 0.8 * 8 };
    expect(arrow.left.x).toBeCloseTo(base.x - 0.8 * 4.4, 12);
    expect(arrow.left.y).toBeCloseTo(base.y + 0.6 * 4.4, 12);
    expect(arrow.right.x).toBeCloseTo(base.x + 0.8 * 4.4, 12);
    expect(arrow.right.y).toBeCloseTo(base.y - 0.6 * 4.4, 12);

    // Wings are symmetric around the edge axis, lie perpendicular to it at
    // the base, and the arrowhead extends exactly `arrowSize` px back from the tip.
    const axis = { x: 0.6, y: 0.8 };
    for (const wingTip of [arrow.left, arrow.right]) {
      const dx = wingTip.x - arrow.tip.x;
      const dy = wingTip.y - arrow.tip.y;
      expect(dx * axis.x + dy * axis.y).toBeCloseTo(-8, 12);
      expect(Math.hypot(dx, dy)).toBeCloseTo(Math.hypot(8, 4.4), 12);
    }
    expect(arrow.left.x + arrow.right.x).toBeCloseTo(2 * base.x, 12);
    expect(arrow.left.y + arrow.right.y).toBeCloseTo(2 * base.y, 12);
  });

  it('shrinks the arrowhead on short edges and skips edges with no room left', () => {
    const short = computeEdgeGeometry(
      { x: 0, y: 0, radius: 0 },
      { x: 10, y: 0, radius: 2 },
      { directed: true, arrowSize: 8, arrowGap: 2 },
    );
    expect(short).not.toBeNull();
    expect(short!.length).toBeCloseTo(6, 12);
    const expectedSize = Math.min(8, Math.max(1, 6 * 0.6));
    expect(short!.arrow!.tip.x - short!.arrow!.left.x).toBeCloseTo(
      expectedSize,
      12,
    );

    expect(
      computeEdgeGeometry(
        { x: 0, y: 0, radius: 0 },
        { x: 5, y: 0, radius: 4 },
        { directed: true },
      ),
    ).toBeNull();
  });

  it('guards invalid target radii and options', () => {
    const geometry = computeEdgeGeometry(
      { x: 0, y: 0, radius: 0 },
      { x: 50, y: 0, radius: Number.NaN },
      { directed: true, arrowSize: Number.NaN, arrowGap: -5 },
    );

    expect(geometry).not.toBeNull();
    expect(geometry!.x2).toBeCloseTo(50 - DEFAULT_ARROW_GAP, 12);
    expect(geometry!.arrow!.tip.x - geometry!.arrow!.left.x).toBeCloseTo(
      DEFAULT_ARROW_SIZE,
      12,
    );
  });

  it('serialises arrowheads as rounded SVG triangle paths', () => {
    expect(
      edgeArrowPath({
        tip: { x: 88, y: 0 },
        left: { x: 80, y: 4.4 },
        right: { x: 80, y: -4.4 },
      }),
    ).toBe('M 88 0 L 80 4.4 L 80 -4.4 Z');

    expect(
      edgeArrowPath({
        tip: { x: 1.234, y: 2.3456 },
        left: { x: 3.4567, y: 4 },
        right: { x: 5, y: 6 },
      }),
    ).toBe('M 1.23 2.35 L 3.46 4 L 5 6 Z');
  });
});

describe('label layout', () => {
  it('centres edge label pills on the edge midpoint', () => {
    const layout = computeEdgeLabelLayout(
      'uses',
      { labelX: 60, labelY: 45 },
      10,
    );

    expect(layout.width).toBeCloseTo(4 * 10 * 0.6 + 12, 12);
    expect(layout.height).toBeCloseTo(15, 12);
    expect(layout.x).toBeCloseTo(60 - layout.width / 2, 12);
    expect(layout.y).toBeCloseTo(45 - layout.height / 2, 12);
    expect(layout.textX).toBe(60);
    expect(layout.textY).toBeCloseTo(48.5, 12);
    expect(layout.fontSize).toBe(10);
  });

  it('keeps a minimum pill width and guards the font size', () => {
    const layout = computeEdgeLabelLayout('', { labelX: 0, labelY: 0 }, 10);
    expect(layout.width).toBe(16);

    const guarded = computeEdgeLabelLayout(
      'label',
      { labelX: 10, labelY: 10 },
      Number.NaN,
    );
    expect(guarded.fontSize).toBe(10);
  });

  it('estimates label widths from the character count', () => {
    expect(estimateLabelWidth('Core', 11)).toBeCloseTo(4 * 11 * 0.58, 12);
    expect(estimateLabelWidth('', 11)).toBe(0);
  });

  it('places node labels on the right when they fit', () => {
    const layout = computeNodeLabelLayout({
      x: 100,
      y: 100,
      radius: 6,
      label: 'Label',
      fontSize: 11,
      viewportWidth: 400,
    });

    expect(layout.side).toBe('right');
    expect(layout.left).toBe(100 + 6 + DEFAULT_NODE_LABEL_GAP);
    expect(layout.top).toBe(100 - Math.ceil(11 * 1.45) / 2);
    expect(layout.lineHeight).toBe(Math.ceil(11 * 1.45));
    expect(layout.width).toBe(
      400 - DEFAULT_LABEL_MARGIN - (100 + 6 + DEFAULT_NODE_LABEL_GAP),
    );
    expect(layout.textAlign).toBe('left');
  });

  it('flips node labels to the left near the right edge', () => {
    const layout = computeNodeLabelLayout({
      x: 170,
      y: 150,
      radius: 6,
      label: 'LongLabel',
      fontSize: 11,
      viewportWidth: 200,
    });

    expect(layout.side).toBe('left');
    expect(layout.left).toBe(DEFAULT_LABEL_MARGIN);
    expect(layout.width).toBe(170 - 6 - DEFAULT_NODE_LABEL_GAP - DEFAULT_LABEL_MARGIN);
    expect(layout.textAlign).toBe('right');
    const estimated = estimateLabelWidth('LongLabel', 11);
    expect(layout.width).toBeGreaterThanOrEqual(estimated);
  });

  it('falls back to the right side when neither side has enough room', () => {
    const layout = computeNodeLabelLayout({
      x: 15,
      y: 40,
      radius: 6,
      label: 'A very long label',
      fontSize: 11,
      viewportWidth: 30,
    });

    expect(layout.side).toBe('right');
    expect(layout.left).toBe(15 + 6 + DEFAULT_NODE_LABEL_GAP);
    expect(layout.width).toBe(0);
  });

  it('guards invalid sizes, gaps and margins', () => {
    const layout = computeNodeLabelLayout({
      x: 100,
      y: 50,
      radius: -4,
      label: 'Hi',
      fontSize: Number.NaN,
      viewportWidth: 300,
      gap: -10,
      margin: Number.NaN,
    });

    expect(layout.lineHeight).toBe(Math.ceil(11 * 1.45));
    expect(layout.left).toBe(100 + DEFAULT_NODE_LABEL_GAP);
  });
});
