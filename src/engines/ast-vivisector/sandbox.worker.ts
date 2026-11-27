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

function safeFormatValue(val: unknown): string {
  if (val === undefined) return 'undefined';
  if (typeof val === 'number' && Object.is(val, -0)) return '-0';
  if (typeof val === 'number' || typeof val === 'boolean' || val === null) return String(val);
  if (typeof val === 'string') return JSON.stringify(val);
  try {
    return JSON.stringify(val);
  } catch {
    return String(val);
  }
}

export function executeInstrumentedInHermeticScope(
  runId: number,
  runnableScript: string,
  maxSteps: number,
): WorkerRunResponse {
  const frames: TelemetryFrame[] = [];
  const logs: string[] = [];
  const callStack: string[] = [];
  let stepCounter = 0;
  let peakStackDepth = 0;
  let rollingLoopHeat = 0;
  let haltedByWatchdog = false;
  let fatalError: string | undefined;
  let rawReturnValue: unknown = undefined;

  const startClock = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const nowMs = () =>
    Number(((typeof performance !== 'undefined' ? performance.now() : Date.now()) - startClock).toFixed(3));

  const __g_probe = (nodeId: string, eventKind: TelemetryEventKind, line: number): void => {
    stepCounter++;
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

  try {
    // Shadow network & timer globals for hermetic client-side safety
    const fn = new Function(
      '__g_probe',
      '__g_loop',
      'console',
      'fetch',
      'XMLHttpRequest',
      'WebSocket',
      `"use strict";\n${runnableScript}`,
    );
    rawReturnValue = fn(__g_probe, __g_loop, sandboxConsole, undefined, undefined, undefined);
  } catch (err: unknown) {
    if (err instanceof GalvanicWatchdogHaltedError) {
      haltedByWatchdog = true;
      fatalError = err.message;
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
    } else if (err instanceof RangeError || (err instanceof Error && /call stack/i.test(err.message))) {
      haltedByWatchdog = true;
      fatalError = `Call-stack seizure halted: ${err.message}`;
      frames.push({
        stepIndex: stepCounter,
        timestampMs: nowMs(),
        activeNodeId: callStack[callStack.length - 1] ?? 'fn_root',
        eventKind: 'FATAL_SEIZURE',
        stackDepth: Math.max(peakStackDepth, 64),
        loopHeat: 1,
        instabilityIndex: 1,
        note: fatalError,
      });
    } else {
      fatalError = err instanceof Error ? `${err.name}: ${err.message}` : String(err);
      frames.push({
        stepIndex: stepCounter,
        timestampMs: nowMs(),
        activeNodeId: callStack[callStack.length - 1] ?? 'fn_root',
        eventKind: 'FATAL_SEIZURE',
        stackDepth: Math.max(1, callStack.length),
        loopHeat: Number(rollingLoopHeat.toFixed(3)),
        instabilityIndex: 0.95,
        note: fatalError,
      });
    }
  }

  const formattedOutput = fatalError
    ? `⚠ ${fatalError}`
    : logs.length > 0 && rawReturnValue === undefined
      ? logs.join('\n')
      : safeFormatValue(rawReturnValue);

  return {
    runId,
    rawReturnValue,
    formattedOutput,
    logs,
    frames,
    totalSteps: stepCounter,
    peakStackDepth,
    haltedByWatchdog,
    fatalError,
  };
}

// Web Worker message listener when loaded inside dedicated Worker thread
const isDedicatedWorker =
  typeof self !== 'undefined' &&
  typeof (self as unknown as { postMessage?: unknown }).postMessage === 'function' &&
  typeof document === 'undefined';

if (isDedicatedWorker) {
  self.onmessage = (ev: MessageEvent<WorkerRunRequest>) => {
    const { runId, runnableScript, maxSteps } = ev.data;
    const response = executeInstrumentedInHermeticScope(runId, runnableScript, maxSteps);
    // Strip uncloneable functions/symbols from rawReturnValue before structured clone
    const cloneSafeResponse: WorkerRunResponse = {
      ...response,
      rawReturnValue:
        typeof response.rawReturnValue === 'function' || typeof response.rawReturnValue === 'symbol'
          ? undefined
          : response.rawReturnValue,
    };
    self.postMessage(cloneSafeResponse);
  };
}
