import React from 'react';
import { Activity, FileBadge2, ImageDown, Link2, Radio, Volume2, VolumeX } from 'lucide-react';
import type { ApplicationDomain } from '../chimera-core/types';

export interface CathedralHeaderProps {
  readonly domain: ApplicationDomain;
  readonly muted: boolean;
  readonly volume: number;
  readonly onSwitchDomain: (next: ApplicationDomain) => void;
  readonly onToggleMute: () => void;
  readonly onChangeVolume: (val: number) => void;
  readonly onCopyPermalink: () => void;
  readonly onExportCertificateSvg: () => void;
  readonly onExportCertificatePng: () => void;
}

export const CathedralHeader: React.FC<CathedralHeaderProps> = ({
  domain,
  muted,
  volume,
  onSwitchDomain,
  onToggleMute,
  onChangeVolume,
  onCopyPermalink,
  onExportCertificateSvg,
  onExportCertificatePng,
}) => {
  return (
    <header className="cathedral-header">
      <div className="brand-cluster">
        <img src="./favicon.svg" alt="GALVANIC Crest" className="brand-crest" />
        <div>
          <h1 className="brand-title">GALVANIC</h1>
          <div className="brand-tagline">BIO-ELECTRIC CODE AUTOPSY &amp; CHAOS ORGAN STUDIO</div>
        </div>
      </div>

      <nav className="domain-switcher" aria-label="Application Mode">
        <button
          type="button"
          className={`domain-tab ${domain === 'vivisector' ? 'active' : ''}`}
          onClick={() => onSwitchDomain('vivisector')}
          data-testid="mode-vivisector"
        >
          <Activity size={14} />
          <span>CODE VIVISECTOR</span>
        </button>
        <button
          type="button"
          className={`domain-tab ${domain === 'requiem' ? 'active' : ''}`}
          onClick={() => onSwitchDomain('requiem')}
          data-testid="mode-requiem"
        >
          <Radio size={14} />
          <span>CHAOS REQUIEM</span>
        </button>
      </nav>

      <div className="header-utilities">
        <div className="stethoscope-capsule">
          <button
            type="button"
            className={`brass-icon-btn ${muted ? 'muted-state' : ''}`}
            onClick={onToggleMute}
            title="Toggle Acoustic Stethoscope (Shortcut: M)"
            data-testid="btn-mute-toggle"
          >
            {muted ? <VolumeX size={14} /> : <Volume2 size={14} />}
            <span>{muted ? 'MUTED [M]' : 'STETHOSCOPE'}</span>
          </button>
          <input
            type="range"
            className="volume-slider"
            aria-label="Stethoscope Gain"
            min={0}
            max={1}
            step={0.05}
            value={volume}
            onChange={(e) => onChangeVolume(Number(e.target.value))}
          />
        </div>

        <button
          type="button"
          className="brass-icon-btn"
          onClick={onCopyPermalink}
          title="Encode Zero-Backend URL Permalink"
          data-testid="btn-permalink"
        >
          <Link2 size={14} />
          <span>Permalink</span>
        </button>

        <button
          type="button"
          className="brass-icon-btn"
          onClick={onExportCertificateSvg}
          title="Download Vector SVG Forensic Certificate"
          data-testid="btn-export-cert"
        >
          <FileBadge2 size={14} />
          <span>SVG Cert</span>
        </button>

        <button
          type="button"
          className="brass-icon-btn"
          onClick={onExportCertificatePng}
          title="Download 2x Retina PNG Forensic Certificate"
          data-testid="btn-export-png"
        >
          <ImageDown size={14} />
          <span>PNG 2x</span>
        </button>
      </div>
    </header>
  );
};
