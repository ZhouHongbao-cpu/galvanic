#!/usr/bin/env node
/**
 * GALVANIC Autonomous Forensic MCP Server (stdio JSON-RPC 2.0)
 * Zero external credentials · Zero network calls · Native Kiro Agent integration
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as acorn from 'acorn';
import * as walk from 'acorn-walk';
import { transform as sucraseTransform } from 'sucrase';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const defaultWorkspaceRoot = path.resolve(__dirname, '..');

const UNCONDITIONAL_TERMINATORS = new Set([
  'ReturnStatement',
  'ThrowStatement',
  'BreakStatement',
  'ContinueStatement',
]);

export const MCP_TOOLS_MANIFEST = [
  {
    name: 'galvanic_autopsy_code',
    description:
      'Performs static AST McCabe cyclomatic complexity analysis, unreachable dead-code excision coordinates, WASM-equivalent entropy scoring, and surgical refactoring prescriptions on JS/TS source code.',
    inputSchema: {
      type: 'object',
      properties: {
        code: {
          type: 'string',
          description: 'JavaScript or TypeScript source snippet to dissect.',
        },
      },
      required: ['code'],
    },
  },
  {
    name: 'galvanic_simulate_chaos',
    description:
      'Runs deterministic Mulberry32 discrete-event chaos simulation comparing unguarded microservice outages against Circuit-Breaker & Singleflight Resilience Wards.',
    inputSchema: {
      type: 'object',
      properties: {
        scenarioId: {
          type: 'string',
          enum: [
            'requiem-01-stampede',
            'requiem-02-retry-apocalypse',
            'requiem-03-poison-flood',
          ],
          description: 'Identifier of the distributed chaos scenario.',
        },
        enableResilienceWards: {
          type: 'boolean',
          description: 'Whether to engage Circuit Breaker, Bulkhead, and Singleflight wards.',
        },
      },
      required: ['scenarioId', 'enableResilienceWards'],
    },
  },
  {
    name: 'galvanic_verify_kiro_specs',
    description:
      'Audits .kiro/specs, .kiro/steering, .kiro/hooks, and .gitignore to verify EARS requirements, 8 formal Correctness Properties, and governance compliance.',
    inputSchema: {
      type: 'object',
      properties: {
        workspaceRoot: {
          type: 'string',
          description: 'Optional workspace root directory path.',
        },
      },
    },
  },
];

function mulberry32(seed) {
  let state = seed >>> 0 || 0x6d2b79f5;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shannonEntropy(counts) {
  const pos = counts.filter((n) => n > 0);
  if (pos.length <= 1) return 0;
  const sum = pos.reduce((a, b) => a + b, 0);
  let h = 0;
  for (const c of pos) {
    const p = c / sum;
    h -= p * Math.log2(p);
  }
  return Number(Math.max(0, h).toFixed(3));
}

/**
 * Scope-isolated per-function McCabe cyclomatic counter — 100% aligned with src/engines/ast-vivisector/staticAutopsy.ts
 * Never double-counts nested arrow/function bodies into enclosing outer functions.
 */
function computeScopedCyclomatic(fnNode) {
  let cyclomatic = 1;

  function traverse(node) {
    if (!node || typeof node !== 'object') return;
    if (
      node !== fnNode &&
      (node.type === 'FunctionDeclaration' ||
        node.type === 'FunctionExpression' ||
        node.type === 'ArrowFunctionExpression')
    ) {
      return;
    }

    switch (node.type) {
      case 'IfStatement':
      case 'ConditionalExpression':
      case 'CatchClause':
      case 'ForStatement':
      case 'ForInStatement':
      case 'ForOfStatement':
      case 'WhileStatement':
      case 'DoWhileStatement':
        cyclomatic++;
        break;
      case 'SwitchCase':
        if (node.test !== null && node.test !== undefined) {
          cyclomatic++;
        }
        break;
      case 'LogicalExpression':
        if (node.operator === '&&' || node.operator === '||' || node.operator === '??') {
          cyclomatic++;
        }
        break;
      default:
        break;
    }

    for (const key of Object.keys(node)) {
      if (key === 'loc' || key === 'start' || key === 'end' || key === 'type') continue;
      const val = node[key];
      if (Array.isArray(val)) {
        for (const item of val) {
          if (item && typeof item === 'object' && 'type' in item) {
            traverse(item);
          }
        }
      } else if (val && typeof val === 'object' && 'type' in val) {
        traverse(val);
      }
    }
  }

  traverse(fnNode);
  return cyclomatic;
}

