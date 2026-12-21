import { StatusBar } from 'expo-status-bar';
import {
  Platform,
  SafeAreaView,
  ScrollView,
  StatusBar as NativeStatusBar,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import Svg, { Line } from 'react-native-svg';

/**
 * Milestone 1 preview.
 *
 * This screen deliberately renders a hand-placed graph without using the
 * library yet. Its job is to prove that the Expo toolchain and
 * `react-native-svg` work on both platforms before we build the engine.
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

export default function App() {
  const { width: screenWidth } = useWindowDimensions();
  const canvasWidth = Math.min(screenWidth - 40, 420);
  const canvasHeight = Math.round(Math.min(Math.max(canvasWidth * 1.12, 390), 470));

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
});
