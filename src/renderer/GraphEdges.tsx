import { Fragment } from 'react';
import { Line, Path, Rect, Text as SvgText } from 'react-native-svg';
import type { SimulationEdge } from '../engine/types';
import {
  computeEdgeGeometry,
  computeEdgeLabelLayout,
  edgeArrowPath,
} from './geometry';
import type { NetworkGraphTheme } from './theme';

export interface GraphEdgesProps {
  edges: readonly SimulationEdge[];
  theme: Readonly<NetworkGraphTheme>;
  showLabels: boolean;
}

function resolveEdgeColor(value: unknown, fallback: string): string {
  return typeof value === 'string' && value.trim().length > 0 ? value : fallback;
}

/**
 * Renders edges inside an `<Svg>`: thin lines, arrowheads for directed edges
 * and optional label pills at edge midpoints.
 */
export function GraphEdges({ edges, theme, showLabels }: GraphEdgesProps) {
  return (
    <>
      {edges.map(({ id, edge, source, target }) => {
        const geometry = computeEdgeGeometry(source, target, {
          directed: Boolean(edge.directed),
        });
        if (geometry === null) {
          return null;
        }

        const stroke = resolveEdgeColor(edge.color, theme.edge);
        const label =
          showLabels && typeof edge.label === 'string' && edge.label.trim().length > 0
            ? edge.label
            : null;
        const labelLayout =
          label !== null
            ? computeEdgeLabelLayout(label, geometry, theme.edgeLabelFontSize)
            : null;

        return (
          <Fragment key={id}>
            <Line
              x1={geometry.x1}
              y1={geometry.y1}
              x2={geometry.x2}
              y2={geometry.y2}
              stroke={stroke}
              strokeOpacity={theme.edgeOpacity}
              strokeWidth={theme.edgeWidth}
              strokeLinecap="round"
            />
            {geometry.arrow !== null ? (
              <Path
                d={edgeArrowPath(geometry.arrow)}
                fill={stroke}
                fillOpacity={theme.edgeOpacity}
              />
            ) : null}
            {label !== null && labelLayout !== null ? (
              <>
                <Rect
                  x={labelLayout.x}
                  y={labelLayout.y}
                  width={labelLayout.width}
                  height={labelLayout.height}
                  rx={4}
                  fill={theme.background}
                  fillOpacity={0.82}
                />
                <SvgText
                  x={labelLayout.textX}
                  y={labelLayout.textY}
                  fill={theme.edgeLabel}
                  fontSize={labelLayout.fontSize}
                  fontWeight="600"
                  textAnchor="middle"
                >
                  {label}
                </SvgText>
              </>
            ) : null}
          </Fragment>
        );
      })}
    </>
  );
}
