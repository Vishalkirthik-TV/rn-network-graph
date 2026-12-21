import { StatusBar } from 'expo-status-bar';
import { useEffect, useReducer, useRef, useState } from 'react';
import {
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  StatusBar as NativeStatusBar,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { ForceSimulation, validateGraph } from 'rn-network-graph';
import type { GraphEdge, GraphNode } from 'rn-network-graph';
import Svg, { Line } from 'react-native-svg';

/**
 * Milestone 3 preview.
 *
 * The canvas in the header is laid out live by `ForceSimulation` imported from
 * the built `rn-network-graph` package: every animation frame advances the
 * engine until the layout cools down.
 *
 * The validator lab below imports `validateGraph()` from the same package and
 * checks sample graphs on tap.
 */

// An intentionally irregular 8-node network: Core links to four nodes, the
// validator is a leaf off Layout, and Render/Physics both link to Theme.
// Uneven degrees keep the force layout organic instead of geometric.
const PREVIEW_NODES: GraphNode[] = [
  { id: 'layout', label: 'Layout', radius: 30, color: '#22D3EE' },
  { id: 'renderer', label: 'Render', radius: 30, color: '#A78BFA' },
  { id: 'interaction', label: 'Input', radius: 28, color: '#FB7185' },
  { id: 'engine', label: 'Core', radius: 38, color: '#FBBF24' },
  { id: 'physics', label: 'Physics', radius: 29, color: '#34D399' },
  { id: 'gestures', label: 'Touch', radius: 26, color: '#60A5FA' },
  { id: 'validator', label: 'Check', radius: 24, color: '#F97316' },
  { id: 'theme', label: 'Theme', radius: 26, color: '#E879F9' },
];

const PREVIEW_EDGES: GraphEdge[] = (
  [
    ['engine', 'layout'],
    ['engine', 'renderer'],
    ['engine', 'physics'],
    ['engine', 'gestures'],
    ['layout', 'renderer'],
    ['layout', 'validator'],
    ['renderer', 'interaction'],
    ['renderer', 'theme'],
    ['interaction', 'physics'],
    ['interaction', 'gestures'],
    ['physics', 'theme'],
  ] as const
).map(([source, target], index) => ({
  id: `preview-e${index}`,
  source,
  target,
}));

type ValidatorSample = {
  id: string;
  label: string;
  nodes: GraphNode[];
  edges: GraphEdge[];
};

const VALIDATOR_SAMPLES: ValidatorSample[] = [
  {
    id: 'clean',
    label: 'Clean',
    nodes: [{ id: 'a' }, { id: 'b' }, { id: 'c' }],
    edges: [
      { id: 'e1', source: 'a', target: 'b' },
      { id: 'e2', source: 'b', target: 'c' },
    ],
  },
  {
    id: 'dangling',
    label: 'Dangling edge',
    nodes: [{ id: 'a' }, { id: 'b' }],
    edges: [
      { id: 'e1', source: 'a', target: 'b' },
      { id: 'e2', source: 'a', target: 'missing' },
    ],
  },
  {
    id: 'duplicate',
    label: 'Duplicate ID',
    nodes: [
      { id: 'a', label: 'first' },
      { id: 'b' },
      { id: 'a', label: 'second' },
    ],
    edges: [{ id: 'e1', source: 'a', target: 'b' }],
  },
  {
    id: 'self-loop',
    label: 'Self-loop',
    nodes: [{ id: 'a' }, { id: 'b' }],
    edges: [{ id: 'e1', source: 'a', target: 'a' }],
  },
  {
    id: 'mixed',
    label: 'Mixed',
    nodes: [{ id: 'a' }, { id: 'b' }, { id: 'a' }],
    edges: [
      { id: 'e1', source: 'a', target: 'ghost' },
      { id: 'e2', source: 'a', target: 'a' },
      { id: 'e3', source: 'a', target: 'b' },
    ],
  },
];

const MIN_SEED = 1;
const MAX_SEED = 9;

export default function App() {
  const { width: screenWidth } = useWindowDimensions();
  const canvasWidth = Math.min(screenWidth - 40, 420);
  const canvasHeight = Math.round(
    Math.min(Math.max(canvasWidth * 1.12, 390), 470),
  );

  const [activeSampleId, setActiveSampleId] = useState('dangling');
  const activeSample =
    VALIDATOR_SAMPLES.find((sample) => sample.id === activeSampleId) ??
    VALIDATOR_SAMPLES[0]!;
  const validation = validateGraph(activeSample.nodes, activeSample.edges);

  const simulationRef = useRef<ForceSimulation | null>(null);
  const ticksRef = useRef(0);
  const [seed, setSeed] = useState(MIN_SEED);
  const [runId, setRunId] = useState(0);
  const [, forceRender] = useReducer((count: number) => count + 1, 0);

  useEffect(() => {
    const simulation = new ForceSimulation({
      nodes: PREVIEW_NODES,
      edges: PREVIEW_EDGES,
      width: canvasWidth,
      height: canvasHeight,
      // A little more gravity than the default keeps eight large nodes
      // comfortably inside phone-width canvases.
      config: { seed, gravity: 0.011 },
    });
    simulationRef.current = simulation;
    ticksRef.current = 0;
    forceRender();

    let frameId: number | null = null;
    let cancelled = false;
    const step = () => {
      frameId = null;
      if (cancelled) {
        return;
      }
      ticksRef.current += 1;
      const active = simulation.tick();
      forceRender();
      if (active) {
        frameId = requestAnimationFrame(step);
      }
    };
    frameId = requestAnimationFrame(step);

    return () => {
      cancelled = true;
      if (frameId !== null) {
        cancelAnimationFrame(frameId);
      }
      if (simulationRef.current === simulation) {
        simulationRef.current = null;
      }
    };
  }, [canvasWidth, canvasHeight, seed, runId]);

  const simulation = simulationRef.current;
  const running = simulation?.active ?? false;
  const alpha = simulation?.alpha ?? 0;
  const ticks = ticksRef.current;

  const nextSeed = seed >= MAX_SEED ? MIN_SEED : seed + 1;

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar style="light" />
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <View style={[styles.header, { width: canvasWidth }]}>
          <View style={styles.headerRow}>
            <View style={styles.eyebrow}>
              <View style={styles.eyebrowDot} />
              <Text style={styles.eyebrowText}>
                MILESTONE 3 · FORCE SIMULATION
              </Text>
            </View>
            <View style={styles.countPill}>
              <Text style={styles.countPillText}>8 nodes · 11 edges</Text>
            </View>
          </View>
          <Text style={styles.title}>rn-network-graph</Text>
          <Text style={styles.subtitle}>
            A lightweight, interactive network graph canvas for React Native —
            with a React Flow-like feel.
          </Text>
        </View>

        <View
          style={[
            styles.canvas,
            { width: canvasWidth, height: canvasHeight },
          ]}
        >
          {simulation ? (
            <>
              <Svg
                width={canvasWidth}
                height={canvasHeight}
                style={StyleSheet.absoluteFill}
                pointerEvents="none"
              >
                {simulation.edges.map(({ id, source, target, edge }) => (
                  <Line
                    key={id}
                    x1={source.x}
                    y1={source.y}
                    x2={target.x}
                    y2={target.y}
                    stroke={edge.color ?? '#8FA3BF'}
                    strokeOpacity={0.42}
                    strokeWidth={edge.directed ? 1.8 : 1.5}
                    strokeLinecap="round"
                  />
                ))}
              </Svg>

              {simulation.nodes.map((node) => {
                const { label, color } = node.graphNode;
                const size = node.radius * 2;
                return (
                  <View
                    key={node.id}
                    accessibilityRole="image"
                    accessibilityLabel={`${label ?? node.id} node`}
                    style={[
                      styles.node,
                      {
                        left: node.x - node.radius,
                        top: node.y - node.radius,
                        width: size,
                        height: size,
                        borderRadius: node.radius,
                        backgroundColor: color ?? '#22D3EE',
                        shadowColor: color ?? '#22D3EE',
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.nodeLabel,
                        size >= 72 && styles.nodeLabelLarge,
                      ]}
                    >
                      {label ?? node.id}
                    </Text>
                  </View>
                );
              })}
            </>
          ) : null}
        </View>

        <View style={[styles.controls, { width: canvasWidth }]}>
          <View style={styles.statusBlock}>
            <Text style={styles.statusEyebrow}>
              {running ? 'SIMULATING' : 'SETTLED'} · SEED {seed}
            </Text>
            <Text style={styles.statusText}>
              {running
                ? `alpha ${alpha.toFixed(3)} · tick ${ticks}`
                : `${ticks} ticks to cool · alpha ${alpha.toFixed(3)}`}
            </Text>
          </View>
          <View style={styles.controlButtons}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Switch to seed ${nextSeed}`}
              onPress={() => setSeed(nextSeed)}
              style={({ pressed }) => [
                styles.controlButton,
                pressed && styles.controlButtonPressed,
              ]}
            >
              <Text style={styles.controlButtonText}>Next seed</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Replay the layout from the start"
              onPress={() => setRunId((value) => value + 1)}
              style={({ pressed }) => [
                styles.controlButton,
                styles.controlButtonPrimary,
                pressed && styles.controlButtonPressed,
              ]}
            >
              <Text
                style={[
                  styles.controlButtonText,
                  styles.controlButtonPrimaryText,
                ]}
              >
                Replay
              </Text>
            </Pressable>
          </View>
        </View>

        <View style={[styles.notes, { width: canvasWidth }]}>
          <Text style={styles.notesTitle}>What you are looking at</Text>
          <Text style={styles.notesBody}>
            Eight nodes and eleven edges with uneven connections laid out live
            by <Text style={styles.code}>ForceSimulation</Text> from{' '}
            <Text style={styles.code}>rn-network-graph</Text>. Each frame ticks
            pairwise repulsion, edge springs, gravity, damping and collision
            until the layout cools. Same seed, same picture.
          </Text>
          <View style={styles.chips}>
            <Text style={styles.chip}>Force-directed</Text>
            <Text style={styles.chip}>Deterministic</Text>
            <Text style={styles.chip}>Pure TypeScript</Text>
            <Text style={styles.chip}>No WebView</Text>
          </View>
        </View>

        <View style={[styles.lab, { width: canvasWidth }]}>
          <View style={styles.labTopRow}>
            <Text style={styles.labEyebrow}>MILESTONE 2 · DATA MODEL</Text>
            <Text style={styles.labFn}>validateGraph()</Text>
          </View>
          <Text style={styles.labTitle}>Try the validator</Text>
          <Text style={styles.labBody}>
            Tap a sample. It calls{' '}
            <Text style={styles.code}>validateGraph()</Text> from the built{' '}
            <Text style={styles.code}>rn-network-graph</Text> package and lists
            every rejected node or edge.
          </Text>

          <View style={styles.samples}>
            {VALIDATOR_SAMPLES.map((sample) => {
              const selected = sample.id === activeSample.id;
              return (
                <Pressable
                  key={sample.id}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  onPress={() => setActiveSampleId(sample.id)}
                  style={({ pressed }) => [
                    styles.sampleChip,
                    selected && styles.sampleChipSelected,
                    pressed && styles.sampleChipPressed,
                  ]}
                >
                  <Text
                    style={[
                      styles.sampleChipText,
                      selected && styles.sampleChipTextSelected,
                    ]}
                  >
                    {sample.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <View
            style={[
              styles.result,
              validation.valid ? styles.resultValid : styles.resultInvalid,
            ]}
          >
            <View style={styles.resultHeader}>
              <View
                style={[
                  styles.resultDot,
                  {
                    backgroundColor: validation.valid
                      ? '#34D399'
                      : '#FB7185',
                  },
                ]}
              />
              <Text style={styles.resultStatus}>
                {validation.valid
                  ? 'valid'
                  : `${validation.issues.length} ${
                      validation.issues.length === 1 ? 'issue' : 'issues'
                    }`}
              </Text>
              <Text style={styles.resultMeta}>
                {activeSample.nodes.length} nodes · {activeSample.edges.length}{' '}
                edges
              </Text>
            </View>

            {validation.valid ? (
              <Text style={styles.resultEmpty}>
                No rejected items — ready for the force layout.
              </Text>
            ) : (
              validation.issues.map((issue, index) => (
                <View
                  key={`${issue.code}-${issue.index}-${index}`}
                  style={styles.issue}
                >
                  <Text style={styles.issueCode}>{issue.code}</Text>
                  <Text style={styles.issueMessage}>{issue.message}</Text>
                </View>
              ))
            )}
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#070B14',
    paddingTop:
      Platform.OS === 'android' ? (NativeStatusBar.currentHeight ?? 24) + 8 : 0,
  },
  content: {
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 48,
  },
  header: {
    marginBottom: 20,
  },
  headerRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 14,
  },
  eyebrow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: '#0F1B2E',
    borderWidth: 1,
    borderColor: '#1E3350',
  },
  countPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: '#0F1B2E',
    borderWidth: 1,
    borderColor: '#1E3350',
  },
  countPillText: {
    color: '#9FB4D0',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  eyebrowDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#34D399',
    marginRight: 7,
  },
  eyebrowText: {
    color: '#9FB4D0',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1,
  },
  title: {
    color: '#F8FAFC',
    fontSize: 34,
    fontWeight: '800',
    letterSpacing: -0.8,
  },
  subtitle: {
    color: '#94A3B8',
    fontSize: 15,
    lineHeight: 22,
    marginTop: 8,
  },
  canvas: {
    borderRadius: 28,
    borderWidth: 1,
    borderColor: '#1B2A44',
    backgroundColor: '#0B1322',
    overflow: 'hidden',
  },
  node: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
    shadowOpacity: 0.55,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 0 },
    elevation: 6,
  },
  nodeLabel: {
    color: '#07101E',
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  nodeLabelLarge: {
    fontSize: 14,
  },
  controls: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginTop: 12,
  },
  statusBlock: {
    flexShrink: 1,
    minWidth: 130,
  },
  statusEyebrow: {
    color: '#7C8DA6',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1,
  },
  statusText: {
    color: '#CBD5E1',
    fontSize: 12,
    fontWeight: '600',
    marginTop: 3,
  },
  controlButtons: {
    flexDirection: 'row',
    gap: 8,
  },
  controlButton: {
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: '#111C31',
    borderWidth: 1,
    borderColor: '#223554',
  },
  controlButtonPressed: {
    opacity: 0.7,
  },
  controlButtonPrimary: {
    backgroundColor: '#2B235B',
    borderColor: '#8B7CF6',
  },
  controlButtonText: {
    color: '#B6C5DA',
    fontSize: 12,
    fontWeight: '600',
  },
  controlButtonPrimaryText: {
    color: '#EDE9FE',
  },
  notes: {
    marginTop: 16,
    padding: 18,
    borderRadius: 20,
    backgroundColor: '#0D1626',
    borderWidth: 1,
    borderColor: '#1B2A44',
  },
  notesTitle: {
    color: '#E2E8F0',
    fontSize: 14,
    fontWeight: '700',
    marginBottom: 6,
  },
  notesBody: {
    color: '#94A3B8',
    fontSize: 13,
    lineHeight: 20,
  },
  code: {
    color: '#C4B5FD',
    fontWeight: '600',
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 14,
  },
  chip: {
    color: '#CBD5E1',
    fontSize: 11,
    fontWeight: '600',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: '#12203A',
    overflow: 'hidden',
  },
  lab: {
    marginTop: 16,
    padding: 18,
    borderRadius: 20,
    backgroundColor: '#0D1626',
    borderWidth: 1,
    borderColor: '#1B2A44',
  },
  labTopRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 12,
  },
  labEyebrow: {
    color: '#9FB4D0',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1,
  },
  labFn: {
    color: '#C4B5FD',
    fontSize: 10,
    fontWeight: '700',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: '#17143A',
    overflow: 'hidden',
  },
  labTitle: {
    color: '#F1F5F9',
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 6,
  },
  labBody: {
    color: '#94A3B8',
    fontSize: 13,
    lineHeight: 20,
  },
  samples: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 16,
    marginBottom: 16,
  },
  sampleChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: '#111C31',
    borderWidth: 1,
    borderColor: '#223554',
  },
  sampleChipSelected: {
    backgroundColor: '#2B235B',
    borderColor: '#8B7CF6',
  },
  sampleChipPressed: {
    opacity: 0.7,
  },
  sampleChipText: {
    color: '#B6C5DA',
    fontSize: 12,
    fontWeight: '600',
  },
  sampleChipTextSelected: {
    color: '#EDE9FE',
  },
  result: {
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    backgroundColor: '#0A1120',
  },
  resultValid: {
    borderColor: 'rgba(52, 211, 153, 0.35)',
  },
  resultInvalid: {
    borderColor: 'rgba(251, 113, 133, 0.35)',
  },
  resultHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  resultDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  resultStatus: {
    color: '#E2E8F0',
    fontSize: 13,
    fontWeight: '700',
  },
  resultMeta: {
    color: '#7C8DA6',
    fontSize: 11,
    marginLeft: 'auto',
  },
  resultEmpty: {
    color: '#94A3B8',
    fontSize: 12,
    lineHeight: 18,
    marginTop: 10,
  },
  issue: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#1E2C44',
  },
  issueCode: {
    color: '#FDA4AF',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.3,
    marginBottom: 4,
  },
  issueMessage: {
    color: '#CBD5E1',
    fontSize: 12,
    lineHeight: 18,
  },
});
