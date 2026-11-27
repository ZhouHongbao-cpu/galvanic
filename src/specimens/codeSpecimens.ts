export interface CuratedCodeSpecimen {
  readonly id: string;
  readonly badge: string;
  readonly title: string;
  readonly gothicSubtitle: string;
  readonly pathologyTag: string;
  readonly pathologicalCode: string;
  readonly curedCode: string;
}

export const CODE_SPECIMENS: readonly CuratedCodeSpecimen[] = [
  {
    id: 'specimen-01-plague',
    badge: '#01',
    title: 'The Exponential Plague',
    gothicSubtitle: 'O(2^n) Unmemoized Branching Recursion Storm',
    pathologyTag: '218 Redundant Probe Steps',
    pathologicalCode: `// Specimen #01: The Exponential Plague (O(2^n) Call-Stack Storm)
function fibPlague(n: number): number {
  if (n < 0) {
    return 0;
  }
  if (n === 0 || n === 1) {
    return n;
  }
  // Dual unmemoized recursion triggers an exponential galvanic storm
  const leftPulse = fibPlague(n - 1);
  const rightPulse = fibPlague(n - 2);
  return leftPulse + rightPulse;
}

fibPlague(9);
`,
    curedCode: `// Defibrillated Cure #01: O(n) Linear State Progression (-94.0% Steps!)
function clampIndex(n: number): number {
  return n <= 0 ? 0 : n;
}

function fibVital(n: number): number {
  const limit = clampIndex(n);
  if (limit <= 1) return limit;

  let prev = 0;
  let curr = 1;
  for (let step = 1; step < limit; step++) {
    const next = prev + curr;
    prev = curr;
    curr = next;
  }
  return curr;
}

fibVital(9);
`,
  },
  {
    id: 'specimen-02-monolith',
    badge: '#02',
    title: 'The Necrotic Monolith',
    gothicSubtitle: 'Pyramid of Doom (McCabe 16) + Calcified Post-Return Dead Tissue',
    pathologyTag: 'Cyclomatic 16 · Dead Tissue',
    pathologicalCode: `// Specimen #02: The Necrotic Monolith (Deep Nesting + Post-Return Dead Tissue)
interface OrderLedger {
  active: boolean;
  region: string;
  subtotal: number;
  vipRank: number;
  couponCode?: string;
  rushDispatch?: boolean;
}

function settleCursedOrder(order: OrderLedger): number {
  let finalCharge = order.subtotal;
  if (order && order.active) {
    if (order.subtotal > 0) {
      if (order.region === 'EU' || order.region === 'UK') {
        if (order.vipRank >= 3 && order.subtotal >= 200) {
          finalCharge = order.subtotal * 0.82;
        } else if (order.couponCode === 'GALVANIC15' || order.vipRank === 2) {
          finalCharge = order.subtotal * 0.88;
        } else {
          finalCharge = order.subtotal * 1.12;
        }
      } else if (order.region === 'US' || order.region === 'CA') {
        if (order.rushDispatch && order.subtotal < 100) {
          finalCharge = order.subtotal + 24;
        } else {
          finalCharge = order.subtotal * 1.06;
        }
      }
      return Math.round(finalCharge * 100) / 100;

      // NECROTIC DEAD TISSUE: Unreachable legacy reconciliation block
      const phantomRebate = order.subtotal * 0.25;
      const staleSurcharge = phantomRebate > 40 ? 15 : 5;
      finalCharge = finalCharge - phantomRebate + staleSurcharge;
      if (finalCharge < 0) {
        finalCharge = 0;
      }
      console.log('Reconciled phantom ledger:', finalCharge);
    } else {
      return 0;
    }
  } else {
    return 0;
  }
}

settleCursedOrder({
  active: true,
  region: 'EU',
  subtotal: 260,
  vipRank: 3,
  rushDispatch: false,
});
`,
    curedCode: `// Defibrillated Cure #02: 100% Equivalent Guard Clauses + Pure Policy Helpers
interface OrderLedger {
  active: boolean;
  region: string;
  subtotal: number;
  vipRank: number;
  couponCode?: string;
  rushDispatch?: boolean;
}

const EURO_ZONES = new Set(['EU', 'UK']);
const NA_ZONES = new Set(['US', 'CA']);

function isEuroVipEligible(order: OrderLedger): boolean {
  if (order.vipRank < 3) return false;
  return order.subtotal >= 200;
}

function hasStandardRebate(order: OrderLedger): boolean {
  if (order.couponCode === 'GALVANIC15') return true;
  return order.vipRank === 2;
}

function computeEuropeanRate(order: OrderLedger): number {
  if (isEuroVipEligible(order)) return order.subtotal * 0.82;
  if (hasStandardRebate(order)) return order.subtotal * 0.88;
  return order.subtotal * 1.12;
}

function computeNorthAmericaRate(order: OrderLedger): number {
  if (!order.rushDispatch) return order.subtotal * 1.06;
  if (order.subtotal < 100) return order.subtotal + 24;
  return order.subtotal * 1.06;
}

function resolveRegionalCharge(order: OrderLedger): number {
  if (EURO_ZONES.has(order.region)) return computeEuropeanRate(order);
  if (NA_ZONES.has(order.region)) return computeNorthAmericaRate(order);
  return order.subtotal;
}

function settleVitalOrder(order: OrderLedger): number {
  if (!order) return 0;
  if (!order.active) return 0;
  if (!(order.subtotal > 0)) return 0;

  const rawTotal = resolveRegionalCharge(order);
  return Math.round(rawTotal * 100) / 100;
}

settleVitalOrder({
  active: true,
  region: 'EU',
  subtotal: 260,
  vipRank: 3,
  rushDispatch: false,
});
`,
  },
  {
    id: 'specimen-03-seizure',
    badge: '#03',
    title: 'Infinite Seizure',
    gothicSubtitle: 'Inverted Termination Sign Causing Mutual-Recursion Deadlock',
    pathologyTag: 'Watchdog Trip · Tritone Bell',
    pathologicalCode: `// Specimen #03: Infinite Seizure (Inverted Convergence Sign -> Mutual Deadlock)
function daemonAlpha(charge: number): number {
  if (charge <= 0) {
    return 0;
  }
  // BUG: Increments charge on both parity branches instead of decaying!
  if (charge % 2 === 0) {
    return daemonBeta(charge + 1);
  }
  return daemonBeta(charge + 2);
}

function daemonBeta(charge: number): number {
  if (charge <= 0) {
    return 1;
  }
  return daemonAlpha(charge + 1);
}

daemonAlpha(6);
`,
    curedCode: `// Defibrillated Cure #03: Strictly Monotonic Decay Toward Base Invariant
function daemonAlphaSafe(charge: number): number {
  if (charge <= 0) return 0;
  return 1 + daemonBetaSafe(charge - 1);
}

function daemonBetaSafe(charge: number): number {
  if (charge <= 0) return 0;
  return 1 + daemonAlphaSafe(charge - 1);
}

daemonAlphaSafe(6);
`,
  },
  {
    id: 'specimen-04-thrombosis',
    badge: '#04',
    title: 'Quadratic Thrombosis',
    gothicSubtitle: 'Triple-Nested Linear Array Scans Triggering Geiger Crackle',
    pathologyTag: 'O(n^3) Inner-Loop Heat',
    pathologicalCode: `// Specimen #04: Quadratic Thrombosis (Nested Linear Scans Over Telemetry Spans)
function correlateSpansSlow(primaryIds: number[], replicaIds: number[], blockedIds: number[]): number[] {
  const matched: number[] = [];
  for (let i = 0; i < primaryIds.length; i++) {
    let seenInReplica = false;
    for (let j = 0; j < replicaIds.length; j++) {
      if (primaryIds[i] === replicaIds[j]) {
        seenInReplica = true;
      }
    }
    let isBlocked = false;
    for (let k = 0; k < blockedIds.length; k++) {
      if (primaryIds[i] === blockedIds[k]) {
        isBlocked = true;
      }
    }
    if (seenInReplica && !isBlocked && matched.indexOf(primaryIds[i]) === -1) {
      matched.push(primaryIds[i]);
    }
  }
  return matched;
}

const sampleA = Array.from({ length: 28 }, (_, i) => (i * 7) % 19);
const sampleB = Array.from({ length: 28 }, (_, i) => (i * 5) % 19);
const quarantined = [3, 11, 15];
correlateSpansSlow(sampleA, sampleB, quarantined);
`,
    curedCode: `// Defibrillated Cure #04: O(n) Constant-Time Set Indexing (Zero Nested Loops)
function correlateSpansIndexed(primaryIds: number[], replicaIds: number[], blockedIds: number[]): number[] {
  const replicaSet = new Set(replicaIds);
  const blockedSet = new Set(blockedIds);
  const emittedSet = new Set<number>();
  const matched: number[] = [];

  for (const id of primaryIds) {
    if (replicaSet.has(id) && !blockedSet.has(id) && !emittedSet.has(id)) {
      emittedSet.add(id);
      matched.push(id);
    }
  }
  return matched;
}

const sampleA = Array.from({ length: 28 }, (_, i) => (i * 7) % 19);
const sampleB = Array.from({ length: 28 }, (_, i) => (i * 5) % 19);
const quarantined = [3, 11, 15];
correlateSpansIndexed(sampleA, sampleB, quarantined);
`,
  },
];
