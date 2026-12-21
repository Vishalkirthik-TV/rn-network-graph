import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useReducer,
  useRef,
} from 'react';
import { ForceSimulation } from '../engine/simulation';
import type { ForceConfig } from '../engine/types';
import type { GraphEdge, GraphNode } from '../types';

export interface UseForceSimulationOptions {
  /** Graph nodes. Invalid entries are skipped by the simulation. */
  nodes: readonly GraphNode[];
  /** Graph edges. Invalid entries are skipped by the simulation. */
  edges: readonly GraphEdge[];
  /** Viewport width in pixels. Must be positive and finite. */
  width: number;
  /** Viewport height in pixels. Must be positive and finite. */
  height: number;
  /** Optional force overrides. */
  config?: Partial<ForceConfig>;
  /**
   * When true (default), the layout animates frame by frame with
   * `requestAnimationFrame` until it settles. When false, it is settled
   * synchronously and rendered statically.
   */
  animate?: boolean;
}

/**
 * Owns a {@link ForceSimulation} for the lifetime of a component, keeps it in
 * sync with props and drives its animation loop.
 *
 * Returns the live simulation; the hook re-renders the component whenever the
 * simulation ticks or props change it. The simulation instance is stable for
 * the lifetime of the component, so existing nodes keep their positions when
 * data updates. Changing `config.seed` reheats without resetting positions —
 * remount the component (change its `key`) for a fresh seeded starting layout.
 */
export function useForceSimulation({
  nodes,
  edges,
  width,
  height,
  config,
  animate = true,
}: UseForceSimulationOptions): ForceSimulation {
  const [, forceRender] = useReducer((count: number) => count + 1, 0);
  const simulationRef = useRef<ForceSimulation | null>(null);

  if (simulationRef.current === null) {
    simulationRef.current = new ForceSimulation({
      nodes,
      edges,
      width,
      height,
      config,
    });
  }

  const simulation = simulationRef.current;
  const frameRef = useRef<number | null>(null);

  const cancelFrame = useCallback(() => {
    if (frameRef.current !== null) {
      cancelAnimationFrame(frameRef.current);
      frameRef.current = null;
    }
  }, []);

  const scheduleFrame = useCallback(() => {
    if (frameRef.current !== null) {
      return;
    }

    const step = () => {
      frameRef.current = null;
      const active = simulation.tick();
      forceRender();
      if (active) {
        frameRef.current = requestAnimationFrame(step);
      }
    };

    frameRef.current = requestAnimationFrame(step);
  }, [simulation]);

  useLayoutEffect(() => {
    simulation.setGraph(nodes, edges);
    simulation.setConfig(config);
    simulation.setSize(width, height);

    if (animate) {
      if (simulation.active) {
        scheduleFrame();
      }
    } else {
      cancelFrame();
      while (simulation.active) {
        simulation.tick(64);
      }
    }

    // Re-render once with the refreshed runtime nodes and/or settled layout.
    // This also surfaces non-structural updates (label, colour, radius) that
    // `setGraph` applied without starting the animation loop.
    forceRender();
  }, [
    simulation,
    nodes,
    edges,
    config,
    width,
    height,
    animate,
    cancelFrame,
    scheduleFrame,
  ]);

  useEffect(() => cancelFrame, [cancelFrame]);

  return simulation;
}
