import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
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
import { validateGraph } from 'rn-network-graph';
import type { GraphEdge, GraphNode } from 'rn-network-graph';
import Svg, { Line } from 'react-native-svg';

/**
 * Milestone 1 + 2 preview.
 *
 * The canvas is a hand-placed graph that proves the native rendering stack.
 * The validator lab below imports the built `rn-network-graph` package and
 * calls `validateGraph()` on tap-friendly sample data.
 */
type PreviewNode = {
  id: string;
  label: string;
  /** Normalised position (0..1) inside the canvas. */
  x: number;
  y: number;
  color: string;
  size: number;
};

const PREVIEW_NODES: PreviewNode[] = [
  { id: 'layout', label: 'Layout', x: 0.5, y: 0.13, color: '#22D3EE', size: 64 },
  { id: 'renderer', label: 'Render', x: 0.18, y: 0.52, color: '#A78BFA', size: 64 },
  { id: 'engine', label: 'Core', x: 0.5, y: 0.47, color: '#FBBF24', size: 78 },
  { id: 'interaction', label: 'Input', x: 0.82, y: 0.52, color: '#FB7185', size: 64 },
  { id: 'physics', label: 'Physics', x: 0.5, y: 0.86, color: '#34D399', size: 68 },
];

const PREVIEW_EDGES: ReadonlyArray<readonly [string, string]> = [
  ['layout', 'renderer'],
  ['layout', 'interaction'],
  ['layout', 'engine'],
  ['renderer', 'engine'],
  ['renderer', 'physics'],
  ['interaction', 'engine'],
  ['interaction', 'physics'],
  ['engine', 'physics'],
];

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

export default function App() {
  const { width: screenWidth } = useWindowDimensions();
  const canvasWidth = Math.min(screenWidth - 40, 420);
  const canvasHeight = Math.round(Math.min(Math.max(canvasWidth * 1.12, 390), 470));
  const [activeSampleId, setActiveSampleId] = useState('dangling');
  const activeSample =
    VALIDATOR_SAMPLES.find((sample) => sample.id === activeSampleId) ??
    VALIDATOR_SAMPLES[0]!;
  const validation = validateGraph(activeSample.nodes, activeSample.edges);

  const positionedNodes = PREVIEW_NODES.map((node) => ({
    ...node,
    cx: node.x * canvasWidth,
    cy: node.y * canvasHeight,
  }));

  const nodeById = new Map(positionedNodes.map((node) => [node.id, node]));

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
              <Text style={styles.eyebrowText}>MILESTONE 1 · STATIC PREVIEW</Text>
            </View>
            <View style={styles.countPill}>
              <Text style={styles.countPillText}>5 nodes · 8 edges</Text>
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
          <Svg
            width={canvasWidth}
            height={canvasHeight}
            style={StyleSheet.absoluteFill}
            pointerEvents="none"
          >
            {PREVIEW_EDGES.map(([sourceId, targetId]) => {
              const source = nodeById.get(sourceId);
              const target = nodeById.get(targetId);
              if (!source || !target) {
                return null;
              }

              return (
                <Line
                  key={`${sourceId}-${targetId}`}
                  x1={source.cx}
                  y1={source.cy}
                  x2={target.cx}
                  y2={target.cy}
                  stroke="#8FA3BF"
                  strokeOpacity={0.38}
                  strokeWidth={1.5}
                  strokeLinecap="round"
                />
              );
            })}
          </Svg>

          {positionedNodes.map((node) => (
            <View
              key={node.id}
              accessibilityRole="image"
              accessibilityLabel={`${node.label} node`}
              style={[
                styles.node,
                {
                  left: node.cx - node.size / 2,
                  top: node.cy - node.size / 2,
                  width: node.size,
                  height: node.size,
                  borderRadius: node.size / 2,
                  backgroundColor: node.color,
                  shadowColor: node.color,
                },
              ]}
            >
              <Text
                style={[
                  styles.nodeLabel,
                  node.size >= 72 && styles.nodeLabelLarge,
                ]}
              >
                {node.label}
              </Text>
            </View>
          ))}
        </View>

        <View style={[styles.notes, { width: canvasWidth }]}>
          <Text style={styles.notesTitle}>What you are looking at</Text>
          <Text style={styles.notesBody}>
            A hand-placed graph rendered with native views and{' '}
            <Text style={styles.code}>react-native-svg</Text>. No WebView, no
            native modules of our own — it runs in Expo Go today.
          </Text>
          <View style={styles.chips}>
            <Text style={styles.chip}>Expo Go ready</Text>
            <Text style={styles.chip}>TypeScript</Text>
            <Text style={styles.chip}>iOS + Android</Text>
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
                No rejected items. This graph is ready for the layout engine.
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
  notes: {
    marginTop: 22,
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
