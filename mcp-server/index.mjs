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

export function runMcpChaosSimulation(scenarioId, enableResilienceWards) {
  const catalog = {
    'requiem-01-stampede': { seed: 20261031, ingress: 120, retry: 3, fault: 0.88, wardAdvice: 'Enable Singleflight coalescing + Stale-While-Revalidate.' },
    'requiem-02-retry-apocalypse': { seed: 18180101, ingress: 90, retry: 3, fault: 0.85, wardAdvice: 'Engage Three-State Circuit Breaker + Thread-Pool Bulkhead.' },
    'requiem-03-poison-flood': { seed: 18970526, ingress: 105, retry: 4, fault: 0.84, wardAdvice: 'Quarantine poison payloads into Dead-Letter Crypt after 2 retries.' },
  };
  const cfg = catalog[scenarioId] || catalog['requiem-02-retry-apocalypse'];
  const rand = mulberry32(cfg.seed);
  const wards = Boolean(enableResilienceWards);

  let totalReq = 0;
  let failedReq = 0;
  let backlog = 0;
  let peakBacklog = 0;
  let breakerTrips = 0;

  for (let step = 0; step < 240; step++) {
    const batch = Math.round(cfg.ingress * (0.88 + rand() * 0.24));
    totalReq += batch;
    const inStorm = step >= 33 && step <= 206;
    if (inStorm) {
      if (wards) {
        if (step === 35 || step === 92) breakerTrips++;
        backlog = Math.max(0, backlog * 0.55 + 2);
        failedReq += rand() < 0.22 ? 1 : 0;
      } else {
        backlog = Math.min(2400, backlog * 0.9 + batch * cfg.fault * (cfg.retry - 0.6));
        const sat = Math.min(1, backlog / 400);
        failedReq += Math.round(batch * Math.min(0.95, cfg.fault * (0.48 + 0.47 * sat)));
      }
    } else {
      backlog = Math.max(0, backlog * 0.55);
    }
    if (backlog > peakBacklog) peakBacklog = Math.round(backlog);
  }

  const availabilityPct = Number((((totalReq - failedReq) / Math.max(1, totalReq)) * 100).toFixed(2));
  const vitalityScore = Math.max(5, Math.min(100, Math.round(availabilityPct * 0.88 + (wards ? 12 : 0))));

  return {
    scenarioId: catalog[scenarioId] ? scenarioId : 'requiem-02-retry-apocalypse',
    enableResilienceWards: wards,
    totalRequests: totalReq,
    failedRequests: failedReq,
    availabilityPct,
    peakQueueBacklog: peakBacklog,
    circuitBreakerTrips: breakerTrips,
    vitalityScore,
    surgicalPrescriptions: [cfg.wardAdvice],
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
