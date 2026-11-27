import * as acorn from 'acorn';
import * as walk from 'acorn-walk';
import { transform as sucraseTransform } from 'sucrase';
import type {
  DiagnosticFinding,
  OrganNode,
  SynapseEdge,
  SyntaxPathologyReport,
  TissueHealthClass,
} from '../../chimera-core/types';

export interface StaticAutopsyResult {
  readonly ok: boolean;
  readonly jsCode: string;
  readonly ast: acorn.Program | null;
  readonly nodes: OrganNode[];
  readonly edges: SynapseEdge[];
  readonly findings: DiagnosticFinding[];
  readonly deadCodeLines: number[];
  readonly lineComplexityMap: Record<number, number>;
  readonly maxCyclomatic: number;
  readonly necroticNodeCount: number;
  readonly primaryEntryFunctionName?: string;
  readonly primaryEntryParamCount?: number;
  readonly syntaxError?: SyntaxPathologyReport;
}

interface AnyAstNode extends acorn.Node {
  type: string;
  id?: { name: string } | null;
  key?: { name?: string; value?: string };
  params?: AnyAstNode[];
  body?: AnyAstNode | AnyAstNode[];
  consequent?: AnyAstNode | AnyAstNode[];
  alternate?: AnyAstNode | null;
  test?: AnyAstNode | null;
  operator?: string;
  callee?: AnyAstNode;
  declarations?: AnyAstNode[];
  init?: AnyAstNode | null;
  declaration?: AnyAstNode | null;
  loc?: {
    start: { line: number; column: number };
    end: { line: number; column: number };
  };
}

const UNCONDITIONAL_TERMINATORS = new Set([
  'ReturnStatement',
  'ThrowStatement',
  'BreakStatement',
  'ContinueStatement',
]);

export function stripTypeScriptSafe(source: string): { code: string; syntaxError?: SyntaxPathologyReport } {
  try {
    const result = sucraseTransform(source, {
      transforms: ['typescript'],
      disableESTransforms: true,
    });
    return { code: result.code };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Syntax pathology detected during TypeScript erasure';
    const locMatch = /\((\d+):(\d+)\)/.exec(msg);
    return {
      code: source,
      syntaxError: {
        message: msg.replace(/\s*\(\d+:\d+\)\s*$/, ''),
        line: locMatch ? Math.max(1, Number(locMatch[1])) : 1,
        column: locMatch ? Math.max(0, Number(locMatch[2])) : 0,
      },
    };
  }
}

function classifyComplexityHealth(cyclomatic: number, maxNesting: number): TissueHealthClass {
  if (cyclomatic >= 10 || maxNesting >= 4) return 'necrotic';
  if (cyclomatic >= 5 || maxNesting >= 3) return 'strained';
  return 'vital';
}

