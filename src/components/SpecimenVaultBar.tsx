import React from 'react';
import { ShieldCheck, SplitSquareHorizontal, Zap } from 'lucide-react';
import type { ApplicationDomain } from '../chimera-core/types';
import { CODE_SPECIMENS } from '../specimens/codeSpecimens';
import { CHAOS_SCENARIOS } from '../specimens/chaosScenarios';

export interface SpecimenVaultBarProps {
  readonly domain: ApplicationDomain;
  readonly activeSpecimenId: string;
  readonly activeChaosId: string;
  readonly surgicalMode: boolean;
  readonly onSelectCodeSpecimen: (id: string) => void;
  readonly onSelectChaosScenario: (id: string) => void;
  readonly onIgnitePulse: () => void;
  readonly onToggleSurgicalMode: () => void;
}

export const SpecimenVaultBar: React.FC<SpecimenVaultBarProps> = ({
  domain,
  activeSpecimenId,
  activeChaosId,
  surgicalMode,
  onSelectCodeSpecimen,
  onSelectChaosScenario,
  onIgnitePulse,
  onToggleSurgicalMode,
}) => {
  return (
    <section className="specimen-vault-bar" aria-label="Specimen Vault">
      <div className="specimen-pills">
        {domain === 'vivisector'
          ? CODE_SPECIMENS.map((sp) => (
              <button
                key={sp.id}
                type="button"
                className={`specimen-pill ${activeSpecimenId === sp.id ? 'active' : ''}`}
                onClick={() => onSelectCodeSpecimen(sp.id)}
                data-testid={`specimen-${sp.id}`}
                title={sp.gothicSubtitle}
              >
                <span className="specimen-badge">{sp.badge}</span>
                <span>{sp.title}</span>
              </button>
            ))
          : CHAOS_SCENARIOS.map((sc, idx) => (
              <button
                key={sc.id}
                type="button"
                className={`specimen-pill ${activeChaosId === sc.id ? 'active' : ''}`}
                onClick={() => onSelectChaosScenario(sc.id)}
                data-testid={`scenario-${sc.id}`}
                title={sc.subtitle}
              >
                <span className="specimen-badge">#{String(idx + 1).padStart(2, '0')}</span>
                <span>{sc.codeName.replace(/^Requiem #\d+\s*·\s*/, '')}</span>
              </button>
            ))}
      </div>

      <div className="action-switches">
        <button
          type="button"
          className="btn-ignite"
          onClick={onIgnitePulse}
          data-testid="btn-ignite-pulse"
        >
          <Zap size={15} />
          <span>IGNITE GALVANIC PULSE</span>
        </button>

        <button
          type="button"
          className={`btn-defibrillate ${surgicalMode ? 'active' : ''}`}
          onClick={onToggleSurgicalMode}
          data-testid="btn-surgical-compare"
          title="Shortcut: D"
        >
          {domain === 'vivisector' ? <SplitSquareHorizontal size={15} /> : <ShieldCheck size={15} />}
          <span>
            {domain === 'vivisector' ? 'SURGICAL DEFIBRILLATION' : 'COMPARE RESILIENCE WARDS'}
          </span>
        </button>
      </div>
    </section>
  );
};
