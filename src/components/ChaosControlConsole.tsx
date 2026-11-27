import React from 'react';
import { Shield, ShieldAlert } from 'lucide-react';
import type { ChimeraAutopsySession } from '../chimera-core/types';
import type { ChaosScenarioDefinition } from '../engines/chaos-requiem/topologyModels';

export interface ChaosControlConsoleProps {
  readonly scenario: ChaosScenarioDefinition;
  readonly session: ChimeraAutopsySession;
  readonly resilienceWards: boolean;
  readonly faultIntensity: number;
  readonly retryCount: number;
  readonly onToggleWards: (next: boolean) => void;
  readonly onChangeFaultIntensity: (val: number) => void;
  readonly onChangeRetryCount: (val: number) => void;
}

export const ChaosControlConsole: React.FC<ChaosControlConsoleProps> = ({
  scenario,
  session,
  resilienceWards,
  faultIntensity,
  retryCount,
  onToggleWards,
  onChangeFaultIntensity,
  onChangeRetryCount,
}) => {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0 }}>
      <div className="panel-header-strip">
        <span className="brass-micro-label">CHAOS ORGAN CONSOLE · PRNG DETERMINISTIC</span>
        <span className="tone-vital" style={{ fontFamily: 'var(--font-mono)', fontSize: '0.66rem' }}>
          {scenario.ingressQps} QPS
        </span>
      </div>

      <div className="chaos-console-body" data-testid="chaos-control-console">
        <div className="resilience-ward-box">
          <div className="brass-micro-label">ARCHITECTURAL CONTAINMENT WARDS</div>
          <p style={{ margin: '6px 0', fontSize: '0.88rem', color: 'var(--ink-parchment-secondary)' }}>
            {scenario.subtitle}
          </p>
          <button
            type="button"
            className={`ward-toggle-btn ${resilienceWards ? 'warded' : ''}`}
            onClick={() => onToggleWards(!resilienceWards)}
            data-testid="toggle-resilience-wards"
          >
            {resilienceWards ? (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
                <Shield size={15} /> RESILIENCE WARDS ACTIVE (BREAKER + SINGLEFLIGHT)
              </span>
            ) : (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
                <ShieldAlert size={15} /> ENGAGE RESILIENCE WARDS (CURRENTLY UNGUARDED)
              </span>
            )}
          </button>
        </div>

        <div className="chaos-slider-group">
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span>Downstream Fault Severity</span>
            <strong className="tone-necrotic">{Math.round(faultIntensity * 100)}%</strong>
          </div>
          <input
            type="range"
            min={0.2}
            max={0.98}
            step={0.02}
            value={faultIntensity}
            onChange={(e) => onChangeFaultIntensity(Number(e.target.value))}
            style={{ accentColor: '#C92A3A' }}
          />
        </div>

        <div className="chaos-slider-group">
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span>Upstream Synchronous Retry Factor</span>
            <strong className="tone-strained">{retryCount}x</strong>
          </div>
          <input
            type="range"
            min={1}
            max={5}
            step={1}
            value={retryCount}
            onChange={(e) => onChangeRetryCount(Number(e.target.value))}
            style={{ accentColor: '#E09F3E' }}
          />
        </div>

        <div>
          <div className="brass-micro-label" style={{ marginBottom: 6 }}>
            LIVE CLUSTER TOPOLOGY NODES
          </div>
          <div className="chaos-node-list">
            {session.nodes.map((node) => (
              <div key={node.id} className="chaos-node-row">
                <span>{node.label}</span>
                <span className={`tone-${node.healthClass}`}>
                  {node.circuitState && node.circuitState !== 'CLOSED'
                    ? `[${node.circuitState}]`
                    : node.healthClass.toUpperCase()}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
