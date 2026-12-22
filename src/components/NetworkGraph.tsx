import { useCallback, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type { LayoutChangeEvent, StyleProp, ViewStyle } from 'react-native';
import Svg from 'react-native-svg';
import type { ForceConfig, ForcePresetName } from '../engine/types';
import { useGraphGestures } from '../gestures/useGraphGestures';
import { IDENTITY_VIEWPORT } from '../gestures/viewport';
import type { GraphViewport } from '../gestures/viewport';
import { useForceSimulation } from '../hooks/useForceSimulation';
import { GraphEdges } from '../renderer/GraphEdges';
import { GraphNodes } from '../renderer/GraphNodes';
import type { RenderNode } from '../renderer/GraphNodes';
import { resolveNetworkGraphTheme } from '../renderer/theme';
import type { NetworkGraphTheme, NetworkGraphThemeInput } from '../renderer/theme';
import type { GraphEdge, GraphNode, GraphPoint } from '../types';

const DEFAULT_VIEWPORT_HEIGHT = 320;
const SIZE_EPSILON = 0.5;

/** Props for the `<NetworkGraph />` component. */
export interface NetworkGraphProps {
  /** Graph nodes. Invalid entries are skipped automatically. */
  nodes: readonly GraphNode[];
  /** Graph edges. Invalid entries are skipped automatically. */
  edges: readonly GraphEdge[];
  /**
   * Viewport width in pixels. When omitted, the component fills its container
   * width and measures it with `onLayout`.
   */
  width?: number;
  /**
   * Viewport height in pixels. When omitted, the component measures its
   * container height (320 by default if no style gives it one).
   */
  height?: number;
  /**
   * Optional name of a built-in layout preset: `'balanced'`, `'compact'`,
   * `'clustered'` or `'spread'`. Fields set in `config` override the preset.
   */
  preset?: ForcePresetName;
  /** Optional overrides for the default force configuration or chosen preset. */
  config?: Partial<ForceConfig>;
  /**
   * Animate the layout until it settles (default `true`). Set to `false` to
   * jump straight to the settled layout without scheduling animation frames.
   */
  animate?: boolean;
  /** Show node labels beside their dots (default `true`). */
  showLabels?: boolean;
  /** Show labels on edges that define one (default `true`). */
  showEdgeLabels?: boolean;
  /**
   * Optional custom renderer that replaces the default node dot. It receives
   * the node and its screen-space centre, radius, zoom scale and pinned state;
   * its return value is placed in a square of side `2 * radius` centred on the
   * node. The default label is still drawn unless `showLabels` is `false`.
   */
  renderNode?: RenderNode;
  /**
   * Called when a node is tapped without dragging. Receives the validated
   * node, including its `data`.
   */
  onNodePress?: (node: GraphNode) => void;
  /** Called when an edge is tapped. Receives the validated edge. */
  onEdgePress?: (edge: GraphEdge) => void;
  /** Called when the canvas background is tapped. */
  onBackgroundPress?: () => void;
  /** Called when a node is held still for about half a second. */
  onNodeLongPress?: (node: GraphNode) => void;
  /** Called when a node drag begins, with the node's graph coordinates. */
  onNodeDragStart?: (node: GraphNode, position: GraphPoint) => void;
  /** Called as a dragged node moves, with its position in graph coordinates. */
  onNodeDrag?: (node: GraphNode, position: GraphPoint) => void;
  /** Called when a node drag ends, with its final position in graph coordinates. */
  onNodeDragEnd?: (node: GraphNode, position: GraphPoint) => void;
  /** Called whenever panning or pinching changes the viewport. */
  onViewportChange?: (viewport: GraphViewport) => void;
  /**
   * How pan/zoom is applied. `'project'` (default) repositions every node in
   * JavaScript each frame. `'transform'` keeps node views in graph
   * coordinates and moves them with a single native transform, so the node
   * layer can skip re-rendering while gesturing (experimental).
   */
  viewportMode?: ViewportMode;
  /**
   * Minimum zoom scale for pinch zoom (default `0.5`). Invalid values fall
   * back to the default; if `minZoom` exceeds `maxZoom` they are swapped.
   */
  minZoom?: number;
  /** Maximum zoom scale for pinch zoom (default `2.5`). */
  maxZoom?: number;
  /** Allow panning the canvas with one finger on the background (default `true`). */
  panEnabled?: boolean;
  /** Allow pinch-to-zoom (default `true`). */
  zoomEnabled?: boolean;
  /** Allow dragging nodes to move and pin them (default `true`). */
  dragEnabled?: boolean;
  /**
   * Theme preset name (`'dark'`, `'light'`, `'midnight'`) or partial overrides
   * for the built-in dark theme.
   */
  theme?: NetworkGraphThemeInput;
  /** Style applied to the outer container, e.g. border radius or flex sizing. */
  style?: StyleProp<ViewStyle>;
  /**
   * Test identifier for the container. Node dots use
   * `${testID}-node-${id}` and the touch surface uses `${testID}-surface`.
   */
  testID?: string;
}

interface CanvasSize {
  width: number;
  height: number;
}

/** How pan/zoom is applied to the graph layers. */
export type ViewportMode = 'project' | 'transform';

interface GraphCanvasProps {
  nodes: readonly GraphNode[];
  edges: readonly GraphEdge[];
  width: number;
  height: number;
  preset?: ForcePresetName;
  config?: Partial<ForceConfig>;
  animate: boolean;
  showLabels: boolean;
  showEdgeLabels: boolean;
  renderNode?: RenderNode;
  onNodePress?: (node: GraphNode) => void;
  onEdgePress?: (edge: GraphEdge) => void;
  onBackgroundPress?: () => void;
  onNodeLongPress?: (node: GraphNode) => void;
  onNodeDragStart?: (node: GraphNode, position: GraphPoint) => void;
  onNodeDrag?: (node: GraphNode, position: GraphPoint) => void;
  onNodeDragEnd?: (node: GraphNode, position: GraphPoint) => void;
  onViewportChange?: (viewport: GraphViewport) => void;
  viewportMode: ViewportMode;
  minZoom?: number;
  maxZoom?: number;
  panEnabled: boolean;
  zoomEnabled: boolean;
  dragEnabled: boolean;
  theme: Readonly<NetworkGraphTheme>;
  testID?: string;
}

function positiveFinite(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value > 0
    ? value
    : null;
}

function sizesEqual(a: CanvasSize | null, b: CanvasSize): boolean {
  return (
    a !== null &&
    Math.abs(a.width - b.width) < SIZE_EPSILON &&
    Math.abs(a.height - b.height) < SIZE_EPSILON
  );
}

function NetworkGraphCanvas({
  nodes,
  edges,
  width,
  height,
  preset,
  config,
  animate,
  showLabels,
  showEdgeLabels,
  renderNode,
  onNodePress,
  onEdgePress,
  onBackgroundPress,
  onNodeLongPress,
  onNodeDragStart,
  onNodeDrag,
  onNodeDragEnd,
  onViewportChange,
  viewportMode,
  minZoom,
  maxZoom,
  panEnabled,
  zoomEnabled,
  dragEnabled,
  theme,
  testID,
}: GraphCanvasProps) {
  const { simulation, advance, version } = useForceSimulation({
    nodes,
    edges,
    width,
    height,
    preset,
    config,
    animate,
  });

  const { viewport, handlers } = useGraphGestures({
    simulation,
    theme,
    showEdgeLabels,
    animate,
    panEnabled,
    zoomEnabled,
    dragEnabled,
    minZoom,
    maxZoom,
    onNodePress,
    onEdgePress,
    onBackgroundPress,
    onNodeLongPress,
    onNodeDragStart,
    onNodeDrag,
    onNodeDragEnd,
    onViewportChange,
    advance,
  });

  const interactive =
    panEnabled ||
    zoomEnabled ||
    dragEnabled ||
    onNodePress !== undefined ||
    onEdgePress !== undefined ||
    onBackgroundPress !== undefined ||
    onNodeLongPress !== undefined;

  // In transform mode the node layer keeps graph coordinates and pan/zoom is a
  // single native transform. React Native applies transforms around the view's
  // centre, so the translation is compensated to keep
  // `screen = graph * scale + viewport` exact.
  const transformMode = viewportMode === 'transform';
  const scale = viewport.scale;
  const layerViewport = transformMode ? IDENTITY_VIEWPORT : viewport;
  const layerStyle = transformMode
    ? {
        transform: [
          {
            translateX: viewport.x + (width / 2) * (scale - 1),
          },
          {
            translateY: viewport.y + (height / 2) * (scale - 1),
          },
          { scale },
        ],
      }
    : null;

  return (
    <>
      <Svg
        width={width}
        height={height}
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
      >
        <GraphEdges
          edges={simulation.edges}
          theme={theme}
          showLabels={showEdgeLabels}
          viewport={viewport}
        />
      </Svg>
      <View
        pointerEvents="none"
        testID={transformMode && testID ? `${testID}-node-layer` : undefined}
        // Moving/scaling a whole layer re-rasterises its children every frame
        // unless the platform caches it. A hardware texture turns pan/zoom
        // into a GPU operation on one cached layer.
        renderToHardwareTextureAndroid={transformMode}
        shouldRasterizeIOS={transformMode}
        style={[StyleSheet.absoluteFill, layerStyle]}
      >
        <GraphNodes
          nodes={simulation.nodes}
          theme={theme}
          showLabels={showLabels}
          width={width}
          viewport={layerViewport}
          version={version}
          renderNode={renderNode}
          onNodePress={onNodePress}
          testID={testID}
        />
      </View>
      {interactive ? (
        <View
          testID={testID ? `${testID}-surface` : undefined}
          style={StyleSheet.absoluteFill}
          accessible={false}
          importantForAccessibility="no"
          {...handlers}
        />
      ) : null}
    </>
  );
}

/**
 * Renders a force-directed network graph with SVG edges and native node views.
 *
 * The layout is computed by {@link ForceSimulation} and animates automatically
 * until it settles. Same `nodes`, `edges`, size and `config` always produce the
 * same layout. Invalid nodes and edges are skipped automatically.
 *
 * Touch interactions are built in: drag the background to pan, pinch to zoom,
 * drag nodes to move and pin them, and tap nodes or edges to receive
 * `onNodePress` / `onEdgePress` / `onBackgroundPress` callbacks.
 *
 * ```tsx
 * <NetworkGraph
 *   nodes={nodes}
 *   edges={edges}
 *   width={350}
 *   height={470}
 *   onNodePress={(node) => console.log('pressed', node.id)}
 * />
 * ```
 */
export function NetworkGraph({
  nodes,
  edges,
  width,
  height,
  preset,
  config,
  animate = true,
  showLabels = true,
  showEdgeLabels = true,
  renderNode,
  onNodePress,
  onEdgePress,
  onBackgroundPress,
  onNodeLongPress,
  onNodeDragStart,
  onNodeDrag,
  onNodeDragEnd,
  onViewportChange,
  viewportMode = 'project',
  minZoom,
  maxZoom,
  panEnabled = true,
  zoomEnabled = true,
  dragEnabled = true,
  theme,
  style,
  testID,
}: NetworkGraphProps) {
  const resolvedTheme = useMemo(() => resolveNetworkGraphTheme(theme), [theme]);
  const explicitWidth = positiveFinite(width);
  const explicitHeight = positiveFinite(height);
  const needsMeasurement = explicitWidth === null || explicitHeight === null;
  const [measured, setMeasured] = useState<CanvasSize | null>(null);

  const handleLayout = useCallback((event: LayoutChangeEvent) => {
    const { width: nextWidth, height: nextHeight } = event.nativeEvent.layout;
    if (
      !Number.isFinite(nextWidth) ||
      !Number.isFinite(nextHeight) ||
      nextWidth <= 0 ||
      nextHeight <= 0
    ) {
      return;
    }

    setMeasured((previous) =>
      sizesEqual(previous, { width: nextWidth, height: nextHeight })
        ? previous
        : { width: nextWidth, height: nextHeight },
    );
  }, []);

  const viewportWidth = explicitWidth ?? measured?.width ?? null;
  const viewportHeight = explicitHeight ?? measured?.height ?? null;
  const ready = viewportWidth !== null && viewportHeight !== null;

  return (
    <View
      testID={testID}
      style={[
        styles.container,
        { backgroundColor: resolvedTheme.background },
        explicitWidth !== null
          ? { width: explicitWidth }
          : styles.fullWidth,
        explicitHeight !== null
          ? { height: explicitHeight }
          : styles.defaultHeight,
        style,
      ]}
      onLayout={needsMeasurement ? handleLayout : undefined}
    >
      {ready ? (
        <NetworkGraphCanvas
          nodes={nodes}
          edges={edges}
          width={viewportWidth}
          height={viewportHeight}
          preset={preset}
          config={config}
          animate={animate}
          showLabels={showLabels}
          showEdgeLabels={showEdgeLabels}
          renderNode={renderNode}
          onNodePress={onNodePress}
          onEdgePress={onEdgePress}
          onBackgroundPress={onBackgroundPress}
          onNodeLongPress={onNodeLongPress}
          onNodeDragStart={onNodeDragStart}
          onNodeDrag={onNodeDrag}
          onNodeDragEnd={onNodeDragEnd}
          onViewportChange={onViewportChange}
          viewportMode={viewportMode}
          minZoom={minZoom}
          maxZoom={maxZoom}
          panEnabled={panEnabled}
          zoomEnabled={zoomEnabled}
          dragEnabled={dragEnabled}
          theme={resolvedTheme}
          testID={testID}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'relative',
    overflow: 'hidden',
  },
  fullWidth: {
    width: '100%',
  },
  defaultHeight: {
    height: DEFAULT_VIEWPORT_HEIGHT,
  },
});
