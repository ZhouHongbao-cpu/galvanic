export type ApplicationDomain = 'vivisector' | 'requiem';

export type TissueHealthClass = 'vital' | 'strained' | 'necrotic' | 'calcified';

export type OrganNodeKind =
  | 'function'
  | 'loop'
  | 'branch'
  | 'entrypoint'
  | 'gateway'
  | 'service'
  | 'cache'
  | 'database'
  | 'queue';

export interface OrganNode {
  readonly id: string;
  readonly label: string;
  readonly kind: OrganNodeKind;
  readonly complexityScore: number; // 0..100 normalized pathology burden
  readonly cyclomaticRaw: number; // McCabe cyclomatic complexity or service fan-out
  readonly healthClass: TissueHealthClass;
  readonly sourceLineStart?: number;
  readonly sourceLineEnd?: number;
  readonly circuitState?: 'CLOSED' | 'OPEN' | 'HALF_OPEN';
  // Mutated in-place at 60fps by WASM physics kernel within [-0.88, +0.88]
  x: number;
  y: number;
  vx: number;
  vy: number;
  pulseEnergy: number; // 0.0 .. 1.0 bio-electric activation energy
}

export interface SynapseEdge {
  readonly id: string;
  readonly sourceId: string;
  readonly targetId: string;
  readonly weight: number;
  readonly isPathological: boolean;
  arcIntensity: number; // 0.0 .. 1.0 synaptic arc luminescence
}

export type TelemetryEventKind =
  | 'ENTER_NODE'
  | 'EXIT_NODE'
  | 'LOOP_ITERATION'
  | 'BRANCH_DECISION'
  | 'ALLOCATION_SPIKE'
  | 'CIRCUIT_TRIP'
  | 'FATAL_SEIZURE';

export interface TelemetryFrame {
  readonly stepIndex: number;
  readonly timestampMs: number;
  readonly activeNodeId: string;
  readonly activeEdgeId?: string;
  readonly eventKind: TelemetryEventKind;
  readonly stackDepth: number;
  readonly loopHeat: number; // 0.0 .. 1.0 drives Geiger crackle density
  readonly instabilityIndex: number; // 0.0 .. 1.0 drives cardiac BPM & shader distortion
  readonly sourceLine?: number;
  readonly note?: string;
}

export interface DiagnosticFinding {
  readonly id: string;
  readonly severity: 'critical' | 'warning' | 'info';
  readonly title: string;
  readonly locationLabel: string;
  readonly sourceLine?: number;
  readonly explanation: string;
  readonly surgicalPrescription: string;
}

export interface AutopsyMetrics {
  readonly vitalityScore: number; // 0..100 overall vitality health index
  readonly maxCyclomatic: number;
  readonly necroticNodeCount: number;
  readonly totalExecutionSteps: number;
  readonly peakStackOrQueueDepth: number;
  readonly shannonEntropyBits: number;
  readonly haltedByWatchdog: boolean;
  readonly availabilityPct?: number; // Chaos Requiem SLA metric
}

export interface SyntaxPathologyReport {
  readonly message: string;
  readonly line: number;
  readonly column: number;
}

export interface ChimeraAutopsySession {
  readonly sessionId: string;
  readonly domain: ApplicationDomain;
  readonly title: string;
  readonly nodes: OrganNode[];
  readonly edges: SynapseEdge[];
  readonly frames: TelemetryFrame[];
  readonly metrics: AutopsyMetrics;
  readonly findings: DiagnosticFinding[];
  readonly deadCodeLines?: number[];
  readonly lineComplexityMap?: Record<number, number>;
  readonly evaluationOutput?: string;
  readonly fatalError?: string;
  readonly syntaxError?: SyntaxPathologyReport;
}

export interface DefibrillationDelta {
  readonly vitalityDelta: number;
  readonly cyclomaticDeltaPct: number;
  readonly stepsDeltaPct: number;
  readonly stackDeltaPct: number;
  readonly entropyDeltaBits: number;
  readonly necroticCleared: number;
}

export interface DefibrillationComparison {
  readonly pathological: ChimeraAutopsySession;
  readonly cured: ChimeraAutopsySession;
  readonly curedSourceCode: string;
  readonly delta: DefibrillationDelta;
}

export interface WorkspacePermalinkState {
  readonly domain: ApplicationDomain;
  readonly specimenId: string;
  readonly customCode?: string;
  readonly surgicalMode: boolean;
  readonly chaosScenarioId?: string;
  readonly resilienceWards?: boolean;
  readonly faultIntensity?: number;
}
