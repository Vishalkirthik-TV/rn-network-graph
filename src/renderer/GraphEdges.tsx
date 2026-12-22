import { Fragment } from 'react';
import { Path, Rect, Text as SvgText } from 'react-native-svg';
import { projectNode } from '../gestures/viewport';
import type { GraphViewport } from '../gestures/viewport';
import type { SimulationEdge } from '../engine/types';
import {
  computeEdgeGeometry,
  computeEdgeLabelLayout,
  DEFAULT_ARROW_GAP,
  DEFAULT_ARROW_SIZE,
  edgeArrowPath,
} from './geometry';
import type { EdgeLabelLayout } from './geometry';
import type { NetworkGraphTheme } from './theme';

export interface GraphEdgesProps {
  edges: readonly SimulationEdge[];
  theme: Readonly<NetworkGraphTheme>;
  showLabels: boolean;
  /** Pan/zoom transform applied to graph coordinates. */
  viewport: GraphViewport;
}

interface EdgeLabelEntry {
  id: string;
  label: string;
  layout: EdgeLabelLayout;
}

function resolveEdgeColor(value: unknown, fallback: string): string {
  return typeof value === 'string' && value.trim().length > 0 ? value : fallback;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function appendPath(
  groups: Map<string, string[]>,
  color: string,
  path: string,
): void {
  const existing = groups.get(color);
  if (existing === undefined) {
    groups.set(color, [path]);
  } else {
    existing.push(path);
  }
}

/**
 * Renders edges inside an `<Svg>`: thin lines, arrowheads for directed edges
 * and optional label pills at edge midpoints. Geometry is computed in screen
 * space through the current viewport so lines, arrowheads and labels scale
 * together with the nodes.
 *
 * All edge lines that share a colour are merged into a single SVG `<Path>`,
 * and arrowheads are merged the same way. With the default theme the whole
 * edge layer is therefore two path elements regardless of how many edges the
 * graph has, which keeps each frame cheap on phones. Edge label pills and
 * text are rendered after all lines so they stay readable on dense graphs.
 */
export function GraphEdges({
  edges,
  theme,
  showLabels,
  viewport,
}: GraphEdgesProps) {
  const scale =
    Number.isFinite(viewport.scale) && viewport.scale > 0
      ? viewport.scale
      : 1;
  const arrowSize = DEFAULT_ARROW_SIZE * scale;
  const arrowGap = DEFAULT_ARROW_GAP * scale;
  const labelFontSize = theme.edgeLabelFontSize * scale;

  const linePaths = new Map<string, string[]>();
  const arrowPaths = new Map<string, string[]>();
  const labels: EdgeLabelEntry[] = [];

  for (const { id, edge, source, target } of edges) {
    const geometry = computeEdgeGeometry(
      projectNode(source, viewport),
      projectNode(target, viewport),
      {
        directed: Boolean(edge.directed),
        arrowSize,
        arrowGap,
      },
    );
    if (geometry === null) {
      continue;
    }

    const stroke = resolveEdgeColor(edge.color, theme.edge);
    appendPath(
      linePaths,
      stroke,
      `M ${round2(geometry.x1)} ${round2(geometry.y1)} L ${round2(geometry.x2)} ${round2(geometry.y2)}`,
    );
    if (geometry.arrow !== null) {
      appendPath(arrowPaths, stroke, edgeArrowPath(geometry.arrow));
    }

    const label =
      showLabels &&
      typeof edge.label === 'string' &&
      edge.label.trim().length > 0
        ? edge.label
        : null;
    if (label !== null) {
      labels.push({
        id,
        label,
        layout: computeEdgeLabelLayout(label, geometry, labelFontSize),
      });
    }
  }

  return (
    <>
      {Array.from(linePaths, ([stroke, segments]) => (
        <Path
          key={`edge-lines-${stroke}`}
          d={segments.join(' ')}
          stroke={stroke}
          strokeOpacity={theme.edgeOpacity}
          strokeWidth={theme.edgeWidth * scale}
          strokeLinecap="round"
          fill="none"
        />
      ))}
      {Array.from(arrowPaths, ([stroke, triangles]) => (
        <Path
          key={`edge-arrows-${stroke}`}
          d={triangles.join(' ')}
          fill={stroke}
          fillOpacity={theme.edgeOpacity}
        />
      ))}
      {labels.map(({ id, label, layout }) => (
        <Fragment key={`edge-label-${id}`}>
          <Rect
            x={layout.x}
            y={layout.y}
            width={layout.width}
            height={layout.height}
            rx={4 * scale}
            fill={theme.background}
            fillOpacity={0.82}
          />
          <SvgText
            x={layout.textX}
            y={layout.textY}
            fill={theme.edgeLabel}
            fontSize={layout.fontSize}
            fontWeight="600"
            textAnchor="middle"
          >
            {label}
          </SvgText>
        </Fragment>
      ))}
    </>
  );
}
