import type { TelemetryEventKind, TelemetryFrame } from '../../chimera-core/types';

export interface WorkerRunRequest {
  readonly runId: number;
  readonly runnableScript: string;
  readonly maxSteps: number;
}

export interface WorkerRunResponse {
  readonly runId: number;
  readonly rawReturnValue?: unknown;
  readonly formattedOutput: string;
  readonly logs: string[];
  readonly frames: TelemetryFrame[];
  readonly totalSteps: number;
  readonly peakStackDepth: number;
  readonly haltedByWatchdog: boolean;
  readonly fatalError?: string;
}

class GalvanicWatchdogHaltedError extends Error {
  readonly line: number;
  readonly nodeId: string;
  constructor(nodeId: string, line: number, maxSteps: number) {
    super(`Execution budget exceeded (${maxSteps} steps) near line ${line}`);
    this.name = 'GalvanicWatchdogHaltedError';
    this.nodeId = nodeId;
    this.line = line;
  }
}

export function isThenable(val: unknown): val is PromiseLike<unknown> {
  return (
    val !== null &&
    (typeof val === 'object' || typeof val === 'function') &&
    typeof (val as { then?: unknown }).then === 'function'
  );
}

const MAX_OUTPUT_CHARS = 600;

function truncateOutputString(str: string): string {
  if (str.length <= MAX_OUTPUT_CHARS) return str;
  return `${str.slice(0, MAX_OUTPUT_CHARS)}… [truncated, total ${str.length} chars]`;
}

export function safeFormatValue(val: unknown): string {
  if (val === undefined) return 'undefined';
  if (typeof val === 'number' && Object.is(val, -0)) return '-0';
  if (typeof val === 'number' || typeof val === 'boolean' || val === null) return String(val);
  if (typeof val === 'string') {
    if (val.length > MAX_OUTPUT_CHARS) {
      const headJson = JSON.stringify(val.slice(0, MAX_OUTPUT_CHARS));
      return `${headJson.slice(0, -1)}"… [truncated, total ${val.length} chars]`;
    }
    return JSON.stringify(val);
  }
  if (isThenable(val)) return '[Async Promise — awaiting resolution]';
  if (val instanceof Map) {
    return truncateOutputString(`Map(${val.size}) ${JSON.stringify(Array.from(val.entries()))}`);
  }
  if (val instanceof Set) {
    return truncateOutputString(`Set(${val.size}) ${JSON.stringify(Array.from(val.values()))}`);
  }
  try {
    const serialized = JSON.stringify(val);
    if (serialized === undefined) return String(val);
    return truncateOutputString(serialized);
  } catch {
    return truncateOutputString(String(val));
  }
}

