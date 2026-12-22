import { useEffect, useRef, useState } from 'react';
import type { GestureResponderEvent } from 'react-native';
import type { ForceSimulation } from '../engine/simulation';
import type { NetworkGraphTheme } from '../renderer/theme';
import type { GraphEdge, GraphNode, GraphPoint } from '../types';
import { hitTestEdge, hitTestNode } from './hitTest';
import {
  clampZoom,
  IDENTITY_VIEWPORT,
  resolveZoomLimits,
  screenToGraph,
  viewportsEqual,
} from './viewport';
import type { GraphViewport } from './viewport';

/** Movement in screen pixels before a touch stops counting as a tap. */
export const TAP_SLOP = 8;

/** Simulation heat kept warm while a node is being dragged. */
export const DRAG_HEAT = 0.3;

/** Heat used to settle neighbours around a dropped node when `animate` is off. */
export const STATIC_DRAG_SETTLE_HEAT = 0.5;

/** Milliseconds a node must be held still for a long press to fire. */
export const LONG_PRESS_MS = 500;

export interface UseGraphGesturesOptions {
  /** Live simulation whose nodes are hit-tested and dragged. */
  simulation: ForceSimulation;
  /** Active theme (edge label font size is used for hit testing). */
  theme: Readonly<NetworkGraphTheme>;
  /** Whether edge label pills are visible (they are part of the edge target). */
  showEdgeLabels: boolean;
  /** When false, neighbour nodes settle synchronously when a drag ends. */
  animate: boolean;
  panEnabled: boolean;
  zoomEnabled: boolean;
  dragEnabled: boolean;
  minZoom?: number;
  maxZoom?: number;
  onNodePress?: (node: GraphNode) => void;
  onEdgePress?: (edge: GraphEdge) => void;
  onBackgroundPress?: () => void;
  /** Called when a node is held still for {@link LONG_PRESS_MS} ms. */
  onNodeLongPress?: (node: GraphNode) => void;
  /** Called once a node drag starts, with the node's graph position. */
  onNodeDragStart?: (node: GraphNode, position: GraphPoint) => void;
  /** Called as a dragged node moves, with its position in graph coordinates. */
  onNodeDrag?: (node: GraphNode, position: GraphPoint) => void;
  /** Called when a node drag ends, with its final position in graph coordinates. */
  onNodeDragEnd?: (node: GraphNode, position: GraphPoint) => void;
  onViewportChange?: (viewport: GraphViewport) => void;
  /**
   * Render current positions now, optionally raising the simulation heat
   * first. With `animate` off an active simulation is settled synchronously.
   */
  advance: (reheatTo?: number) => void;
}

/** Responder props for the transparent touch surface above the graph. */
export interface GraphResponderHandlers {
  onStartShouldSetResponder: () => boolean;
  onMoveShouldSetResponder: () => boolean;
  onResponderTerminationRequest: () => boolean;
  onResponderGrant: (event: GestureResponderEvent) => boolean;
  onResponderStart: (event: GestureResponderEvent) => void;
  onResponderMove: (event: GestureResponderEvent) => void;
  onResponderEnd: (event: GestureResponderEvent) => void;
  onResponderRelease: (event: GestureResponderEvent) => void;
  onResponderTerminate: (event: GestureResponderEvent) => void;
}

export interface UseGraphGesturesResult {
  /** Current pan/zoom transform, starting at {@link IDENTITY_VIEWPORT}. */
  viewport: GraphViewport;
  /** Responder handlers to spread onto the touch surface view. */
  handlers: GraphResponderHandlers;
}

interface TouchPoint {
  x: number;
  y: number;
}

interface PinchAnchor {
  /** Distance between the two fingers when the anchor was taken, in px. */
  distance: number;
  /** Midpoint between the two fingers when the anchor was taken. */
  midX: number;
  midY: number;
  /** Graph point that sat under the midpoint when the anchor was taken. */
  focalGraphX: number;
  focalGraphY: number;
  /** Viewport when the anchor was taken. */
  startViewport: GraphViewport;
}