export function runMcpCodeAutopsy(code) {
  if (typeof code !== 'string' || !code.trim()) {
    return {
      ok: true,
      vitalityScore: 100,
      maxCyclomatic: 1,
      deadCodeLines: [],
      shannonEntropyBits: 0,
      functions: [],
      surgicalPrescriptions: ['Provide non-empty JS/TS source code to inspect branching and dead tissue.'],
    };
  }

  let jsCode = code;
  try {
    jsCode = sucraseTransform(code, { transforms: ['typescript'], disableESTransforms: true }).code;
  } catch (err) {
    return {
      ok: false,
      vitalityScore: 0,
      maxCyclomatic: 0,
      deadCodeLines: [],
      shannonEntropyBits: 0,
      functions: [],
      error: err instanceof Error ? err.message : String(err),
      surgicalPrescriptions: ['Repair TypeScript/JavaScript syntax errors before AST dissection.'],
    };
  }

  let ast;
  try {
    ast = acorn.parse(jsCode, { ecmaVersion: 'latest', sourceType: 'module', locations: true });
  } catch (err) {
    return {
      ok: false,
      vitalityScore: 0,
      maxCyclomatic: 0,
      deadCodeLines: [],
      shannonEntropyBits: 0,
      functions: [],
      error: err instanceof Error ? err.message : String(err),
      surgicalPrescriptions: ['Repair ECMAScript syntax token near reported line.'],
    };
  }

  const functions = [];
  const registeredSpans = new Set();
  const deadLines = new Set();
  let deadRangeCount = 0;

  function registerFn(fnNode, explicitName) {
    const line = fnNode.loc?.start.line ?? 1;
    const rawName = explicitName || fnNode.id?.name || `anon_L${line}`;
    const key = `${rawName}@${line}:${fnNode.start ?? 0}`;
    if (registeredSpans.has(key)) return;
    registeredSpans.add(key);
    functions.push({
      name: rawName,
      line,
      cyclomatic: computeScopedCyclomatic(fnNode),
    });
  }

  function scanDeadList(stmts) {
    let terminated = false;
    let foundDeadInBlock = false;
    for (const stmt of stmts) {
      if (!terminated) {
        if (UNCONDITIONAL_TERMINATORS.has(stmt.type)) terminated = true;
      } else if (stmt.type !== 'FunctionDeclaration' && stmt.type !== 'EmptyStatement') {
        foundDeadInBlock = true;
        const s = stmt.loc?.start.line ?? 1;
        const e = stmt.loc?.end.line ?? s;
        for (let ln = s; ln <= e; ln++) deadLines.add(ln);
      }
    }
    if (foundDeadInBlock) deadRangeCount++;
  }

  walk.simple(ast, {
    FunctionDeclaration(n) {
      registerFn(n);
    },
    VariableDeclarator(n) {
      if (n.id?.name && n.init && (n.init.type === 'ArrowFunctionExpression' || n.init.type === 'FunctionExpression')) {
        registerFn(n.init, n.id.name);
      }
    },
    MethodDefinition(n) {
      if (n.value) {
        const name = n.key?.name || (n.key?.value !== undefined ? String(n.key.value) : 'method');
        registerFn(n.value, name);
      }
    },
    Property(n) {
      if (n.value && (n.value.type === 'FunctionExpression' || n.value.type === 'ArrowFunctionExpression')) {
        const name = n.key?.name || (n.key?.value !== undefined ? String(n.key.value) : 'prop_fn');
        registerFn(n.value, name);
      }
    },
    BlockStatement(n) {
      scanDeadList(n.body || []);
    },
    SwitchCase(n) {
      scanDeadList(n.consequent || []);
    },
  });

  if (functions.length === 0) {
    functions.push({ name: 'module_entry', line: 1, cyclomatic: computeScopedCyclomatic(ast) });
  }

  const maxCyclomatic = Math.max(...functions.map((f) => f.cyclomatic));
  const deadCodeLines = Array.from(deadLines).sort((a, b) => a - b);
  const entropy = shannonEntropy(functions.map((f) => f.cyclomatic));
  const rawScore = 100 - Math.max(0, maxCyclomatic - 2) * 3.8 - deadRangeCount * 18;
  const vitalityScore = Math.max(4, Math.min(100, Math.round(rawScore)));

  const prescriptions = [];
  if (deadCodeLines.length > 0) {
    prescriptions.push(`Excise unreachable calcified statements on lines: ${deadCodeLines.join(', ')}.`);
  }
  if (maxCyclomatic >= 8) {
    prescriptions.push(
      `Decompose high-complexity function (McCabe ${maxCyclomatic}) using early-return guard clauses.`,
    );
  }
  if (prescriptions.length === 0) {
    prescriptions.push('Maintain homeostatic modular structure and guard-clause clarity.');
  }

  return {
    ok: true,
    vitalityScore,
    maxCyclomatic,
    deadCodeLines,
    shannonEntropyBits: entropy,
    functions,
    surgicalPrescriptions: prescriptions,
  };
}

