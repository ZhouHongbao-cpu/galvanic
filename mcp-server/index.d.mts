export interface McpCodeAutopsyResult {
  ok: boolean;
  vitalityScore: number;
  maxCyclomatic: number;
  deadCodeLines: number[];
  shannonEntropyBits: number;
  functions: Array<{ name: string; line: number; cyclomatic: number }>;
  surgicalPrescriptions: string[];
  error?: string;
}

export interface McpChaosSimulationResult {
  scenarioId: string;
  enableResilienceWards: boolean;
  totalRequests: number;
  failedRequests: number;
  availabilityPct: number;
  peakQueueBacklog: number;
  circuitBreakerTrips: number;
  vitalityScore: number;
  surgicalPrescriptions: string[];
}

export interface McpKiroSpecsAuditResult {
  compliant: boolean;
  vitalityScore: number;
  specPackages: string[];
  earsClauseCount: number;
  formalPropertyCount: number;
  steeringFileCount: number;
  hookFileCount: number;
  hasMitLicense: boolean;
  surgicalPrescriptions: string[];
}

export interface JsonRpcResponse {
  jsonrpc: '2.0';
  id: number | string;
  result?: {
    protocolVersion?: string;
    capabilities?: Record<string, unknown>;
    serverInfo?: { name: string; version: string };
    tools?: Array<Record<string, unknown>>;
    content?: Array<{ type: string; text: string }>;
    isError?: boolean;
  };
  error?: { code: number; message: string };
}

export function runMcpCodeAutopsy(code: string): McpCodeAutopsyResult;
export function runMcpChaosSimulation(
  scenarioId: string,
  enableResilienceWards: boolean,
): McpChaosSimulationResult;
export function runMcpVerifyKiroSpecs(workspaceRoot?: string): McpKiroSpecsAuditResult;

export function handleMcpToolCall(
  name: 'galvanic_autopsy_code',
  args: { code: string },
): McpCodeAutopsyResult;
export function handleMcpToolCall(
  name: 'galvanic_simulate_chaos',
  args: { scenarioId: string; enableResilienceWards: boolean },
): McpChaosSimulationResult;
export function handleMcpToolCall(
  name: 'galvanic_verify_kiro_specs',
  args?: { workspaceRoot?: string },
): McpKiroSpecsAuditResult;
export function handleMcpToolCall(
  name: string,
  args?: Record<string, unknown>,
): McpCodeAutopsyResult | McpChaosSimulationResult | McpKiroSpecsAuditResult;

export function handleJsonRpcMessage(msg: Record<string, unknown>): JsonRpcResponse | null;
