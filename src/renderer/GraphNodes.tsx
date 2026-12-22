import { memo, useCallback, useRef } from 'react';
import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { projectNode } from '../gestures/viewport';
import type { GraphViewport } from '../gestures/viewport';
import type { SimulationNode } from '../engine/types';
import type { GraphNode } from '../types';
import { computeNodeLabelLayout } from './geometry';
import type { NetworkGraphTheme } from './theme';

export interface GraphNodesProps {
  nodes: readonly SimulationNode[];
  theme: Readonly<NetworkGraphTheme>;
  showLabels: boolean;
  /** Viewport width, used to keep labels inside the canvas. */
  width: number;
  /** Pan/zoom transform applied to graph coordinates. */
  viewport: GraphViewport;
  /** When provided, accessible dots offer an activate action. */
  onNodePress?: (node: GraphNode) => void;
  testID?: string;
}

function resolveNodeColor(value: unknown, fallback: string): string {
  return typeof value === 'string' && value.trim().length > 0 ? value : fallback;
}

function resolveNodeLabel(node: SimulationNode): string {
  const label = node.graphNode.label;
  return typeof label === 'string' && label.trim().length > 0 ? label : node.id;
}

interface NodeDotProps {
  id: string;
  graphNode: GraphNode;
  /** Screen-space centre and radius, already through the viewport. */
  x: number;
  y: number;
  radius: number;
  label: string;
  color: string;
  onPress?: (node: GraphNode) => void;
  testID?: string;
}

/**
 * One node dot. Memoised on its projected position so that, when only a few
 * nodes move (dragging one node, for example), every other dot skips
 * rendering completely. Position is applied with a transform instead of
 * `left`/`top` so moving a dot does not trigger layout on the native side.
 */
const NodeDot = memo(function NodeDot({
  id,
  graphNode,
  x,
  y,
  radius,
  label,
  color,
  onPress,
  testID,
}: NodeDotProps) {
  const diameter = radius * 2;
  return (
    <View
      pointerEvents="none"
      accessible
      accessibilityRole={onPress ? 'button' : 'image'}
      accessibilityLabel={`${label} node`}
      onAccessibilityTap={onPress ? () => onPress(graphNode) : undefined}
      testID={testID ? `${testID}-node-${id}` : undefined}
      style={[
        styles.dot,
        {
          width: diameter,
          height: diameter,
          borderRadius: radius,
          backgroundColor: color,
          transform: [
            { translateX: x - radius },
            { translateY: y - radius },
          ],
        },
      ]}
    />
  );
});

interface NodeLabelProps {
  label: string;
  /** Screen-space centre and radius, already through the viewport. */
  x: number;
  y: number;
  radius: number;
  fontSize: number;
  viewportWidth: number;
  color: string;
}

/** One node label, memoised like {@link NodeDot}. */
const NodeLabel = memo(function NodeLabel({
  label,
  x,
  y,
  radius,
  fontSize,
  viewportWidth,
  color,
}: NodeLabelProps) {
  const layout = computeNodeLabelLayout({
    x,
    y,
    radius,
    label,
    fontSize,
    viewportWidth,
  });
  if (layout.width <= 0) {
    return null;
  }

  return (
    <Text
      pointerEvents="none"
      accessible={false}
      importantForAccessibility="no"
      numberOfLines={1}
      ellipsizeMode="tail"
      style={[
        styles.label,
        {
          width: layout.width,
          lineHeight: layout.lineHeight,
          fontSize,
          textAlign: layout.textAlign,
          color,
          transform: [
            { translateX: layout.left },
            { translateY: layout.top },
          ],
        },
      ]}
    >
      {label}
    </Text>
  );
});

/**
 * Renders nodes as native views: a small coloured dot per node plus an
 * optional text label sitting beside it (flipping side near the right edge).
 * Positions, dot radii and label sizes follow the viewport transform.
 */
export function GraphNodes({
  nodes,
  theme,
  showLabels,
  width,
  viewport,
  onNodePress,
  testID,
}: GraphNodesProps) {
  const scale =
    Number.isFinite(viewport.scale) && viewport.scale > 0
      ? viewport.scale
      : 1;
  const labelFontSize = theme.labelFontSize * scale;

  // Keep one stable callback so inline `onNodePress` props on the parent do
  // not invalidate every memoised dot when the parent re-renders.
  const pressRef = useRef(onNodePress);
  pressRef.current = onNodePress;
  const handlePress = useCallback((node: GraphNode) => {
    pressRef.current?.(node);
  }, []);
  const pressHandler = onNodePress ? handlePress : undefined;

  const dots: ReactNode[] = [];
  const labels: ReactNode[] = [];
  for (const node of nodes) {
    const projected = projectNode(node, viewport);
    const label = resolveNodeLabel(node);
    dots.push(
      <NodeDot
        key={`dot-${node.id}`}
        id={node.id}
        graphNode={node.graphNode}
        x={projected.x}
        y={projected.y}
        radius={projected.radius}
        label={label}
        color={resolveNodeColor(node.graphNode.color, theme.node)}
        onPress={pressHandler}
        testID={testID}
      />,
    );
    if (showLabels) {
      labels.push(
        <NodeLabel
          key={`label-${node.id}`}
          label={label}
          x={projected.x}
          y={projected.y}
          radius={projected.radius}
          fontSize={labelFontSize}
          viewportWidth={width}
          color={theme.label}
        />,
      );
    }
  }

  return (
    <>
      {dots}
      {labels}
    </>
  );
}

const styles = StyleSheet.create({
  dot: {
    position: 'absolute',
    left: 0,
    top: 0,
  },
  label: {
    position: 'absolute',
    left: 0,
    top: 0,
    fontWeight: '500',
    includeFontPadding: false,
    textShadowColor: 'rgba(0, 0, 0, 0.85)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
});