function createHermeticHarness(maxSteps: number) {
  const frames: TelemetryFrame[] = [];
  const logs: string[] = [];
  const callStack: string[] = [];
  let lastActiveNodeId = 'fn_module_script_L1';
  let stepCounter = 0;
  let peakStackDepth = 0;
  let rollingLoopHeat = 0;

  const startClock = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const nowMs = () =>
    Number(((typeof performance !== 'undefined' ? performance.now() : Date.now()) - startClock).toFixed(3));

  const __g_probe = (nodeId: string, eventKind: TelemetryEventKind, line: number): void => {
    stepCounter++;
    lastActiveNodeId = nodeId;
    if (eventKind === 'ENTER_NODE') {
      callStack.push(nodeId);
      if (callStack.length > peakStackDepth) {
        peakStackDepth = callStack.length;
      }
      rollingLoopHeat = Math.max(0, rollingLoopHeat * 0.85);
    } else if (eventKind === 'EXIT_NODE') {
      if (callStack.length > 0) callStack.pop();
      rollingLoopHeat = Math.max(0, rollingLoopHeat * 0.88);
    }

    const activeEdgeId =
      callStack.length >= 2
        ? `edge_${callStack[callStack.length - 2]}_${callStack[callStack.length - 1]}`
        : undefined;

    const stackRatio = Math.min(1, callStack.length / 18);
    const instability = Math.min(1, stackRatio * 0.65 + rollingLoopHeat * 0.35);

    if (stepCounter > maxSteps || callStack.length > 180) {
      throw new GalvanicWatchdogHaltedError(nodeId, line, maxSteps);
    }

    frames.push({
      stepIndex: stepCounter - 1,
      timestampMs: nowMs(),
      activeNodeId: nodeId,
      activeEdgeId,
      eventKind,
      stackDepth: callStack.length,
      loopHeat: Number(rollingLoopHeat.toFixed(3)),
      instabilityIndex: Number(instability.toFixed(3)),
      sourceLine: line,
    });
  };

  const __g_loop = (nodeId: string, line: number): void => {
    stepCounter++;
    lastActiveNodeId = nodeId;
    rollingLoopHeat = Math.min(1, rollingLoopHeat * 0.92 + 0.16);
    if (stepCounter > maxSteps) {
      throw new GalvanicWatchdogHaltedError(nodeId, line, maxSteps);
    }
    const stackRatio = Math.min(1, Math.max(1, callStack.length) / 18);
    const instability = Math.min(1, stackRatio * 0.4 + rollingLoopHeat * 0.6);
    frames.push({
      stepIndex: stepCounter - 1,
      timestampMs: nowMs(),
      activeNodeId: nodeId,
      eventKind: 'LOOP_ITERATION',
      stackDepth: Math.max(1, callStack.length),
      loopHeat: Number(rollingLoopHeat.toFixed(3)),
      instabilityIndex: Number(instability.toFixed(3)),
      sourceLine: line,
    });
  };

  const sandboxConsole = {
    log: (...args: unknown[]) => {
      if (logs.length < 32) logs.push(args.map(safeFormatValue).join(' '));
    },
    warn: (...args: unknown[]) => {
      if (logs.length < 32) logs.push(`[warn] ${args.map(safeFormatValue).join(' ')}`);
    },
    error: (...args: unknown[]) => {
      if (logs.length < 32) logs.push(`[err] ${args.map(safeFormatValue).join(' ')}`);
    },
  };

  const recordCaughtError = (err: unknown): { haltedByWatchdog: boolean; fatalError: string } => {
    if (err instanceof GalvanicWatchdogHaltedError) {
      frames.push({
        stepIndex: stepCounter,
        timestampMs: nowMs(),
        activeNodeId: err.nodeId,
        eventKind: 'FATAL_SEIZURE',
        stackDepth: Math.max(1, callStack.length),
        loopHeat: 1,
        instabilityIndex: 1,
        sourceLine: err.line,
        note: err.message,
      });
      return { haltedByWatchdog: true, fatalError: err.message };
    }
    if (err instanceof RangeError || (err instanceof Error && /call stack/i.test(err.message))) {
      const msg = `Call-stack seizure halted: ${err.message}`;
      frames.push({
        stepIndex: stepCounter,
        timestampMs: nowMs(),
        activeNodeId: callStack[callStack.length - 1] ?? lastActiveNodeId,
        eventKind: 'FATAL_SEIZURE',
        stackDepth: Math.max(peakStackDepth, 64),
        loopHeat: 1,
        instabilityIndex: 1,
        note: msg,
      });
      return { haltedByWatchdog: true, fatalError: msg };
    }
    const msg = err instanceof Error ? `${err.name}: ${err.message}` : String(err);
    frames.push({
      stepIndex: stepCounter,
      timestampMs: nowMs(),
      activeNodeId: callStack[callStack.length - 1] ?? lastActiveNodeId,
      eventKind: 'FATAL_SEIZURE',
      stackDepth: Math.max(1, callStack.length),
      loopHeat: Number(rollingLoopHeat.toFixed(3)),
      instabilityIndex: 0.95,
      note: msg,
    });
    return { haltedByWatchdog: false, fatalError: msg };
  };

  return {
    frames,
    logs,
    __g_probe,
    __g_loop,
    sandboxConsole,
    recordCaughtError,
    getStats: () => ({ stepCounter, peakStackDepth }),
  };
}