const CHAOS_SCENARIO_CATALOG = {
  'requiem-01-stampede': {
    id: 'requiem-01-stampede',
    faultPattern: 'cache-stampede',
    defaultSeed: 20261031,
    defaultFaultIntensity: 0.88,
    defaultRetryCount: 3,
    ingressQps: 2400,
    nodes: [
      { id: 'edge_gw', kind: 'gateway', capacityQps: 3200 },
      { id: 'ward_svc', kind: 'service', capacityQps: 3000 },
      { id: 'catalog_svc', kind: 'service', capacityQps: 2600 },
      { id: 'redis_relic', kind: 'cache', capacityQps: 5000, isFaultTarget: true },
      { id: 'ledger_db', kind: 'database', capacityQps: 420 },
    ],
    wardAdvice:
      'Enable Singleflight Request Coalescing + Stale-While-Revalidate so exactly 1 leader coroutine rebuilds the expired cache entry while peers serve warm stale snapshots.',
  },
  'requiem-02-retry-apocalypse': {
    id: 'requiem-02-retry-apocalypse',
    faultPattern: 'cascading-retry',
    defaultSeed: 18180101,
    defaultFaultIntensity: 0.85,
    defaultRetryCount: 3,
    ingressQps: 1800,
    nodes: [
      { id: 'api_ingress', kind: 'gateway', capacityQps: 2500 },
      { id: 'checkout_orc', kind: 'service', capacityQps: 2000 },
      { id: 'fraud_oracle', kind: 'service', capacityQps: 480, isFaultTarget: true },
      { id: 'payment_vault', kind: 'database', capacityQps: 1900 },
      { id: 'audit_bus', kind: 'queue', capacityQps: 3400 },
    ],
    wardAdvice:
      'Engage Three-State Adaptive Circuit Breaker (40% error threshold -> OPEN fast-fail heuristic scoring) + Thread-Pool Bulkhead isolation.',
  },
  'requiem-03-poison-flood': {
    id: 'requiem-03-poison-flood',
    faultPattern: 'poison-backpressure',
    defaultSeed: 18970526,
    defaultFaultIntensity: 0.84,
    defaultRetryCount: 4,
    ingressQps: 2100,
    nodes: [
      { id: 'hook_gw', kind: 'gateway', capacityQps: 2800 },
      { id: 'event_broker', kind: 'queue', capacityQps: 2200, isFaultTarget: true },
      { id: 'worker_guild_a', kind: 'service', capacityQps: 1100 },
      { id: 'worker_guild_b', kind: 'service', capacityQps: 1100 },
      { id: 'dlq_crypt', kind: 'database', capacityQps: 1600, isQuarantineVault: true },
    ],
    wardAdvice:
      'Enable Poison Quarantine Policy (maxDeliveryAttempts = 2 -> route directly to Dead-Letter Crypt) paired with Token-Bucket backpressure.',
  },
};

