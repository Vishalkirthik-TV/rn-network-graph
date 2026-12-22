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

  return (
    <>
      {nodes.map((node) => {
        const label = resolveNodeLabel(node);
        const projected = projectNode(node, viewport);
        const radius = projected.radius;
        const diameter = radius * 2;
        const color = resolveNodeColor(node.graphNode.color, theme.node);

        return (
          <View
            key={`dot-${node.id}`}
            pointerEvents="none"
            accessible
            accessibilityRole={onNodePress ? 'button' : 'image'}
            accessibilityLabel={`${label} node`}
            onAccessibilityTap={
              onNodePress ? () => onNodePress(node.graphNode) : undefined
            }
            testID={testID ? `${testID}-node-${node.id}` : undefined}
            style={[
              styles.dot,
              {
                left: projected.x - radius,
                top: projected.y - radius,
                width: diameter,
                height: diameter,
                borderRadius: radius,
                backgroundColor: color,
              },
            ]}
          />
        );
      })}
      {showLabels
        ? nodes.map((node) => {
            const label = resolveNodeLabel(node);
            const projected = projectNode(node, viewport);
            const layout = computeNodeLabelLayout({
              x: projected.x,
              y: projected.y,
              radius: projected.radius,
              label,
              fontSize: labelFontSize,
              viewportWidth: width,
            });
            if (layout.width <= 0) {
              return null;
            }

            return (
              <Text
                key={`label-${node.id}`}
                pointerEvents="none"
                accessible={false}
                importantForAccessibility="no"
                numberOfLines={1}
                ellipsizeMode="tail"
                style={[
                  styles.label,
                  {
                    left: layout.left,
                    top: layout.top,
                    width: layout.width,
                    lineHeight: layout.lineHeight,
                    fontSize: labelFontSize,
                    textAlign: layout.textAlign,
                    color: theme.label,
                  },
                ]}
              >
                {label}
              </Text>
            );
          })
        : null}
    </>
  );
}

const styles = StyleSheet.create({
  dot: {
    position: 'absolute',
  },
  label: {
    position: 'absolute',
    fontWeight: '500',
    includeFontPadding: false,
    textShadowColor: 'rgba(0, 0, 0, 0.85)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
});