interface GestureSession {
  active: boolean;
  mode: 'single' | 'pinch';
  /** Canvas position of the primary finger when the single gesture anchored. */
  startX: number;
  startY: number;
  /** Viewport when the single gesture anchored. */
  startViewport: GraphViewport;
  /** True once the primary finger moved past {@link TAP_SLOP}. */
  moved: boolean;
  /** True once a second finger has touched down during this sequence. */
  multiTouch: boolean;
  /** True while a node is being dragged. */
  dragging: boolean;
  /** True once a long press fired during this gesture. */
  longPressed: boolean;
  /** Node under the initial touch, if any. */
  nodeId: string | null;
  /** Edge under the initial touch when no node was there. */
  edgeId: string | null;
  /** Offset from the grabbed point to the dragged node, in graph space. */
  grabOffsetX: number;
  grabOffsetY: number;
  pinch: PinchAnchor | null;
}

function createSession(): GestureSession {
  return {
    active: false,
    mode: 'single',
    startX: 0,
    startY: 0,
    startViewport: IDENTITY_VIEWPORT,
    moved: false,
    multiTouch: false,
    dragging: false,
    longPressed: false,
    nodeId: null,
    edgeId: null,
    grabOffsetX: 0,
    grabOffsetY: 0,
    pinch: null,
  };
}

function resetSession(session: GestureSession): void {
  session.active = false;
  session.mode = 'single';
  session.startX = 0;
  session.startY = 0;
  session.startViewport = IDENTITY_VIEWPORT;
  session.moved = false;
  session.multiTouch = false;
  session.dragging = false;
  session.longPressed = false;
  session.nodeId = null;
  session.edgeId = null;
  session.grabOffsetX = 0;
  session.grabOffsetY = 0;
  session.pinch = null;
}

function pointFromTouch(
  touch:
    | { locationX?: unknown; locationY?: unknown }
    | null
    | undefined,
): TouchPoint | null {
  if (touch === null || touch === undefined) {
    return null;
  }
  const { locationX, locationY } = touch;
  if (
    typeof locationX === 'number' &&
    typeof locationY === 'number' &&
    Number.isFinite(locationX) &&
    Number.isFinite(locationY)
  ) {
    return { x: locationX, y: locationY };
  }
  return null;
}

/**
 * Reads the active touches from a responder event. Falls back to the event's
 * own coordinates when a synthetic event has no `touches` array.
 */
function readTouches(event: GestureResponderEvent): TouchPoint[] {
  const native = event.nativeEvent as {
    touches?: ReadonlyArray<{ locationX?: unknown; locationY?: unknown }>;
    locationX?: unknown;
    locationY?: unknown;
  };
  if (Array.isArray(native.touches)) {
    const points: TouchPoint[] = [];
    for (const touch of native.touches) {
      const point = pointFromTouch(touch);
      if (point !== null) {
        points.push(point);
      }
    }
    return points;
  }
  const single = pointFromTouch(native);
  return single === null ? [] : [single];
}

/**
 * Touch interaction state machine for `<NetworkGraph />`:
 *
 * - one finger on the background pans the viewport,
 * - two fingers pinch-zoom (and pan with their midpoint),
 * - one finger on a node taps or drags it (dragged nodes are pinned),
 * - a tap with no drag reports the node, edge or background under the finger.
 */
