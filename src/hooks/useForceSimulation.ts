import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useReducer,
  useRef,
} from 'react';
import { ForceSimulation } from '../engine/simulation';
import type { ForceConfig, ForcePresetName } from '../engine/types';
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
  /** Optional force preset name. `config` fields override the preset. */
  preset?: ForcePresetName;
  /** Optional force overrides, applied over the preset or defaults. */
  config?: Partial<ForceConfig>;
  /**
   * When true (default), the layout animates frame by frame with
   * `requestAnimationFrame` until it settles. When false, it is settled
   * synchronously and rendered statically.
   */
  animate?: boolean;
}

export interface ForceSimulationController {
  /** The live simulation owned by the component. */
  simulation: ForceSimulation;
  /**
   * Increments every time the component re-renders because of the simulation
   * (a tick, a settled advance or a graph/config change). Stays constant while
   * only the viewport moves, so renderers can memoise on it and skip work
   * during pan/zoom gestures.
   */
  version: number;
  /**
   * Re-renders with the simulation's current positions. When `reheatTo` is
   * provided and above the current heat, the simulation is reheated to that
   * level first. An active simulation then animates until it settles, or
   * settles synchronously when `animate` is false.
   */
  advance: (reheatTo?: number) => void;
}

/**
 * Owns a {@link ForceSimulation} for the lifetime of a component, keeps it in
 * sync with props and drives its animation loop.
 *
 * Returns the live simulation plus an `advance` function for imperative
 * updates (for example moving a dragged node). The hook re-renders the
 * component whenever the simulation ticks or props change it. The simulation
 * instance is stable for the lifetime of the component, so existing nodes keep
 * their positions when data updates. Changing `config.seed` reheats without
 * resetting positions — remount the component (change its `key`) for a fresh
 * seeded starting layout.
 */
export function useForceSimulation({
  nodes,
  edges,
  width,
  height,
  preset,
  config,
  animate = true,
}: UseForceSimulationOptions): ForceSimulationController {
  const [version, forceRender] = useReducer((count: number) => count + 1, 0);
  const simulationRef = useRef<ForceSimulation | null>(null);

  if (simulationRef.current === null) {
    simulationRef.current = new ForceSimulation({
      nodes,
      edges,
      width,
      height,
      preset,
      config,
    });
  }

  const simulation = simulationRef.current;
  const frameRef = useRef<number | null>(null);
  const animateRef = useRef(animate);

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

  const advance = useCallback(
    (reheatTo?: number) => {
      if (
        typeof reheatTo === 'number' &&
        Number.isFinite(reheatTo) &&
        reheatTo > simulation.alpha
      ) {
        simulation.reheat(reheatTo);
      }

      if (animateRef.current) {
        if (simulation.active) {
          // The scheduled frame ticks the simulation and renders once, so
          // consecutive gesture events within a frame collapse into a single
          // render. If nothing is animating, render the mutation directly.
          scheduleFrame();
        } else {
          forceRender();
        }
      } else {
        cancelFrame();
        while (simulation.active) {
          simulation.tick(64);
        }
        forceRender();
      }
    },
    [simulation, scheduleFrame, cancelFrame],
  );

  useLayoutEffect(() => {
    animateRef.current = animate;
    simulation.setGraph(nodes, edges);
    simulation.setConfig(config, preset);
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
    preset,
    config,
    width,
    height,
    animate,
    cancelFrame,
    scheduleFrame,
  ]);

  useEffect(() => cancelFrame, [cancelFrame]);

  return { simulation, advance, version };
}