export function executeInstrumentedInHermeticScope(
  runId: number,
  runnableScript: string,
  maxSteps: number,
): WorkerRunResponse {
  const h = createHermeticHarness(maxSteps);
  let haltedByWatchdog = false;
  let fatalError: string | undefined;
  let rawReturnValue: unknown = undefined;

  try {
    const fn = new Function(
      '__g_probe',
      '__g_loop',
      'console',
      'fetch',
      'XMLHttpRequest',
      'WebSocket',
      `"use strict";\n${runnableScript}`,
    );
    rawReturnValue = fn(h.__g_probe, h.__g_loop, h.sandboxConsole, undefined, undefined, undefined);
  } catch (err: unknown) {
    const rec = h.recordCaughtError(err);
    haltedByWatchdog = rec.haltedByWatchdog;
    fatalError = rec.fatalError;
  }

  const { stepCounter, peakStackDepth } = h.getStats();
  const formattedOutput = fatalError
    ? `⚠ ${fatalError}`
    : h.logs.length > 0 && rawReturnValue === undefined
      ? h.logs.join('\n')
      : safeFormatValue(rawReturnValue);

  return {
    runId,
    rawReturnValue,
    formattedOutput,
    logs: h.logs,
    frames: h.frames,
    totalSteps: stepCounter,
    peakStackDepth,
    haltedByWatchdog,
    fatalError,
  };
}

/**
 * Async-aware hermetic executor: resolves returned Promises/async functions cleanly
 * instead of serializing pending Promises as `{}`!
 */
export async function executeInstrumentedInHermeticScopeAsync(
  runId: number,
  runnableScript: string,
  maxSteps: number,
  asyncTimeoutMs = 1100,
): Promise<WorkerRunResponse> {
  const h = createHermeticHarness(maxSteps);
  let haltedByWatchdog = false;
  let fatalError: string | undefined;
  let rawReturnValue: unknown = undefined;

  try {
    const fn = new Function(
      '__g_probe',
      '__g_loop',
      'console',
      'fetch',
      'XMLHttpRequest',
      'WebSocket',
      `"use strict";\n${runnableScript}`,
    );
    const initial = fn(h.__g_probe, h.__g_loop, h.sandboxConsole, undefined, undefined, undefined);
    if (isThenable(initial)) {
      let timerId: ReturnType<typeof setTimeout> | undefined;
      try {
        rawReturnValue = await Promise.race([
          Promise.resolve(initial),
          new Promise((_, reject) => {
            timerId = setTimeout(
              () => reject(new GalvanicWatchdogHaltedError('async_promise', 1, maxSteps)),
              asyncTimeoutMs,
            );
          }),
        ]);
      } finally {
        if (timerId !== undefined) clearTimeout(timerId);
      }
    } else {
      rawReturnValue = initial;
    }
  } catch (err: unknown) {
    const rec = h.recordCaughtError(err);
    haltedByWatchdog = rec.haltedByWatchdog;
    fatalError = rec.fatalError;
  }

  const { stepCounter, peakStackDepth } = h.getStats();
  const formattedOutput = fatalError
    ? `⚠ ${fatalError}`
    : h.logs.length > 0 && rawReturnValue === undefined
      ? h.logs.join('\n')
      : safeFormatValue(rawReturnValue);

  return {
    runId,
    rawReturnValue,
    formattedOutput,
    logs: h.logs,
    frames: h.frames,
    totalSteps: stepCounter,
    peakStackDepth,
    haltedByWatchdog,
    fatalError,
  };
}

const isDedicatedWorker =
  typeof self !== 'undefined' &&
  typeof (self as unknown as { postMessage?: unknown }).postMessage === 'function' &&
  typeof document === 'undefined';

if (isDedicatedWorker) {
  self.onmessage = async (ev: MessageEvent<WorkerRunRequest>) => {
    const { runId, runnableScript, maxSteps } = ev.data;
    const response = await executeInstrumentedInHermeticScopeAsync(runId, runnableScript, maxSteps);
    const cloneSafeResponse: WorkerRunResponse = {
      ...response,
      rawReturnValue:
        typeof response.rawReturnValue === 'function' ||
        typeof response.rawReturnValue === 'symbol' ||
        isThenable(response.rawReturnValue)
          ? undefined
          : response.rawReturnValue,
    };
    self.postMessage(cloneSafeResponse);
  };
}
