import { StatusBar } from 'expo-status-bar';
import { useCallback, useState } from 'react';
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
import { NetworkGraph, validateGraph } from 'rn-network-graph';
import type {
  ForcePresetName,
  GraphEdge,
  GraphNode,
  RenderNode,
} from 'rn-network-graph';
import { DEMO_EDGES, DEMO_NODES } from './demoGraph';

/**
 * Milestone 6 preview.
 *
 * The canvas in the header is a `<NetworkGraph />` imported from the built
 * `rn-network-graph` package. It shows the developer-experience features:
 * force presets, theme presets, custom node rendering through `renderNode`,
 * and the long-press / drag lifecycle callbacks.
 *
 * The validator lab below imports `validateGraph()` from the same package and
 * checks sample graphs on tap.
 */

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

const FORCE_PRESET_NAMES: ForcePresetName[] = [
  'balanced',
  'compact',
  'clustered',
  'spread',
];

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

  // Remounting the component with a new `key` starts a fresh simulation from
  // the seeded starting positions and resets the viewport and any pinned
  // nodes — that is what Replay and Next seed do.
  const [seed, setSeed] = useState(MIN_SEED);
  const [runId, setRunId] = useState(0);
  const [animate, setAnimate] = useState(true);
  const [showEdgeLabels, setShowEdgeLabels] = useState(false);
  const [preset, setPreset] = useState<ForcePresetName>('balanced');
  const [customNodes, setCustomNodes] = useState(false);
  const [transformViewport, setTransformViewport] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [lastTap, setLastTap] = useState<string | null>(null);

  // A ring-style node body: proportional border, tinted by the node colour and
  // highlighted while pinned. Memoised so the graph keeps its render skipping.
  const renderNode = useCallback<RenderNode>(
    (node, { radius, pinned }) => {
      const color = node.color ?? '#7DD3FC';
      return (
        <View
          style={{
            width: radius * 2,
            height: radius * 2,
            borderRadius: radius,
            borderWidth: Math.max(1.5, radius * 0.35),
            borderColor: color,
            backgroundColor: pinned
              ? 'rgba(244, 114, 182, 0.4)'
              : 'rgba(255, 255, 255, 0.08)',
          }}
        />
      );
    },
    [],
  );

  const nextSeed = seed >= MAX_SEED ? MIN_SEED : seed + 1;

  const replay = () => {
    setRunId((value) => value + 1);
    setZoom(1);
    setLastTap(null);
  };

  const switchSeed = () => {
    setSeed(nextSeed);
    setZoom(1);
    setLastTap(null);
  };

  const toggleAnimate = () => {
    if (!animate) {
      // Turning animation back on replays from the spiral, because the
      // existing simulation has already cooled down.
      replay();
    }
    setAnimate(!animate);
  };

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
                MILESTONE 6 · DEVELOPER EXPERIENCE
              </Text>
            </View>
            <View style={styles.countPill}>
              <Text style={styles.countPillText}>24 nodes · 33 edges</Text>
            </View>
          </View>
          <Text style={styles.title}>rn-network-graph</Text>
          <Text style={styles.subtitle}>
            A lightweight, interactive network graph canvas for React Native —
            with a React Flow-like feel.
          </Text>
        </View>

        <NetworkGraph
          key={`${seed}-${runId}`}
          nodes={DEMO_NODES}
          edges={DEMO_EDGES}
          width={canvasWidth}
          height={canvasHeight}
          // Slightly more gravity than the default keeps 24 nodes inside
          // phone-width canvases; the default nodeRadius is already 6 px.
          preset={preset}
          config={{ seed, gravity: 0.01 }}
          animate={animate}
          showEdgeLabels={showEdgeLabels}
          viewportMode={transformViewport ? 'transform' : 'project'}
          renderNode={customNodes ? renderNode : undefined}
          onNodePress={(node) =>
            setLastTap(`node · ${node.label ?? node.id}`)
          }
          onNodeLongPress={(node) =>
            setLastTap(`long-press · ${node.label ?? node.id}`)
          }
          onNodeDragEnd={(node) =>
            setLastTap(`dropped · ${node.label ?? node.id}`)
          }
          onEdgePress={(edge) =>
            setLastTap(
              `edge · ${edge.id}${edge.label ? ` “${edge.label}”` : ''}`,
            )
          }
          onBackgroundPress={() => setLastTap('background')}
          onViewportChange={(next) => setZoom(next.scale)}
          style={styles.canvas}
          testID="demo-graph"
        />

        <View style={[styles.controls, { width: canvasWidth }]}>
          <View style={styles.statusBlock}>
            <Text style={styles.statusEyebrow}>
              ZOOM {Math.round(zoom * 100)}% · SEED {seed} ·{' '}
              {preset.toUpperCase()}
            </Text>
            <Text style={styles.statusText}>
              {lastTap === null
                ? 'Drag a node, hold it, pan the canvas or pinch to zoom'
                : `Last ${lastTap}`}
            </Text>
          </View>
          <View style={styles.controlButtons}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Switch to seed ${nextSeed}`}
              onPress={switchSeed}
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
              onPress={replay}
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

        <View style={[styles.toggles, { width: canvasWidth }]}>
          <Pressable
            accessibilityRole="switch"
            accessibilityState={{ checked: animate }}
            accessibilityLabel="Animate the layout"
            onPress={toggleAnimate}
            style={({ pressed }) => [
              styles.toggleChip,
              animate && styles.toggleChipOn,
              pressed && styles.controlButtonPressed,
            ]}
          >
            <View
              style={[styles.toggleDot, animate && styles.toggleDotOn]}
            />
            <Text
              style={[
                styles.toggleChipText,
                animate && styles.toggleChipTextOn,
              ]}
            >
              {animate ? 'Animate on' : 'Animate off'}
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="switch"
            accessibilityState={{ checked: showEdgeLabels }}
            accessibilityLabel="Show edge labels"
            onPress={() => setShowEdgeLabels((value) => !value)}
            style={({ pressed }) => [
              styles.toggleChip,
              showEdgeLabels && styles.toggleChipOn,
              pressed && styles.controlButtonPressed,
            ]}
          >
            <View
              style={[
                styles.toggleDot,
                showEdgeLabels && styles.toggleDotOn,
              ]}
            />
            <Text
              style={[
                styles.toggleChipText,
                showEdgeLabels && styles.toggleChipTextOn,
              ]}
            >
              {showEdgeLabels ? 'Edge labels on' : 'Edge labels off'}
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="switch"
            accessibilityState={{ checked: customNodes }}
            accessibilityLabel="Render custom node bodies"
            onPress={() => setCustomNodes((value) => !value)}
            style={({ pressed }) => [
              styles.toggleChip,
              customNodes && styles.toggleChipOn,
              pressed && styles.controlButtonPressed,
            ]}
          >
            <View
              style={[styles.toggleDot, customNodes && styles.toggleDotOn]}
            />
            <Text
              style={[
                styles.toggleChipText,
                customNodes && styles.toggleChipTextOn,
              ]}
            >
              {customNodes ? 'Custom nodes on' : 'Custom nodes off'}
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="switch"
            accessibilityState={{ checked: transformViewport }}
            accessibilityLabel="Move the node layer with one native transform"
            onPress={() => setTransformViewport((value) => !value)}
            style={({ pressed }) => [
              styles.toggleChip,
              transformViewport && styles.toggleChipOn,
              pressed && styles.controlButtonPressed,
            ]}
          >
            <View
              style={[
                styles.toggleDot,
                transformViewport && styles.toggleDotOn,
              ]}
            />
            <Text
              style={[
                styles.toggleChipText,
                transformViewport && styles.toggleChipTextOn,
              ]}
            >
              {transformViewport ? 'Layer transform on' : 'Layer transform off'}
            </Text>
          </Pressable>
        </View>

        <View style={[styles.toggles, { width: canvasWidth }]}>
          <Text style={styles.presetLabel}>PRESET</Text>
          {FORCE_PRESET_NAMES.map((name) => {
            const selected = name === preset;
            return (
              <Pressable
                key={name}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                accessibilityLabel={`Use the ${name} force preset`}
                onPress={() => setPreset(name)}
                style={({ pressed }) => [
                  styles.toggleChip,
                  selected && styles.toggleChipOn,
                  pressed && styles.controlButtonPressed,
                ]}
              >
                <Text
                  style={[
                    styles.toggleChipText,
                    selected && styles.toggleChipTextOn,
                  ]}
                >
                  {name}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View style={[styles.notes, { width: canvasWidth }]}>
          <Text style={styles.notesTitle}>What you are looking at</Text>
          <Text style={styles.notesBody}>
            Twenty-four nodes and thirty-three edges in five colour-coded
            clusters, rendered by{' '}
            <Text style={styles.code}>&lt;NetworkGraph /&gt;</Text> from{' '}
            <Text style={styles.code}>rn-network-graph</Text>. The preset chips
            switch force layouts, Custom nodes swaps the default dots for your
            own <Text style={styles.code}>renderNode</Text> content (the ring
            turns pink while a node is pinned), and holding a node or dropping
            one after a drag updates the readout above. Pan, pinch, tap and
            drag all still work. Replay and Next seed remount the graph, which
            resets the zoom and releases every pinned node.
          </Text>
          <View style={styles.chips}>
            <Text style={styles.chip}>Force presets</Text>
            <Text style={styles.chip}>Theme presets</Text>
            <Text style={styles.chip}>Custom renderNode</Text>
            <Text style={styles.chip}>Long press &amp; drag events</Text>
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
  toggles: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
    marginTop: 10,
  },
  toggleChip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: '#0D1626',
    borderWidth: 1,
    borderColor: '#1B2A44',
  },
  presetLabel: {
    color: '#7C8DA6',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1,
    marginRight: 2,
  },
  toggleChipOn: {
    backgroundColor: '#12243F',
    borderColor: '#356093',
  },
  toggleDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginRight: 7,
    backgroundColor: '#3F5068',
  },
  toggleDotOn: {
    backgroundColor: '#34D399',
  },
  toggleChipText: {
    color: '#8FA3BF',
    fontSize: 12,
    fontWeight: '600',
  },
  toggleChipTextOn: {
    color: '#E2E8F0',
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