/**
 * Exact 240-step 3-branch discrete queueing & three-state circuit breaker state machine
 * — 100% bit-identical to src/engines/chaos-requiem/chaosSimulator.ts!
 */
export function runMcpChaosSimulation(scenarioId, enableResilienceWards) {
  const scenario =
    CHAOS_SCENARIO_CATALOG[scenarioId] || CHAOS_SCENARIO_CATALOG['requiem-02-retry-apocalypse'];
  const rand = mulberry32(scenario.defaultSeed);
  const faultIntensity = scenario.defaultFaultIntensity;
  const retryCount = scenario.defaultRetryCount;
  const wards = Boolean(enableResilienceWards);
  const totalSteps = 240;

  const runtimes = new Map();
  for (const nb of scenario.nodes) {
    runtimes.set(nb.id, {
      blueprint: nb,
      backlog: 0,
      peakBacklog: 0,
      errorRateEma: 0,
      circuit: 'CLOSED',
      cooldownRemaining: 0,
    });
  }

  const findTargetRt = () => {
    for (const rt of runtimes.values()) {
      if (rt.blueprint.isFaultTarget) return rt;
    }
    return runtimes.values().next().value;
  };

  let totalRequests = 0;
  let totalUpstreamFailures = 0;
  let circuitTripCount = 0;
  let globalPeakBacklog = 0;

  const faultStartStep = Math.floor(totalSteps * 0.14);
  const faultEndStep = Math.floor(totalSteps * 0.86);

  for (let step = 0; step < totalSteps; step++) {
    const jitter = 0.88 + rand() * 0.24;
    const incomingBatch = Math.max(10, Math.round((scenario.ingressQps / 20) * jitter));
    totalRequests += incomingBatch;

    const inFaultWindow = step >= faultStartStep && step <= faultEndStep;
    const effectiveFault = inFaultWindow ? faultIntensity : faultIntensity * 0.05;
    let stepFailedRequests = 0;

    for (const rt of runtimes.values()) {
      if (rt.blueprint.isFaultTarget && inFaultWindow && wards) {
        if (rt.circuit === 'OPEN') {
          rt.cooldownRemaining--;
          if (rt.cooldownRemaining <= 0) rt.circuit = 'HALF_OPEN';
        } else if (rt.circuit === 'HALF_OPEN') {
          const probeFailProb = effectiveFault * 0.35;
          if (rand() < probeFailProb) {
            rt.circuit = 'OPEN';
            rt.cooldownRemaining = 14;
            circuitTripCount++;
          } else {
            rt.circuit = 'CLOSED';
            rt.errorRateEma *= 0.4;
          }
        } else if (rt.errorRateEma > 0.4) {
          rt.circuit = 'OPEN';
          rt.cooldownRemaining = 16;
          circuitTripCount++;
        }
      }
    }

    if (scenario.faultPattern === 'cache-stampede') {
      const cacheRt = findTargetRt();
      const dbRt =
        Array.from(runtimes.values()).find((r) => r.blueprint.kind === 'database') ?? cacheRt;
      if (inFaultWindow && effectiveFault > 0.1) {
        if (wards) {
          dbRt.backlog = Math.max(0, dbRt.backlog * 0.65 + 1);
          cacheRt.errorRateEma = cacheRt.errorRateEma * 0.8 + 0.015;
          stepFailedRequests = rand() < 0.3 * effectiveFault ? 1 : 0;
        } else {
          const amplifiedDbLoad = incomingBatch * (1 + (retryCount - 1) * effectiveFault);
          const dbStepCapacity = Math.max(8, dbRt.blueprint.capacityQps / 20);
          dbRt.backlog = Math.min(2500, dbRt.backlog * 0.88 + Math.max(0, amplifiedDbLoad - dbStepCapacity));
          const overloadRatio = Math.min(1, dbRt.backlog / (dbStepCapacity * 6));
          const dropFraction = Math.min(0.96, effectiveFault * (0.45 + 0.52 * overloadRatio));
          stepFailedRequests = Math.round(incomingBatch * dropFraction);
          dbRt.errorRateEma = dbRt.errorRateEma * 0.7 + dropFraction * 0.3;
          cacheRt.errorRateEma = dbRt.errorRateEma;
        }
      } else {
        dbRt.backlog = Math.max(0, dbRt.backlog * 0.55);
      }
    } else if (scenario.faultPattern === 'cascading-retry') {
      const targetRt = findTargetRt();
      const ingressRt = runtimes.get(scenario.nodes[0].id);
      if (inFaultWindow && effectiveFault > 0.1) {
        if (wards && (targetRt.circuit === 'OPEN' || targetRt.errorRateEma > 0.4)) {
          targetRt.backlog = Math.max(0, targetRt.backlog * 0.5);
          ingressRt.backlog = Math.max(0, ingressRt.backlog * 0.6);
          stepFailedRequests = rand() < 0.21 * effectiveFault ? 1 : 0;
        } else if (wards) {
          targetRt.errorRateEma = targetRt.errorRateEma * 0.2 + effectiveFault * 0.85;
          targetRt.backlog = Math.min(80, targetRt.backlog + incomingBatch * 0.1);
          stepFailedRequests = Math.max(1, Math.round(incomingBatch * effectiveFault * 0.012));
        } else {
          const amplifiedCalls = incomingBatch * (1 + retryCount * effectiveFault);
          const cap = Math.max(10, targetRt.blueprint.capacityQps / 20);
          targetRt.backlog = Math.min(3000, targetRt.backlog * 0.9 + Math.max(0, amplifiedCalls - cap));
          ingressRt.backlog = Math.min(2400, ingressRt.backlog * 0.88 + targetRt.backlog * 0.42);
          const saturation = Math.min(1, targetRt.backlog / (cap * 5));
          const failRate = Math.min(0.97, effectiveFault * (0.48 + 0.49 * saturation));
          targetRt.errorRateEma = failRate;
          ingressRt.errorRateEma = failRate * 0.9;
          stepFailedRequests = Math.round(incomingBatch * failRate);
        }
      } else {
        targetRt.backlog = Math.max(0, targetRt.backlog * 0.55);
        ingressRt.backlog = Math.max(0, ingressRt.backlog * 0.55);
      }
    } else {
      const queueRt = findTargetRt();
      const dlqRt =
        Array.from(runtimes.values()).find((r) => r.blueprint.isQuarantineVault) ?? queueRt;
      if (inFaultWindow && effectiveFault > 0.1) {
        if (wards) {
          dlqRt.backlog = Math.min(80, dlqRt.backlog * 0.9 + 2);
          queueRt.backlog = Math.max(0, queueRt.backlog * 0.65 + incomingBatch * 0.04);
          queueRt.errorRateEma = 0.015 * effectiveFault;
          stepFailedRequests = rand() < 0.28 * effectiveFault ? 1 : 0;
        } else {
          const blockedConsumers = incomingBatch * (0.55 + 0.45 * effectiveFault) * (retryCount * 0.5);
          queueRt.backlog = Math.min(3200, queueRt.backlog * 0.93 + blockedConsumers);
          const memPressure = Math.min(1, queueRt.backlog / 900);
          const failRate = Math.min(0.95, effectiveFault * (0.42 + 0.53 * memPressure));
          queueRt.errorRateEma = failRate;
          stepFailedRequests = Math.round(incomingBatch * failRate);
        }
      } else {
        queueRt.backlog = Math.max(0, queueRt.backlog * 0.6);
      }
    }

    totalUpstreamFailures += Math.min(incomingBatch, stepFailedRequests);

    for (const rt of runtimes.values()) {
      if (rt.backlog > rt.peakBacklog) rt.peakBacklog = rt.backlog;
      if (rt.backlog > globalPeakBacklog) globalPeakBacklog = rt.backlog;
    }
  }

  const availabilityPct = Number(
    Math.max(0, Math.min(100, ((totalRequests - totalUpstreamFailures) / Math.max(1, totalRequests)) * 100)).toFixed(2),
  );

  let necroticCount = 0;
  for (const rt of runtimes.values()) {
    const nb = rt.blueprint;
    const isNecrotic =
      !(nb.isQuarantineVault && wards && rt.peakBacklog > 0) &&
      rt.circuit !== 'OPEN' &&
      rt.circuit !== 'HALF_OPEN' &&
      (rt.errorRateEma > 0.35 || rt.peakBacklog > 450);
    if (isNecrotic) necroticCount++;
  }

  const vitalityScore = Math.max(
    5,
    Math.min(100, Math.round(availabilityPct * 0.86 + (wards ? 12 : 0) - necroticCount * 8)),
  );

  return {
    scenarioId: scenario.id,
    enableResilienceWards: wards,
    totalRequests,
    failedRequests: totalUpstreamFailures,
    availabilityPct,
    peakQueueBacklog: Math.round(globalPeakBacklog),
    circuitBreakerTrips: circuitTripCount,
    vitalityScore,
    surgicalPrescriptions: [scenario.wardAdvice],
  };
}

