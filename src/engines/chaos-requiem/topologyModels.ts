import type { OrganNodeKind } from '../../chimera-core/types';

export type CircuitBreakerState = 'CLOSED' | 'OPEN' | 'HALF_OPEN';

export interface ChaosNodeBlueprint {
  readonly id: string;
  readonly label: string;
  readonly kind: Extract<OrganNodeKind, 'gateway' | 'service' | 'cache' | 'database' | 'queue'>;
  readonly capacityQps: number;
  readonly baseLatencyMs: number;
  readonly x: number;
  readonly y: number;
  readonly isFaultTarget?: boolean;
  readonly isQuarantineVault?: boolean;
}

export interface ChaosEdgeBlueprint {
  readonly id: string;
  readonly sourceId: string;
  readonly targetId: string;
  readonly retryMultiplier: number;
  readonly isCacheBypassPath?: boolean;
}

export type ChaosFaultPattern = 'cache-stampede' | 'cascading-retry' | 'poison-backpressure';

export interface ChaosScenarioDefinition {
  readonly id: string;
  readonly codeName: string;
  readonly subtitle: string;
  readonly faultPattern: ChaosFaultPattern;
  readonly defaultSeed: number;
  readonly defaultFaultIntensity: number; // 0.0 .. 1.0
  readonly defaultRetryCount: number;
  readonly ingressQps: number;
  readonly nodes: readonly ChaosNodeBlueprint[];
  readonly edges: readonly ChaosEdgeBlueprint[];
  readonly pathologySummary: string;
  readonly wardPrescription: string;
}
