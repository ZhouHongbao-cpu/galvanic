import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { App } from '../../src/App';
import { CODE_SPECIMENS } from '../../src/specimens/codeSpecimens';
import { CHAOS_SCENARIOS } from '../../src/specimens/chaosScenarios';
import {
  generateAutopsyCertificateSvg,
  triggerCertificatePngDownload,
} from '../../src/exporter/autopsyCertificateExporter';
import { runVivisectorAutopsySync } from '../../src/engines/ast-vivisector/sandboxRunner';
import { handleJsonRpcMessage, runMcpVerifyKiroSpecs } from '../../mcp-server/index.mjs';

describe('GALVANIC Studio End-to-End Unit & Integration Suite', () => {
  it('validates all 4 built-in code specimens produce distinct authentic telemetry', () => {
    const sessions = CODE_SPECIMENS.map((sp) =>
      runVivisectorAutopsySync(sp.pathologicalCode, { title: sp.title }),
    );
    expect(sessions[0].metrics.totalExecutionSteps).toBeGreaterThan(200); // Exponential Plague
    expect(sessions[1].metrics.maxCyclomatic).toBeGreaterThanOrEqual(12); // Necrotic Monolith
    expect(sessions[1].metrics.necroticNodeCount).toBeGreaterThanOrEqual(1);
    expect(sessions[2].metrics.haltedByWatchdog).toBe(true); // Infinite Seizure
    expect(sessions[2].nodes.every((n) => n.healthClass === 'necrotic')).toBe(true);
    expect(sessions[2].findings.some((f) => f.id === 'finding-vital-clean')).toBe(false);
    expect(sessions[3].nodes.some((n) => n.kind === 'loop')).toBe(true); // Quadratic Thrombosis
  });

  it('verifies Kiro governance specification audit via MCP server', () => {
    const report = runMcpVerifyKiroSpecs();
    expect(report.compliant).toBe(true);
    expect(report.specPackages.length).toBe(3);
    expect(report.formalPropertyCount).toBe(8);
    expect(report.steeringFileCount).toBe(5);
    expect(report.hasMitLicense).toBe(true);

    const initReply = handleJsonRpcMessage({ jsonrpc: '2.0', id: 1, method: 'initialize' });
    expect(initReply?.result?.serverInfo?.name).toBe('galvanic-forensic-mcp');

    const toolsReply = handleJsonRpcMessage({ jsonrpc: '2.0', id: 2, method: 'tools/list' });
    expect(toolsReply?.result?.tools).toHaveLength(3);
  });

  it('generates valid SVG and 2x Retina PNG forensic autopsy certificates with synaptic edges', async () => {
    const session = runVivisectorAutopsySync(CODE_SPECIMENS[1].pathologicalCode, {
      title: CODE_SPECIMENS[1].title,
    });
    const svg = generateAutopsyCertificateSvg(session);
    expect(svg).toContain('<svg');
    expect(svg).toContain('<line id="edge-0"');
    expect(svg).toContain('GALVANIC · ROYAL COLLEGE OF SOFTWARE FORENSICS');
    expect(svg).toContain(CODE_SPECIMENS[1].title);

    const pngMeta = await triggerCertificatePngDownload(session);
    expect(pngMeta.width).toBe(1800);
    expect(pngMeta.height).toBe(1040);
  });

  it('renders GALVANIC studio and switches between Code Vivisector, Surgical Diff, and Chaos Requiem', () => {
    render(<App />);
    expect(screen.getByText('GALVANIC')).toBeTruthy();
    expect(screen.getByTestId('gothic-code-editor')).toBeTruthy();
    expect(screen.getByTestId('forensic-dossier')).toBeTruthy();

    // Activate Surgical Defibrillation split arena
    fireEvent.click(screen.getByTestId('btn-surgical-compare'));
    expect(screen.getByTestId('surgical-split-arena')).toBeTruthy();

    // Switch to Chaos Requiem mode
    fireEvent.click(screen.getByTestId('mode-requiem'));
    expect(screen.getByTestId('chaos-control-console')).toBeTruthy();
    expect(CHAOS_SCENARIOS.length).toBe(3);
  });
});