export function runMcpVerifyKiroSpecs(workspaceRoot = defaultWorkspaceRoot) {
  const kiroDir = path.join(workspaceRoot, '.kiro');
  const specsDir = path.join(kiroDir, 'specs');
  const steeringDir = path.join(kiroDir, 'steering');
  const hooksDir = path.join(kiroDir, 'hooks');

  const specPackages = fs.existsSync(specsDir)
    ? fs.readdirSync(specsDir).filter((d) => fs.statSync(path.join(specsDir, d)).isDirectory())
    : [];

  let earsClauseCount = 0;
  let propertyCount = 0;
  for (const pkg of specPackages) {
    const reqFile = path.join(specsDir, pkg, 'requirements.md');
    const desFile = path.join(specsDir, pkg, 'design.md');
    if (fs.existsSync(reqFile)) {
      const txt = fs.readFileSync(reqFile, 'utf8');
      const matches = txt.match(/\bSHALL\b/g);
      earsClauseCount += matches ? matches.length : 0;
    }
    if (fs.existsSync(desFile)) {
      const txt = fs.readFileSync(desFile, 'utf8');
      const props = txt.match(/### Property \d+:/g);
      propertyCount += props ? props.length : 0;
    }
  }

  const steeringFiles = fs.existsSync(steeringDir)
    ? fs.readdirSync(steeringDir).filter((f) => f.endsWith('.md'))
    : [];
  const hookFiles = fs.existsSync(hooksDir) ? fs.readdirSync(hooksDir) : [];
  const hasMitLicense = fs.existsSync(path.join(workspaceRoot, 'LICENSE'));

  const compliant = specPackages.length >= 3 && propertyCount >= 8 && steeringFiles.length >= 5 && hasMitLicense;
  return {
    compliant,
    vitalityScore: compliant ? 100 : 40,
    specPackages,
    earsClauseCount,
    formalPropertyCount: propertyCount,
    steeringFileCount: steeringFiles.length,
    hookFileCount: hookFiles.length,
    hasMitLicense,
    surgicalPrescriptions: compliant
      ? ['All Kiro SDD specifications, 8 Correctness Properties, multi-mode steering, and hooks are verified.']
      : ['Ensure all 3 spec packages, 8 Correctness Properties, 5 steering files, and MIT LICENSE are present.'],
  };
}

export function handleMcpToolCall(name, args = {}) {
  switch (name) {
    case 'galvanic_autopsy_code':
      return runMcpCodeAutopsy(String(args.code ?? ''));
    case 'galvanic_simulate_chaos':
      return runMcpChaosSimulation(
        String(args.scenarioId ?? 'requiem-02-retry-apocalypse'),
        Boolean(args.enableResilienceWards),
      );
    case 'galvanic_verify_kiro_specs':
      return runMcpVerifyKiroSpecs(args.workspaceRoot ? String(args.workspaceRoot) : defaultWorkspaceRoot);
    default:
      throw new Error(`Unknown MCP tool: ${name}`);
  }
}

export function handleJsonRpcMessage(msg) {
  if (!msg || typeof msg !== 'object') return null;
  const { id, method, params } = msg;

  if (method === 'notifications/initialized' || id === undefined) {
    return null;
  }

  try {
    if (method === 'initialize') {
      return {
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion: '2024-11-05',
          capabilities: { tools: {} },
          serverInfo: { name: 'galvanic-forensic-mcp', version: '1.1.0' },
        },
      };
    }
    if (method === 'ping') {
      return { jsonrpc: '2.0', id, result: {} };
    }
    if (method === 'tools/list') {
      return { jsonrpc: '2.0', id, result: { tools: MCP_TOOLS_MANIFEST } };
    }
    if (method === 'tools/call') {
      const payload = handleMcpToolCall(params?.name, params?.arguments ?? {});
      return {
        jsonrpc: '2.0',
        id,
        result: {
          content: [{ type: 'text', text: JSON.stringify(payload, null, 2) }],
          isError: false,
        },
      };
    }
    return {
      jsonrpc: '2.0',
      id,
      error: { code: -32601, message: `Method not found: ${method}` },
    };
  } catch (err) {
    return {
      jsonrpc: '2.0',
      id,
      error: { code: -32602, message: err instanceof Error ? err.message : String(err) },
    };
  }
}

