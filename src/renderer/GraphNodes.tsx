import { memo, useCallback, useRef } from 'react';
import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { projectNode } from '../gestures/viewport';
import type { GraphViewport } from '../gestures/viewport';
import type { SimulationNode } from '../engine/types';
import type { GraphNode } from '../types';
import { computeNodeLabelLayout } from './geometry';
import type { NetworkGraphTheme } from './theme';

/**
 * Screen-space information passed to a custom node renderer.
 *
 * All values are in canvas pixels after the pan/zoom viewport has been
 * applied, so custom content scales and moves with the rest of the graph.
 */
export interface NodeRenderInfo {
  /** Horizontal screen position of the node's centre. */
  x: number;
  /** Vertical screen position of the node's centre. */
  y: number;
  /** Screen-space radius: the node's radius multiplied by the zoom scale. */
  radius: number;
  /** Current zoom scale. */
  scale: number;
  /** `true` while the node is pinned, for example after a drag. */
  pinned: boolean;
}

/**
 * Renders the body of a node when passed as `renderNode` to
 * `<NetworkGraph />`.
 *
 * The return value is placed inside a square of side `2 * radius` centred on
 * the node, so `radius` (or `node.radius`) also defines the node's visual size
 * and collision clearance. The default label is still drawn beside the node
 * unless `showLabels` is `false`.
 */
export type RenderNode = (node: GraphNode, info: NodeRenderInfo) => ReactNode;

export interface GraphNodesProps {
  nodes: readonly SimulationNode[];
  theme: Readonly<NetworkGraphTheme>;
  showLabels: boolean;
  /** Viewport width, used to keep labels inside the canvas. */
  width: number;
  /** Pan/zoom transform applied to graph coordinates. */
  viewport: GraphViewport;
  /**
   * Simulation render version. Not read while rendering; it only invalidates
   * memoisation when the layout changes so pans and zooms can skip this layer.
   */
  version?: number;
  /** Optional custom renderer replacing the default dot body. */
  renderNode?: RenderNode;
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

interface NodeVisualProps {
  id: string;
  graphNode: GraphNode;
  /** Screen-space centre and radius, already through the viewport. */
  x: number;
  y: number;
  radius: number;
  scale: number;
  pinned: boolean;
  label: string;
  color: string;
  renderNode?: RenderNode;
  onPress?: (node: GraphNode) => void;
  testID?: string;
}

/**
 * One node body: either the default coloured dot or the result of
 * `renderNode`. Memoised on its projected position so that, when only a few
 * nodes move (dragging one node, for example), every other node skips
 * rendering completely. Position is applied with a transform instead of
 * `left`/`top` so moving a node does not trigger layout on the native side.
 */
const NodeVisual = memo(function NodeVisual({
  id,
  graphNode,
  x,
  y,
  radius,
  scale,
  pinned,
  label,
  color,
  renderNode,
  onPress,
  testID,
}: NodeVisualProps) {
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
        styles.box,
        {
          width: diameter,
          height: diameter,
          transform: [
            { translateX: x - radius },
            { translateY: y - radius },
          ],
        },
        renderNode
          ? styles.customBox
          : { borderRadius: radius, backgroundColor: color },
      ]}
    >
      {renderNode
        ? renderNode(graphNode, { x, y, radius, scale, pinned })
        : null}
    </View>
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

/** One node label, memoised like {@link NodeVisual}. */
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
 * Renders nodes as native views: a small coloured dot per node (or custom
 * content from `renderNode`) plus an optional text label sitting beside it
 * (flipping side near the right edge). Positions, radii and label sizes follow
 * the viewport transform.
 *
 * Memoised: during pan/zoom gestures in transform viewport mode none of the
 * props change, so the whole layer skips re-rendering. `onNodePress` is
 * deliberately ignored by the comparator because {@link NodeVisual} reads it
 * through a ref.
 */
function GraphNodesComponent({
  nodes,
  theme,
  showLabels,
  width,
  viewport,
  renderNode,
  onNodePress,
  testID,
}: GraphNodesProps) {
  const scale =
    Number.isFinite(viewport.scale) && viewport.scale > 0
      ? viewport.scale
      : 1;
  const labelFontSize = theme.labelFontSize * scale;

  // Keep one stable callback so inline `onNodePress` props on the parent do
  // not invalidate every memoised node when the parent re-renders.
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
      <NodeVisual
        key={`dot-${node.id}`}
        id={node.id}
        graphNode={node.graphNode}
        x={projected.x}
        y={projected.y}
        radius={projected.radius}
        scale={scale}
        pinned={node.fixed}
        label={label}
        color={resolveNodeColor(node.graphNode.color, theme.node)}
        renderNode={renderNode}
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

function graphNodesPropsEqual(
  previous: GraphNodesProps,
  next: GraphNodesProps,
): boolean {
  return (
    previous.nodes === next.nodes &&
    previous.theme === next.theme &&
    previous.showLabels === next.showLabels &&
    previous.width === next.width &&
    previous.viewport === next.viewport &&
    previous.renderNode === next.renderNode &&
    previous.testID === next.testID &&
    previous.version === next.version &&
    // Ignore the callback identity (NodeVisual reads the latest through a
    // ref) but still react when press handling is added or removed, since
    // that changes the accessibility role.
    (previous.onNodePress === undefined) === (next.onNodePress === undefined)
  );
}

export const GraphNodes = memo(GraphNodesComponent, graphNodesPropsEqual);

const styles = StyleSheet.create({
  box: {
    position: 'absolute',
    left: 0,
    top: 0,
  },
  customBox: {
    alignItems: 'center',
    justifyContent: 'center',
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
