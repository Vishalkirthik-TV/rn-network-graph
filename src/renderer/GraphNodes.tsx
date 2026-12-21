import { StyleSheet, Text, View } from 'react-native';
import type { SimulationNode } from '../engine/types';
import { computeNodeLabelLayout } from './geometry';
import type { NetworkGraphTheme } from './theme';

export interface GraphNodesProps {
  nodes: readonly SimulationNode[];
  theme: Readonly<NetworkGraphTheme>;
  showLabels: boolean;
  /** Viewport width, used to keep labels inside the canvas. */
  width: number;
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
 */
export function GraphNodes({
  nodes,
  theme,
  showLabels,
  width,
  testID,
}: GraphNodesProps) {
  return (
    <>
      {nodes.map((node) => {
        const label = resolveNodeLabel(node);
        const radius = Math.max(0, node.radius);
        const diameter = radius * 2;
        const color = resolveNodeColor(node.graphNode.color, theme.node);

        return (
          <View
            key={`dot-${node.id}`}
            pointerEvents="none"
            accessible
            accessibilityRole="image"
            accessibilityLabel={`${label} node`}
            testID={testID ? `${testID}-node-${node.id}` : undefined}
            style={[
              styles.dot,
              {
                left: node.x - radius,
                top: node.y - radius,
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
            const layout = computeNodeLabelLayout({
              x: node.x,
              y: node.y,
              radius: Math.max(0, node.radius),
              label,
              fontSize: theme.labelFontSize,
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
                    fontSize: theme.labelFontSize,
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