function computeFunctionMetrics(fnNode: AnyAstNode): {
  cyclomatic: number;
  maxLoopDepth: number;
  maxControlDepth: number;
  calls: string[];
  hotLoopLine?: number;
} {
  let cyclomatic = 1;
  let maxLoopDepth = 0;
  let maxControlDepth = 0;
  let hotLoopLine: number | undefined;
  const calls: string[] = [];

  function traverse(node: AnyAstNode | null | undefined, controlDepth: number, loopDepth: number): void {
    if (!node || typeof node !== 'object') return;
    if (
      node !== fnNode &&
      (node.type === 'FunctionDeclaration' ||
        node.type === 'FunctionExpression' ||
        node.type === 'ArrowFunctionExpression')
    ) {
      return;
    }

    let nextControl = controlDepth;
    let nextLoop = loopDepth;

    switch (node.type) {
      case 'IfStatement':
      case 'ConditionalExpression':
      case 'CatchClause':
        cyclomatic++;
        nextControl++;
        break;
      case 'SwitchCase':
        if (node.test !== null && node.test !== undefined) {
          cyclomatic++;
          nextControl++;
        }
        break;
      case 'ForStatement':
      case 'ForInStatement':
      case 'ForOfStatement':
      case 'WhileStatement':
      case 'DoWhileStatement':
        cyclomatic++;
        nextControl++;
        nextLoop++;
        if (nextLoop >= 2 && hotLoopLine === undefined) {
          hotLoopLine = node.loc?.start.line;
        }
        break;
      case 'LogicalExpression':
        if (node.operator === '&&' || node.operator === '||' || node.operator === '??') {
          cyclomatic++;
        }
        break;
      case 'CallExpression':
        if (node.callee?.type === 'Identifier' && (node.callee as unknown as { name: string }).name) {
          calls.push((node.callee as unknown as { name: string }).name);
        } else if (
          node.callee?.type === 'MemberExpression' &&
          (node.callee as unknown as { property?: { type?: string; name?: string } }).property?.type === 'Identifier'
        ) {
          const propName = (node.callee as unknown as { property: { name: string } }).property.name;
          if (propName) calls.push(propName);
        }
        break;
      default:
        break;
    }

    if (nextControl > maxControlDepth) maxControlDepth = nextControl;
    if (nextLoop > maxLoopDepth) maxLoopDepth = nextLoop;

    for (const key of Object.keys(node)) {
      if (key === 'loc' || key === 'start' || key === 'end' || key === 'type') continue;
      const val = (node as unknown as Record<string, unknown>)[key];
      if (Array.isArray(val)) {
        for (const item of val) {
          if (item && typeof item === 'object' && 'type' in (item as object)) {
            traverse(item as AnyAstNode, nextControl, nextLoop);
          }
        }
      } else if (val && typeof val === 'object' && 'type' in (val as object)) {
        traverse(val as AnyAstNode, nextControl, nextLoop);
      }
    }
  }

  traverse(fnNode, 0, 0);
  return { cyclomatic, maxLoopDepth, maxControlDepth, calls, hotLoopLine };
}

function initialCircularPosition(index: number, total: number, radius = 0.44): { x: number; y: number } {
  if (total <= 1) return { x: 0, y: 0 };
  const angle = (index / total) * Math.PI * 2 - Math.PI / 2;
  return {
    x: Number((Math.cos(angle) * radius).toFixed(4)),
    y: Number((Math.sin(angle) * radius).toFixed(4)),
  };
}