export function useGraphGestures(
  options: UseGraphGesturesOptions,
): UseGraphGesturesResult {
  const {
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
  } = options;

  const limits = resolveZoomLimits(minZoom, maxZoom);
  const [viewport, setViewport] = useState<GraphViewport>(IDENTITY_VIEWPORT);
  const viewportRef = useRef<GraphViewport>(viewport);
  const pendingViewportRef = useRef<GraphViewport | null>(null);
  const viewportFrameRef = useRef<number | null>(null);
  const onViewportChangeRef = useRef(onViewportChange);
  onViewportChangeRef.current = onViewportChange;
  const onNodeLongPressRef = useRef(onNodeLongPress);
  onNodeLongPressRef.current = onNodeLongPress;
  const onNodeDragStartRef = useRef(onNodeDragStart);
  onNodeDragStartRef.current = onNodeDragStart;
  const onNodeDragRef = useRef(onNodeDrag);
  onNodeDragRef.current = onNodeDrag;
  const onNodeDragEndRef = useRef(onNodeDragEnd);
  onNodeDragEndRef.current = onNodeDragEnd;
  const longPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sessionRef = useRef<GestureSession | null>(null);
  if (sessionRef.current === null) {
    sessionRef.current = createSession();
  }
  const session = sessionRef.current;

  const cancelViewportFrame = (): void => {
    if (viewportFrameRef.current !== null) {
      cancelAnimationFrame(viewportFrameRef.current);
      viewportFrameRef.current = null;
    }
  };

  const cancelLongPress = (): void => {
    if (longPressTimerRef.current !== null) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  /** Starts the long-press timer for a touched node, if it has a listener. */
  const scheduleLongPress = (nodeId: string): void => {
    cancelLongPress();
    if (onNodeLongPressRef.current === undefined) {
      return;
    }
    longPressTimerRef.current = setTimeout(() => {
      longPressTimerRef.current = null;
      if (
        !session.active ||
        session.nodeId !== nodeId ||
        session.moved ||
        session.multiTouch ||
        session.dragging
      ) {
        return;
      }
      const runtime = simulation.getNode(nodeId);
      if (runtime === undefined) {
        return;
      }
      session.longPressed = true;
      onNodeLongPressRef.current?.(runtime.graphNode);
    }, LONG_PRESS_MS);
  };

  /** Calls a drag listener with the node and its current graph position. */
  const notifyDrag = (
    nodeId: string | null,
    callback:
      | ((node: GraphNode, position: GraphPoint) => void)
      | undefined,
  ): void => {
    if (nodeId === null || callback === undefined) {
      return;
    }
    const runtime = simulation.getNode(nodeId);
    if (runtime === undefined) {
      return;
    }
    callback(runtime.graphNode, { x: runtime.x, y: runtime.y });
  };

  /**
   * Publishes the latest pending viewport to React and `onViewportChange`.
   * Gesture events can arrive more than once per display frame; committing the
   * viewport at most once per frame keeps panning and pinching smooth.
   */
  const commitPendingViewport = (): void => {
    const pending = pendingViewportRef.current;
    if (pending === null) {
      return;
    }
    pendingViewportRef.current = null;
    setViewport(pending);
    onViewportChangeRef.current?.(pending);
  };

  const flushViewport = (): void => {
    cancelViewportFrame();
    commitPendingViewport();
  };

  useEffect(() => {
    return () => {
      cancelViewportFrame();
      cancelLongPress();
    };
  }, []);

  const applyViewport = (next: GraphViewport): void => {
    if (viewportsEqual(viewportRef.current, next)) {
      return;
    }
    // `viewportRef` always holds the newest intended viewport so hit testing
    // and gesture anchors stay exact even before the frame commits it.
    viewportRef.current = next;
    pendingViewportRef.current = next;
    if (viewportFrameRef.current !== null) {
      return;
    }
    viewportFrameRef.current = requestAnimationFrame(() => {
      viewportFrameRef.current = null;
      commitPendingViewport();
    });
  };

  const createPinchAnchor = (
    touches: readonly TouchPoint[],
    currentViewport: GraphViewport,
  ): PinchAnchor => {
    const first = touches[0]!;
    const second = touches[1]!;
    const midX = (first.x + second.x) / 2;
    const midY = (first.y + second.y) / 2;
    const focal = screenToGraph(currentViewport, midX, midY);
    return {
      distance: Math.max(1, Math.hypot(second.x - first.x, second.y - first.y)),
      midX,
      midY,
      focalGraphX: focal.x,
      focalGraphY: focal.y,
      startViewport: currentViewport,
    };
  };

  const updatePinch = (
    touches: readonly TouchPoint[],
    anchor: PinchAnchor,
  ): void => {
    if (!zoomEnabled && !panEnabled) {
      return;
    }
    const first = touches[0]!;
    const second = touches[1]!;
    const midX = (first.x + second.x) / 2;
    const midY = (first.y + second.y) / 2;
    const distance = Math.max(
      1,
      Math.hypot(second.x - first.x, second.y - first.y),
    );
    const scale = zoomEnabled
      ? clampZoom(
          anchor.startViewport.scale * (distance / anchor.distance),
          limits,
        )
      : anchor.startViewport.scale;
    // With panning enabled the focal graph point follows the moving midpoint;
    // otherwise zoom stays centred on the midpoint where the pinch started.
    const focusX = panEnabled ? midX : anchor.midX;
    const focusY = panEnabled ? midY : anchor.midY;
    applyViewport({
      x: focusX - anchor.focalGraphX * scale,
      y: focusY - anchor.focalGraphY * scale,
      scale,
    });
  };

  const enterPinch = (
    currentSession: GestureSession,
    touches: readonly TouchPoint[],
  ): void => {
    cancelLongPress();
    if (currentSession.dragging) {
      // A second finger interrupts the drag: the node stays pinned where it
      // was dropped and the drag lifecycle still reports its end.
      finishDrag(currentSession);
    }
    currentSession.multiTouch = true;
    currentSession.dragging = false;
    currentSession.nodeId = null;
    currentSession.edgeId = null;
    currentSession.mode = 'pinch';
    currentSession.pinch = createPinchAnchor(touches, viewportRef.current);
  };

  const transitionToPan = (
    currentSession: GestureSession,
    touch: TouchPoint,
  ): void => {
    // Lifting one finger of a pinch continues as a pan with the remaining
    // finger. The gesture already counts as multi-touch, so it cannot tap.
    cancelLongPress();
    currentSession.mode = 'single';
    currentSession.pinch = null;
    currentSession.moved = true;
    currentSession.multiTouch = true;
    currentSession.dragging = false;
    currentSession.nodeId = null;
    currentSession.edgeId = null;
    currentSession.startX = touch.x;
    currentSession.startY = touch.y;
    currentSession.startViewport = viewportRef.current;
  };

  const beginDrag = (
    currentSession: GestureSession,
    touch: TouchPoint,
  ): boolean => {
    if (currentSession.nodeId === null) {
      return false;
    }
    cancelLongPress();
    const nodeId = currentSession.nodeId;
    const graphPoint = screenToGraph(viewportRef.current, touch.x, touch.y);
    const x = graphPoint.x - currentSession.grabOffsetX;
    const y = graphPoint.y - currentSession.grabOffsetY;
    if (!simulation.pinNode(nodeId, x, y)) {
      currentSession.nodeId = null;
      return false;
    }
    currentSession.dragging = true;
    notifyDrag(nodeId, onNodeDragStartRef.current);
    if (animate) {
      advance(DRAG_HEAT);
    } else {
      advance();
    }
    return true;
  };

  const moveDrag = (
    currentSession: GestureSession,
    touch: TouchPoint,
  ): void => {
    if (currentSession.nodeId === null) {
      currentSession.dragging = false;
      return;
    }
    const nodeId = currentSession.nodeId;
    const graphPoint = screenToGraph(viewportRef.current, touch.x, touch.y);
    const x = graphPoint.x - currentSession.grabOffsetX;
    const y = graphPoint.y - currentSession.grabOffsetY;
    if (!simulation.pinNode(nodeId, x, y)) {
      currentSession.dragging = false;
      currentSession.nodeId = null;
      advance();
      return;
    }
    notifyDrag(nodeId, onNodeDragRef.current);
    if (animate) {
      advance(DRAG_HEAT);
    } else {
      advance();
    }
  };

  const updateSingle = (
    currentSession: GestureSession,
    touch: TouchPoint,
  ): void => {
    if (!currentSession.moved) {
      const moveX = touch.x - currentSession.startX;
      const moveY = touch.y - currentSession.startY;
      if (Math.hypot(moveX, moveY) < TAP_SLOP) {
        return;
      }
      cancelLongPress();
      currentSession.moved = true;

      if (currentSession.nodeId !== null && dragEnabled) {
        if (beginDrag(currentSession, touch)) {
          return;
        }
      }

      // Pan from this point so the canvas does not jump by the tap slop.
      currentSession.startX = touch.x;
      currentSession.startY = touch.y;
      currentSession.startViewport = viewportRef.current;
      return;
    }

    if (currentSession.dragging) {
      moveDrag(currentSession, touch);
      return;
    }

    if (panEnabled) {
      const start = currentSession.startViewport;
      applyViewport({
        x: start.x + (touch.x - currentSession.startX),
        y: start.y + (touch.y - currentSession.startY),
        scale: start.scale,
      });
    }
  };

  const finishDrag = (currentSession: GestureSession): void => {
    if (!currentSession.dragging) {
      return;
    }
    const nodeId = currentSession.nodeId;
    currentSession.dragging = false;
    notifyDrag(nodeId, onNodeDragEndRef.current);
    // The node stays pinned where it was dropped. Without animation,
    // neighbours settle around it straight away instead of jumping later.
    advance(animate ? undefined : STATIC_DRAG_SETTLE_HEAT);
  };

  const handleGrant = (event: GestureResponderEvent): boolean => {
    cancelLongPress();
    resetSession(session);
    const point = pointFromTouch(
      event.nativeEvent as unknown as {
        locationX?: unknown;
        locationY?: unknown;
      },
    );
    if (point === null) {
      return true;
    }

    session.active = true;
    session.mode = 'single';
    session.startX = point.x;
    session.startY = point.y;
    session.startViewport = viewportRef.current;

    const currentViewport = viewportRef.current;
    const node = hitTestNode(simulation.nodes, point, currentViewport);
    if (node !== null) {
      session.nodeId = node.id;
      const graphPoint = screenToGraph(currentViewport, point.x, point.y);
      session.grabOffsetX = graphPoint.x - node.x;
      session.grabOffsetY = graphPoint.y - node.y;
      scheduleLongPress(node.id);
    } else {
      const edge = hitTestEdge(simulation.edges, point, currentViewport, {
        labelFontSize: theme.edgeLabelFontSize * currentViewport.scale,
        includeLabelPills: showEdgeLabels,
      });
      if (edge !== null) {
        session.edgeId = edge.id;
      }
    }
    return true;
  };

  const handleStart = (event: GestureResponderEvent): void => {
    if (!session.active) {
      return;
    }
    const touches = readTouches(event);
    if (touches.length < 2) {
      return;
    }
    enterPinch(session, touches);
  };

  const handleMove = (event: GestureResponderEvent): void => {
    if (!session.active) {
      return;
    }
    const touches = readTouches(event);
    if (touches.length >= 2) {
      if (session.mode !== 'pinch' || session.pinch === null) {
        enterPinch(session, touches);
        return;
      }
      updatePinch(touches, session.pinch);
      return;
    }

    const touch = touches[0];
    if (touch === undefined) {
      return;
    }
    if (session.mode === 'pinch') {
      // Defensive: one finger disappeared without an end event.
      transitionToPan(session, touch);
      return;
    }
    updateSingle(session, touch);
  };

  const handleEnd = (event: GestureResponderEvent): void => {
    if (!session.active) {
      return;
    }
    const touches = readTouches(event);
    if (touches.length >= 2) {
      // Three fingers down to two: re-anchor the pinch so it does not jump.
      enterPinch(session, touches);
      return;
    }
    const remaining = touches[0];
    if (remaining !== undefined) {
      transitionToPan(session, remaining);
    }
  };

  const handleRelease = (): void => {
    if (!session.active) {
      return;
    }
    cancelLongPress();
    flushViewport();
    const wasTap =
      session.mode === 'single' &&
      !session.moved &&
      !session.multiTouch &&
      !session.dragging &&
      !session.longPressed;

    if (session.dragging) {
      finishDrag(session);
    } else if (wasTap) {
      if (session.nodeId !== null) {
        const node = simulation.getNode(session.nodeId);
        if (node !== undefined) {
          onNodePress?.(node.graphNode);
        }
      } else if (session.edgeId !== null) {
        const edge = simulation.edges.find(
          (item) => item.id === session.edgeId,
        );
        if (edge !== undefined) {
          onEdgePress?.(edge.edge);
        }
      } else {
        onBackgroundPress?.();
      }
    }
    resetSession(session);
  };

  const handleTerminate = (): void => {
    if (!session.active) {
      return;
    }
    cancelLongPress();
    flushViewport();
    if (session.dragging) {
      finishDrag(session);
    }
    resetSession(session);
  };

  return {
    viewport,
    handlers: {
      onStartShouldSetResponder: () => true,
      onMoveShouldSetResponder: () => true,
      onResponderTerminationRequest: () => false,
      onResponderGrant: handleGrant,
      onResponderStart: handleStart,
      onResponderMove: handleMove,
      onResponderEnd: handleEnd,
      onResponderRelease: handleRelease,
      onResponderTerminate: handleTerminate,
    },
  };
}