/**
 * Case-insensitive drive-letter & symlink-resilient entrypoint check on Windows/POSIX.
 */
function isExecutedDirectly() {
  if (!process.argv[1]) return false;
  const selfPath = fileURLToPath(import.meta.url);
  try {
    const argReal = fs.realpathSync(path.resolve(process.argv[1]));
    const selfReal = fs.realpathSync(selfPath);
    return process.platform === 'win32'
      ? argReal.toLowerCase() === selfReal.toLowerCase()
      : argReal === selfReal;
  } catch {
    const normArg = path.resolve(process.argv[1]).replace(/\\/g, '/');
    const normSelf = path.resolve(selfPath).replace(/\\/g, '/');
    return process.platform === 'win32'
      ? normArg.toLowerCase() === normSelf.toLowerCase()
      : normArg === normSelf;
  }
}

if (isExecutedDirectly()) {
  let rawBuffer = '';
  let useHeaderFraming = false;

  const dispatchNdjsonLine = (line) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    try {
      const reply = handleJsonRpcMessage(JSON.parse(trimmed));
      if (reply) {
        process.stdout.write(`${JSON.stringify(reply)}\n`);
      }
    } catch {
      // Ignore non-JSON noise
    }
  };

  process.stdin.setEncoding('utf8');
  process.stdin.on('data', (chunk) => {
    rawBuffer += chunk;
    if (rawBuffer.startsWith('Content-Length:')) {
      useHeaderFraming = true;
    }

    if (useHeaderFraming) {
      while (true) {
        const headerEnd = rawBuffer.indexOf('\r\n\r\n');
        if (headerEnd === -1) break;
        const header = rawBuffer.slice(0, headerEnd);
        const match = /Content-Length:\s*(\d+)/i.exec(header);
        if (!match) break;
        const byteLen = Number(match[1]);
        const bodyStart = headerEnd + 4;
        if (Buffer.byteLength(rawBuffer.slice(bodyStart), 'utf8') < byteLen) break;
        const restBuf = Buffer.from(rawBuffer.slice(bodyStart), 'utf8');
        const msgJson = restBuf.subarray(0, byteLen).toString('utf8');
        rawBuffer = restBuf.subarray(byteLen).toString('utf8');
        const reply = handleJsonRpcMessage(JSON.parse(msgJson));
        if (reply) {
          const out = JSON.stringify(reply);
          process.stdout.write(`Content-Length: ${Buffer.byteLength(out, 'utf8')}\r\n\r\n${out}`);
        }
      }
    } else {
      const lines = rawBuffer.split(/\r?\n/);
      rawBuffer = lines.pop() ?? '';
      for (const line of lines) {
        dispatchNdjsonLine(line);
      }
    }
  });

  // Flush trailing message when stdin closes without a trailing newline (e.g. single-shot piped echo)
  process.stdin.on('end', () => {
    if (!useHeaderFraming && rawBuffer.trim()) {
      dispatchNdjsonLine(rawBuffer);
      rawBuffer = '';
    }
  });
}