export function analyzeSourceStatic(rawSource: string): StaticAutopsyResult {
  const trimmed = rawSource.trim();
  if (!trimmed) {
    return {
      ok: true,
      jsCode: '',
      ast: null,
      nodes: [
        {
          id: 'fn_empty_chamber',
          label: 'dormant_chamber',
          kind: 'entrypoint',
          complexityScore: 4,
          cyclomaticRaw: 1,
          healthClass: 'vital',
          sourceLineStart: 1,
          sourceLineEnd: 1,
          x: 0,
          y: 0,
          vx: 0,
          vy: 0,
          pulseEnergy: 0.15,
        },
      ],
      edges: [],
      findings: [
        {
          id: 'finding-empty',
          severity: 'info',
          title: 'Dormant Specimen Chamber',
          locationLabel: 'Line 1',
          sourceLine: 1,
          explanation: 'No executable statements are currently loaded on the dissecting slab.',
          surgicalPrescription: 'Select one of the 4 curated amber specimens or paste custom JS/TS code.',
        },
      ],
      deadCodeLines: [],
      lineComplexityMap: {},
      maxCyclomatic: 1,
      necroticNodeCount: 0,
    };
  }

  const stripped = stripTypeScriptSafe(rawSource);
  let ast: acorn.Program;
  try {
    ast = acorn.parse(stripped.code, {
      ecmaVersion: 'latest',
      sourceType: 'module',
      locations: true,
    });
  } catch (err: unknown) {
    const acornErr = err as { message?: string; loc?: { line: number; column: number } };
    const report: SyntaxPathologyReport = stripped.syntaxError ?? {
      message: (acornErr.message ?? 'Unable to parse ECMAScript syntax').replace(/\s*\(\d+:\d+\)\s*$/, ''),
      line: acornErr.loc?.line ?? 1,
      column: acornErr.loc?.column ?? 0,
    };
    return {
      ok: false,
      jsCode: stripped.code,
      ast: null,
      nodes: [],
      edges: [],
      findings: [
        {
          id: 'syntax-rupture',
          severity: 'critical',
          title: 'Syntax Rupture on Dissecting Slab',
          locationLabel: `Line ${report.line}, Col ${report.column}`,
          sourceLine: report.line,
          explanation: report.message,
          surgicalPrescription: `Repair syntax token near line ${report.line} to restore bio-electric instrumentation.`,
        },
      ],
      deadCodeLines: [],
      lineComplexityMap: {},
      maxCyclomatic: 0,
      necroticNodeCount: 0,
      syntaxError: report,
    };
  }

  interface DiscoveredFn {
    id: string;
    name: string;
    lineStart: number;
    lineEnd: number;
    paramCount: number;
    cyclomatic: number;
    maxLoopDepth: number;
    maxControlDepth: number;
    calls: string[];
    hotLoopLine?: number;
  }

  const discoveredFns: DiscoveredFn[] = [];
  const fnByName = new Map<string, DiscoveredFn>();
  const lineComplexityMap: Record<number, number> = {};
  const deadCodeSet = new Set<number>();
  const deadRanges: Array<{ startLine: number; endLine: number; ownerFnId?: string }> = [];

  function registerFunction(fnNode: AnyAstNode, explicitName?: string): void {
    const lineStart = fnNode.loc?.start.line ?? 1;
    const lineEnd = fnNode.loc?.end.line ?? lineStart;
    const rawName = explicitName || fnNode.id?.name || `anon_L${lineStart}`;
    const id = `fn_${rawName.replace(/[^a-zA-Z0-9_]/g, '_')}_L${lineStart}`;
    if (discoveredFns.some((f) => f.id === id)) return;

    const metrics = computeFunctionMetrics(fnNode);
    const entry: DiscoveredFn = {
      id,
      name: rawName,
      lineStart,
      lineEnd,
      paramCount: fnNode.params?.length ?? 0,
      cyclomatic: metrics.cyclomatic,
      maxLoopDepth: metrics.maxLoopDepth,
      maxControlDepth: metrics.maxControlDepth,
      calls: metrics.calls,
      hotLoopLine: metrics.hotLoopLine,
    };
    discoveredFns.push(entry);
    fnByName.set(rawName, entry);
    lineComplexityMap[lineStart] = metrics.cyclomatic;
  }

  walk.ancestor(ast, {
    FunctionDeclaration(node) {
      registerFunction(node as AnyAstNode);
    },
    VariableDeclarator(node) {
      const n = node as AnyAstNode;
      if (
        n.init &&
        (n.init.type === 'ArrowFunctionExpression' || n.init.type === 'FunctionExpression') &&
        n.id?.name
      ) {
        registerFunction(n.init, n.id.name);
      }
    },
    MethodDefinition(node) {
      const n = node as AnyAstNode;
      const val = (n as unknown as { value?: AnyAstNode }).value;
      if (val) {
        const mName =
          n.key?.name || (n.key?.value !== undefined ? String(n.key.value) : 'method');
        registerFunction(val, mName);
      }
    },
    Property(node) {
      const n = node as AnyAstNode;
      const val = (n as unknown as { value?: AnyAstNode }).value;
      if (val && (val.type === 'FunctionExpression' || val.type === 'ArrowFunctionExpression')) {
        const pName =
          n.key?.name || (n.key?.value !== undefined ? String(n.key.value) : 'prop_fn');
        registerFunction(val, pName);
      }
    },
    BlockStatement(node, ancestors) {
      const block = node as AnyAstNode;
      const stmts = Array.isArray(block.body) ? block.body : [];
      scanDeadStatements(stmts, ancestors as AnyAstNode[]);
    },
    SwitchCase(node, ancestors) {
      const sc = node as AnyAstNode;
      const stmts = Array.isArray(sc.consequent) ? sc.consequent : [];
      scanDeadStatements(stmts, ancestors as AnyAstNode[]);
    },
  });

  function findEnclosingFnId(ancestors: AnyAstNode[]): string | undefined {
    for (let i = ancestors.length - 1; i >= 0; i--) {
      const anc = ancestors[i];
      if (
        anc.type === 'FunctionDeclaration' ||
        anc.type === 'FunctionExpression' ||
        anc.type === 'ArrowFunctionExpression'
      ) {
        const line = anc.loc?.start.line ?? 1;
        const match = discoveredFns.find((f) => f.lineStart === line);
        if (match) return match.id;
      }
    }
    return undefined;
  }

  function scanDeadStatements(stmts: AnyAstNode[], ancestors: AnyAstNode[]): void {
    let terminated = false;
    let rangeStart: number | null = null;
    let rangeEnd: number | null = null;

    for (const stmt of stmts) {
      if (!terminated) {
        if (UNCONDITIONAL_TERMINATORS.has(stmt.type)) {
          terminated = true;
        }
      } else if (stmt.type !== 'FunctionDeclaration' && stmt.type !== 'EmptyStatement') {
        const sLine = stmt.loc?.start.line ?? 1;
        const eLine = stmt.loc?.end.line ?? sLine;
        if (rangeStart === null) rangeStart = sLine;
        rangeEnd = eLine;
        for (let ln = sLine; ln <= eLine; ln++) {
          deadCodeSet.add(ln);
        }
      }
    }

    if (rangeStart !== null && rangeEnd !== null) {
      deadRanges.push({
        startLine: rangeStart,
        endLine: rangeEnd,
        ownerFnId: findEnclosingFnId(ancestors),
      });
    }
  }

  // Fallback root organ if code has top-level statements without named functions
  if (discoveredFns.length === 0) {
    const rootMetrics = computeFunctionMetrics(ast as unknown as AnyAstNode);
    discoveredFns.push({
      id: 'fn_module_script_L1',
      name: 'module_entry',
      lineStart: 1,
      lineEnd: ast.loc?.end.line ?? 1,
      paramCount: 0,
      cyclomatic: rootMetrics.cyclomatic,
      maxLoopDepth: rootMetrics.maxLoopDepth,
      maxControlDepth: rootMetrics.maxControlDepth,
      calls: rootMetrics.calls,
      hotLoopLine: rootMetrics.hotLoopLine,
    });
    lineComplexityMap[1] = rootMetrics.cyclomatic;
  }

  const nodes: OrganNode[] = [];
  const edges: SynapseEdge[] = [];
  const findings: DiagnosticFinding[] = [];

  const totalEstimated = discoveredFns.length + deadRanges.length;
  let maxCyclomatic = 1;

  discoveredFns.forEach((fn, idx) => {
    if (fn.cyclomatic > maxCyclomatic) maxCyclomatic = fn.cyclomatic;
    const pos = initialCircularPosition(idx, totalEstimated, totalEstimated > 2 ? 0.52 : 0.38);
    const health = classifyComplexityHealth(fn.cyclomatic, fn.maxControlDepth);
    const complexityScore = Math.min(
      100,
      Math.round((fn.cyclomatic - 1) * 7.5 + fn.maxControlDepth * 8 + fn.maxLoopDepth * 14),
    );

    nodes.push({
      id: fn.id,
      label: `${fn.name}()`,
      kind: idx === 0 ? 'entrypoint' : 'function',
      complexityScore,
      cyclomaticRaw: fn.cyclomatic,
      healthClass: health,
      sourceLineStart: fn.lineStart,
      sourceLineEnd: fn.lineEnd,
      x: pos.x,
      y: pos.y,
      vx: 0,
      vy: 0,
      pulseEnergy: 0.3,
    });

    if (fn.cyclomatic >= 10 || fn.maxControlDepth >= 4) {
      findings.push({
        id: `finding-cyc-${fn.id}`,
        severity: 'critical',
        title: `Cyclomatic Tumor in ${fn.name}() (McCabe = ${fn.cyclomatic})`,
        locationLabel: `Lines ${fn.lineStart}–${fn.lineEnd}`,
        sourceLine: fn.lineStart,
        explanation: `Deeply nested conditional branching (depth ${fn.maxControlDepth}, cyclomatic ${fn.cyclomatic}) inflates state space and impedes branch testability.`,
        surgicalPrescription:
          'Flatten nested conditionals into early-return guard clauses and extract pure policy helpers.',
      });
    } else if (fn.cyclomatic >= 5) {
      findings.push({
        id: `finding-strain-${fn.id}`,
        severity: 'warning',
        title: `Elevated Branch Tension in ${fn.name}() (McCabe = ${fn.cyclomatic})`,
        locationLabel: `Lines ${fn.lineStart}–${fn.lineEnd}`,
        sourceLine: fn.lineStart,
        explanation: `Moderate decision fan-out (${fn.cyclomatic} linearly independent paths) detected inside function body.`,
        surgicalPrescription: 'Consider decomposing compound boolean branches into named predicate functions.',
      });
    }

    if (fn.maxLoopDepth >= 2) {
      const loopId = `loop_${fn.id}`;
      const loopPos = initialCircularPosition(idx + 0.5, totalEstimated, 0.56);
      nodes.push({
        id: loopId,
        label: `O(n^${fn.maxLoopDepth})_HotLoop`,
        kind: 'loop',
        complexityScore: Math.min(100, fn.maxLoopDepth * 38),
        cyclomaticRaw: fn.maxLoopDepth,
        healthClass: 'necrotic',
        sourceLineStart: fn.hotLoopLine ?? fn.lineStart,
        sourceLineEnd: fn.lineEnd,
        x: loopPos.x,
        y: loopPos.y,
        vx: 0,
        vy: 0,
        pulseEnergy: 0.5,
      });
      edges.push({
        id: `edge_${fn.id}_to_${loopId}`,
        sourceId: fn.id,
        targetId: loopId,
        weight: fn.maxLoopDepth * 3,
        isPathological: true,
        arcIntensity: 0.85,
      });
      findings.push({
        id: `finding-loop-${fn.id}`,
        severity: 'critical',
        title: `Polynomial Loop Thrombosis (Depth ${fn.maxLoopDepth})`,
        locationLabel: `Line ${fn.hotLoopLine ?? fn.lineStart}`,
        sourceLine: fn.hotLoopLine ?? fn.lineStart,
        explanation: `Nested iteration depth ${fn.maxLoopDepth} triggers quadratic/cubic comparison spikes and high acoustic loop heat.`,
        surgicalPrescription:
          'Index inner lookup collections into a constant-time Map or Set prior to the primary pass.',
      });
    }
  });

  // Build call graph edges
  const seenEdges = new Set<string>();
  for (const fn of discoveredFns) {
    const callFreq = new Map<string, number>();
    for (const calleeName of fn.calls) {
      callFreq.set(calleeName, (callFreq.get(calleeName) ?? 0) + 1);
    }
    for (const [calleeName, count] of callFreq.entries()) {
      const target = fnByName.get(calleeName);
      if (!target) continue;
      const isSelfRecursion = target.id === fn.id;
      const isMutualCycle = target.calls.includes(fn.name);
      if (isSelfRecursion) {
        const recNodeId = `rec_${fn.id}`;
        nodes.push({
          id: recNodeId,
          label: `↻ ${fn.name}_frame`,
          kind: 'branch',
          complexityScore: count >= 2 ? 84 : 42,
          cyclomaticRaw: count,
          healthClass: count >= 2 ? 'necrotic' : 'strained',
          sourceLineStart: fn.lineStart,
          sourceLineEnd: fn.lineEnd,
          x: clampInit(nodes[0].x + 0.34),
          y: clampInit(nodes[0].y - 0.28),
          vx: 0,
          vy: 0,
          pulseEnergy: 0.6,
        });
        edges.push({
          id: `edge_${fn.id}_self_${recNodeId}`,
          sourceId: fn.id,
          targetId: recNodeId,
          weight: count * 2,
          isPathological: count >= 2,
          arcIntensity: count >= 2 ? 0.9 : 0.45,
        });
        if (count >= 2) {
          findings.push({
            id: `finding-exp-rec-${fn.id}`,
            severity: 'critical',
            title: `Exponential Multi-Branch Recursion in ${fn.name}()`,
            locationLabel: `Line ${fn.lineStart}`,
            sourceLine: fn.lineStart,
            explanation: `${fn.name}() invokes itself ${count} times per frame without memoization, causing O(2^n) call-stack amplification.`,
            surgicalPrescription:
              'Convert branching recursion into O(n) iterative state progression or memoize intermediate subproblems.',
          });
        }
      } else {
        const edgeKey = `${fn.id}->${target.id}`;
        if (!seenEdges.has(edgeKey)) {
          seenEdges.add(edgeKey);
          edges.push({
            id: `edge_${fn.id}_${target.id}`,
            sourceId: fn.id,
            targetId: target.id,
            weight: count,
            isPathological: isMutualCycle,
            arcIntensity: isMutualCycle ? 0.88 : 0.35,
          });
        }
      }
    }
  }

  // Attach calcified dead-code nodes
  deadRanges.forEach((dr, idx) => {
    const deadId = `dead_L${dr.startLine}_${idx}`;
    const pos = initialCircularPosition(discoveredFns.length + idx, totalEstimated, 0.62);
    nodes.push({
      id: deadId,
      label: `Necrotic_L${dr.startLine}-${dr.endLine}`,
      kind: 'branch',
      complexityScore: 76,
      cyclomaticRaw: 0,
      healthClass: 'calcified',
      sourceLineStart: dr.startLine,
      sourceLineEnd: dr.endLine,
      x: pos.x,
      y: pos.y,
      vx: 0,
      vy: 0,
      pulseEnergy: 0,
    });
    const owner = dr.ownerFnId ?? nodes[0]?.id;
    if (owner) {
      edges.push({
        id: `edge_${owner}_${deadId}`,
        sourceId: owner,
        targetId: deadId,
        weight: 1,
        isPathological: true,
        arcIntensity: 0.12,
      });
    }
    findings.push({
      id: `finding-dead-${deadId}`,
      severity: 'critical',
      title: `Calcified Unreachable Tissue (Lines ${dr.startLine}–${dr.endLine})`,
      locationLabel: `Lines ${dr.startLine}–${dr.endLine}`,
      sourceLine: dr.startLine,
      explanation:
        'Statements placed after an unconditional return/throw/break transfer can never receive bio-electric execution flow.',
      surgicalPrescription: `Excise unreachable statements on lines ${dr.startLine}–${dr.endLine} via Surgical Defibrillation.`,
    });
  });

  if (findings.length === 0) {
    findings.push({
      id: 'finding-vital-clean',
      severity: 'info',
      title: 'Homeostatic Code Tissue Verified',
      locationLabel: `${discoveredFns.length} Organ Node(s)`,
      sourceLine: discoveredFns[0]?.lineStart ?? 1,
      explanation:
        'Low cyclomatic branching, zero unreachable dead tissue, and clean linear control flow confirmed.',
      surgicalPrescription: 'Maintain current modular guard-clause discipline.',
    });
  }

  const primaryFn = discoveredFns[0];
  return {
    ok: true,
    jsCode: stripped.code,
    ast,
    nodes,
    edges,
    findings,
    deadCodeLines: Array.from(deadCodeSet).sort((a, b) => a - b),
    lineComplexityMap,
    maxCyclomatic,
    necroticNodeCount: deadRanges.length,
    primaryEntryFunctionName: primaryFn?.name !== 'module_entry' ? primaryFn?.name : undefined,
    primaryEntryParamCount: primaryFn?.paramCount ?? 0,
  };
}

function clampInit(v: number): number {
  return Math.max(-0.82, Math.min(0.82, Number(v.toFixed(4))));
}
