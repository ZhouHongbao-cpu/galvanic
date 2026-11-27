import React, { Component, type ErrorInfo, type ReactNode, useCallback, useEffect, useMemo, useState } from 'react';
import type {
  ApplicationDomain,
  ChimeraAutopsySession,
  DefibrillationComparison,
  OrganNode,
} from './chimera-core/types';
import { decodePermalink, encodePermalink } from './chimera-core/permalinkCodec';
import { getFrameAtCursor } from './chimera-core/timelineStore';
import { CODE_SPECIMENS } from './specimens/codeSpecimens';
import { CHAOS_SCENARIOS } from './specimens/chaosScenarios';
import { runVivisectorAutopsyAsync, runVivisectorAutopsySync } from './engines/ast-vivisector/sandboxRunner';
import { computeDefibrillationDiffAsync, computeDefibrillationDiffSync } from './engines/ast-vivisector/defibrillatorDiff';
import { compareChaosResilience, simulateChaosRequiem } from './engines/chaos-requiem/chaosSimulator';
import { OrganViewport } from './engines/bio-shader/OrganViewport';
import { globalStethoscope } from './engines/audio-stethoscope/stethoscopeSynth';
import {
  triggerCertificateDownload,
  triggerCertificatePngDownload,
} from './exporter/autopsyCertificateExporter';
import { CathedralHeader } from './components/CathedralHeader';
import { SpecimenVaultBar } from './components/SpecimenVaultBar';
import { GothicCodeEditor } from './components/GothicCodeEditor';
import { ChaosControlConsole } from './components/ChaosControlConsole';
import { SurgicalSplitArena } from './components/SurgicalSplitArena';
import { ForensicDossierPanel } from './components/ForensicDossierPanel';
import { TimeTravelScrubber } from './components/TimeTravelScrubber';

class GalvanicErrorBoundary extends Component<
  { children: ReactNode },
  { error: Error | null }
> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(_err: Error, _info: ErrorInfo) {
    // Contained safely within Victorian recovery banner
  }

  render() {
    if (this.state.error) {
      return (
        <div style={{ padding: 32, background: '#07080C', color: '#EDE6D6', fontFamily: 'monospace' }}>
          <h2 style={{ color: '#D4AF63' }}>GALVANIC Containment Ward Engaged</h2>
          <p>{this.state.error.message}</p>
          <button
            type="button"
            className="btn-ignite"
            onClick={() => this.setState({ error: null })}
          >
            Restore Laboratory Session
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

function resolveInitialBootState() {
  const rawHash = typeof window !== 'undefined' ? window.location.hash : '';
  const restored = decodePermalink(rawHash);
  const defaultSpec = CODE_SPECIMENS[0];
  const defaultChaos = CHAOS_SCENARIOS[1];

  if (!restored) {
    return {
      domain: 'vivisector' as ApplicationDomain,
      specimenId: defaultSpec.id,
      sourceCode: defaultSpec.pathologicalCode,
      surgicalMode: false,
      chaosScenarioId: defaultChaos.id,
      resilienceWards: false,
      faultIntensity: defaultChaos.defaultFaultIntensity,
      retryCount: defaultChaos.defaultRetryCount,
    };
  }

  const matchedSpec = CODE_SPECIMENS.find((s) => s.id === restored.specimenId) ?? defaultSpec;
  const matchedChaos =
    CHAOS_SCENARIOS.find((c) => c.id === restored.chaosScenarioId) ?? defaultChaos;

  return {
    domain: restored.domain,
    specimenId: matchedSpec.id,
    sourceCode: restored.customCode ?? matchedSpec.pathologicalCode,
    surgicalMode: restored.surgicalMode,
    chaosScenarioId: matchedChaos.id,
    resilienceWards: Boolean(restored.resilienceWards),
    faultIntensity: restored.faultIntensity ?? matchedChaos.defaultFaultIntensity,
    retryCount: matchedChaos.defaultRetryCount,
  };
}

export const App: React.FC = () => {
  const boot = useMemo(() => resolveInitialBootState(), []);

  const [domain, setDomain] = useState<ApplicationDomain>(boot.domain);
  const [specimenId, setSpecimenId] = useState<string>(boot.specimenId);
  const [sourceCode, setSourceCode] = useState<string>(boot.sourceCode);
  const [customCureOverride, setCustomCureOverride] = useState<string | undefined>(undefined);
  const [surgicalMode, setSurgicalMode] = useState<boolean>(boot.surgicalMode);

  const [chaosScenarioId, setChaosScenarioId] = useState<string>(boot.chaosScenarioId);
  const [resilienceWards, setResilienceWards] = useState<boolean>(boot.resilienceWards);
  const [faultIntensity, setFaultIntensity] = useState<number>(boot.faultIntensity);
  const [retryCount, setRetryCount] = useState<number>(boot.retryCount);

  const [vivisectorSession, setVivisectorSession] = useState<ChimeraAutopsySession>(() => {
    const spec = CODE_SPECIMENS.find((s) => s.id === boot.specimenId) ?? CODE_SPECIMENS[0];
    return runVivisectorAutopsySync(boot.sourceCode, { title: spec.title });
  });

  const [vivisectorComparison, setVivisectorComparison] = useState<DefibrillationComparison | null>(() => {
    if (!boot.surgicalMode) return null;
    const spec = CODE_SPECIMENS.find((s) => s.id === boot.specimenId);
    const isUnmodifiedSpecimen = spec && spec.pathologicalCode === boot.sourceCode;
    return computeDefibrillationDiffSync(
      boot.sourceCode,
      isUnmodifiedSpecimen ? spec.curedCode : undefined,
      spec?.title ?? 'Custom Specimen',
    );
  });

  const [cursorIndex, setCursorIndex] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(1);
  const [manualLineHighlight, setManualLineHighlight] = useState<number | undefined>(undefined);

  const [muted, setMuted] = useState<boolean>(false);
  const [volume, setVolume] = useState<number>(0.62);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [mobileTab, setMobileTab] = useState<'organ' | 'source' | 'dossier'>('organ');

  const activeChaosScenario = useMemo(
    () => CHAOS_SCENARIOS.find((c) => c.id === chaosScenarioId) ?? CHAOS_SCENARIOS[0],
    [chaosScenarioId],
  );

  const chaosSession = useMemo(
    () =>
      simulateChaosRequiem(activeChaosScenario, {
        faultIntensity,
        retryCount,
        enableResilienceWards: resilienceWards,
      }).session,
    [activeChaosScenario, faultIntensity, retryCount, resilienceWards],
  );

  const chaosComparison = useMemo(
    () =>
      surgicalMode
        ? compareChaosResilience(activeChaosScenario, undefined, faultIntensity, retryCount)
        : null,
    [surgicalMode, activeChaosScenario, faultIntensity, retryCount],
  );

  const activeSession = domain === 'vivisector' ? vivisectorSession : chaosSession;
  const activeComparison = domain === 'vivisector' ? vivisectorComparison : chaosComparison;
  const activeFrame = getFrameAtCursor(activeSession.frames, cursorIndex);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((cur) => (cur === msg ? null : cur));
    }, 2600);
  }, []);

  const executeCodeDissection = useCallback(
    async (
      codeToRun: string,
      specId: string,
      withSurgical: boolean,
      autoPlay: boolean,
      cureOverride?: string,
    ) => {
      const matched = CODE_SPECIMENS.find((s) => s.id === specId);
      const isOriginal = Boolean(matched && matched.pathologicalCode === codeToRun);
      const label = matched && isOriginal ? matched.title : 'Custom Live Specimen';

      const nextSession = await runVivisectorAutopsyAsync(codeToRun, { title: label });
      if (nextSession.syntaxError && vivisectorSession.nodes.length > 0) {
        setVivisectorSession({
          ...vivisectorSession,
          syntaxError: nextSession.syntaxError,
          findings: nextSession.findings,
        });
      } else {
        setVivisectorSession(nextSession);
        setCursorIndex(0);
      }

      if (withSurgical && !nextSession.syntaxError) {
        const targetCure = cureOverride ?? (isOriginal ? matched?.curedCode : undefined);
        const diff = await computeDefibrillationDiffAsync(codeToRun, targetCure, label);
        setVivisectorComparison(diff);
      }

      if (autoPlay && nextSession.frames.length > 0) {
        setIsPlaying(true);
        if (nextSession.metrics.haltedByWatchdog) {
          globalStethoscope.triggerTritoneSeizureBell();
        }
      }
    },
    [vivisectorSession],
  );

  useEffect(() => {
    if (domain !== 'vivisector') return;
    const handle = window.setTimeout(() => {
      void executeCodeDissection(sourceCode, specimenId, surgicalMode, false, customCureOverride);
    }, 220);
    return () => window.clearTimeout(handle);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sourceCode, customCureOverride]);

  useEffect(() => {
    if (!isPlaying || activeSession.frames.length === 0) return;
    const intervalMs = Math.max(24, Math.round(58 / playbackSpeed));

    const timer = window.setInterval(() => {
      setCursorIndex((prev) => {
        const next = prev + 1;
        if (next >= activeSession.frames.length) {
          setIsPlaying(false);
          return activeSession.frames.length - 1;
        }
        const f = activeSession.frames[next];
        const isHealthyView =
          surgicalMode || (domain === 'requiem' && resilienceWards) || activeSession.metrics.vitalityScore >= 82;
        globalStethoscope.sonifyFrame(f, isHealthyView);
        return next;
      });
    }, intervalMs);

    return () => window.clearInterval(timer);
  }, [isPlaying, playbackSpeed, activeSession, surgicalMode, domain, resilienceWards]);

  const handleIgnitePulse = useCallback(() => {
    globalStethoscope.unlockFromUserGesture();
    globalStethoscope.triggerIgniteChord(
      surgicalMode || (domain === 'requiem' && resilienceWards),
    );
    setManualLineHighlight(undefined);
    setCursorIndex(0);
    if (domain === 'vivisector') {
      void executeCodeDissection(sourceCode, specimenId, surgicalMode, true, customCureOverride);
    } else {
      setIsPlaying(true);
    }
  }, [customCureOverride, domain, executeCodeDissection, resilienceWards, sourceCode, specimenId, surgicalMode]);

  const handleToggleSurgical = useCallback(() => {
    globalStethoscope.unlockFromUserGesture();
    setSurgicalMode((prev) => {
      const next = !prev;
      if (next && domain === 'vivisector') {
        const matched = CODE_SPECIMENS.find((s) => s.id === specimenId);
        const isOriginal = Boolean(matched && matched.pathologicalCode === sourceCode);
        const targetCure = customCureOverride ?? (isOriginal ? matched?.curedCode : undefined);
        const diff = computeDefibrillationDiffSync(
          sourceCode,
          targetCure,
          matched?.title ?? 'Custom Specimen',
        );
        setVivisectorComparison(diff);
        globalStethoscope.triggerIgniteChord(true);
      }
      return next;
    });
  }, [customCureOverride, domain, sourceCode, specimenId]);

  const handleToggleMute = useCallback(() => {
    globalStethoscope.unlockFromUserGesture();
    setMuted((prev) => {
      const next = !prev;
      globalStethoscope.setMuted(next);
      return next;
    });
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable ||
          target.closest('.cm-editor'))
      ) {
        return;
      }
      if (e.code === 'KeyM') {
        e.preventDefault();
        handleToggleMute();
      } else if (e.code === 'KeyD') {
        e.preventDefault();
        handleToggleSurgical();
      } else if (e.code === 'Space') {
        e.preventDefault();
        if (activeSession.frames.length > 0) {
          globalStethoscope.unlockFromUserGesture();
          setIsPlaying((p) => !p);
        } else {
          handleIgnitePulse();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeSession.frames.length, handleIgnitePulse, handleToggleMute, handleToggleSurgical]);

  const handleSelectCodeSpecimen = (id: string) => {
    globalStethoscope.unlockFromUserGesture();
    const spec = CODE_SPECIMENS.find((s) => s.id === id);
    if (!spec) return;
    setSpecimenId(spec.id);
    setSourceCode(spec.pathologicalCode);
    setCustomCureOverride(undefined);
    setManualLineHighlight(undefined);
    const syncSession = runVivisectorAutopsySync(spec.pathologicalCode, { title: spec.title });
    setVivisectorSession(syncSession);
    if (surgicalMode) {
      setVivisectorComparison(
        computeDefibrillationDiffSync(spec.pathologicalCode, spec.curedCode, spec.title),
      );
    }
    setCursorIndex(0);
    setIsPlaying(true);
    if (syncSession.metrics.haltedByWatchdog) {
      globalStethoscope.triggerTritoneSeizureBell();
    } else {
      globalStethoscope.triggerIgniteChord(false);
    }
  };

  const handleSelectChaosScenario = (id: string) => {
    globalStethoscope.unlockFromUserGesture();
    const sc = CHAOS_SCENARIOS.find((c) => c.id === id);
    if (!sc) return;
    setChaosScenarioId(sc.id);
    setFaultIntensity(sc.defaultFaultIntensity);
    setRetryCount(sc.defaultRetryCount);
    setCursorIndex(0);
    setIsPlaying(true);
    globalStethoscope.triggerIgniteChord(resilienceWards);
  };

  const handleCopyPermalink = () => {
    const matched = CODE_SPECIMENS.find((s) => s.id === specimenId);
    const customCode =
      domain === 'vivisector' && matched?.pathologicalCode !== sourceCode ? sourceCode : undefined;
    const hash = encodePermalink({
      domain,
      specimenId,
      customCode,
      surgicalMode,
      chaosScenarioId,
      resilienceWards,
      faultIntensity,
    });
    window.history.replaceState(null, '', hash);
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      void navigator.clipboard.writeText(window.location.href).catch(() => {});
    }
    showToast('Zero-backend FNV-1a permalink encoded into URL hash.');
  };

  const handleExportCertificateSvg = () => {
    triggerCertificateDownload(activeSession, surgicalMode ? activeComparison : null);
    showToast('Forensic Autopsy SVG Certificate generated and downloaded.');
  };

  const handleExportCertificatePng = () => {
    void triggerCertificatePngDownload(activeSession, surgicalMode ? activeComparison : null).then(
      () => {
        showToast('2x Retina PNG Forensic Certificate rendered and downloaded.');
      },
    );
  };

  const handleSelectOrganNode = (node: OrganNode) => {
    if (node.sourceLineStart) {
      setManualLineHighlight(node.sourceLineStart);
    }
  };

  const cursorRatio =
    activeSession.frames.length > 1
      ? cursorIndex / (activeSession.frames.length - 1)
      : 0;

  return (
    <GalvanicErrorBoundary>
      <div className="galvanic-cathedral-shell">
        <CathedralHeader
          domain={domain}
          muted={muted}
          volume={volume}
          onSwitchDomain={(next) => {
            globalStethoscope.unlockFromUserGesture();
            setDomain(next);
            setCursorIndex(0);
            setIsPlaying(false);
          }}
          onToggleMute={handleToggleMute}
          onChangeVolume={(val) => {
            globalStethoscope.unlockFromUserGesture();
            setVolume(val);
            globalStethoscope.setVolume(val);
          }}
          onCopyPermalink={handleCopyPermalink}
          onExportCertificateSvg={handleExportCertificateSvg}
          onExportCertificatePng={handleExportCertificatePng}
        />

        <SpecimenVaultBar
          domain={domain}
          activeSpecimenId={specimenId}
          activeChaosId={chaosScenarioId}
          surgicalMode={surgicalMode}
          onSelectCodeSpecimen={handleSelectCodeSpecimen}
          onSelectChaosScenario={handleSelectChaosScenario}
          onIgnitePulse={handleIgnitePulse}
          onToggleSurgicalMode={handleToggleSurgical}
        />

        <div className="mobile-segment-bar" role="tablist">
          <button
            type="button"
            className={`mobile-segment-btn ${mobileTab === 'organ' ? 'active' : ''}`}
            onClick={() => setMobileTab('organ')}
          >
            Bio-Organ
          </button>
          <button
            type="button"
            className={`mobile-segment-btn ${mobileTab === 'source' ? 'active' : ''}`}
            onClick={() => setMobileTab('source')}
          >
            {domain === 'vivisector' ? 'Source Slab' : 'Chaos Wards'}
          </button>
          <button
            type="button"
            className={`mobile-segment-btn ${mobileTab === 'dossier' ? 'active' : ''}`}
            onClick={() => setMobileTab('dossier')}
          >
            Dossier
          </button>
        </div>

        <main className={`sanctuary-main-grid ${surgicalMode ? 'surgical-expanded' : ''}`}>
          <section className={`wing-panel ${mobileTab !== 'source' ? 'mobile-hidden' : ''}`}>
            {domain === 'vivisector' ? (
              <GothicCodeEditor
                code={sourceCode}
                deadCodeLines={vivisectorSession.deadCodeLines ?? []}
                lineComplexityMap={vivisectorSession.lineComplexityMap ?? {}}
                activeTraceLine={manualLineHighlight ?? activeFrame?.sourceLine}
                syntaxError={vivisectorSession.syntaxError}
                onChangeCode={(next) => {
                  setManualLineHighlight(undefined);
                  setCustomCureOverride(undefined);
                  setSourceCode(next);
                }}
                onResetSpecimen={() => {
                  const spec = CODE_SPECIMENS.find((s) => s.id === specimenId) ?? CODE_SPECIMENS[0];
                  setSourceCode(spec.pathologicalCode);
                  setCustomCureOverride(undefined);
                  setManualLineHighlight(undefined);
                }}
              />
            ) : (
              <ChaosControlConsole
                scenario={activeChaosScenario}
                session={chaosSession}
                resilienceWards={resilienceWards}
                faultIntensity={faultIntensity}
                retryCount={retryCount}
                onToggleWards={(next) => {
                  globalStethoscope.unlockFromUserGesture();
                  setResilienceWards(next);
                  globalStethoscope.triggerIgniteChord(next);
                  setCursorIndex(0);
                  setIsPlaying(true);
                }}
                onChangeFaultIntensity={setFaultIntensity}
                onChangeRetryCount={setRetryCount}
              />
            )}
          </section>

          <section className={`center-altar ${mobileTab !== 'organ' ? 'mobile-hidden' : ''}`}>
            {surgicalMode && activeComparison ? (
              <SurgicalSplitArena
                comparison={activeComparison}
                cursorRatio={cursorRatio}
                onSelectNode={handleSelectOrganNode}
                onChangeCureCode={
                  domain === 'vivisector'
                    ? (nextCure) => setCustomCureOverride(nextCure)
                    : undefined
                }
                onResetCureCode={
                  domain === 'vivisector' ? () => setCustomCureOverride(undefined) : undefined
                }
              />
            ) : (
              <OrganViewport
                session={activeSession}
                activeFrame={activeFrame}
                onSelectNode={handleSelectOrganNode}
              />
            )}
          </section>

          <aside className={`wing-panel right-wing ${mobileTab !== 'dossier' ? 'mobile-hidden' : ''}`}>
            <ForensicDossierPanel
              session={surgicalMode && activeComparison ? activeComparison.cured : activeSession}
              activeFrame={activeFrame}
              muted={muted}
              onJumpToLine={(line) => {
                setManualLineHighlight(line);
                setMobileTab('source');
              }}
            />
          </aside>
        </main>

        <TimeTravelScrubber
          frames={activeSession.frames}
          cursorIndex={cursorIndex}
          isPlaying={isPlaying}
          playbackSpeed={playbackSpeed}
          onTogglePlay={() => {
            globalStethoscope.unlockFromUserGesture();
            setIsPlaying((p) => !p);
          }}
          onStepDelta={(d) => {
            setIsPlaying(false);
            setCursorIndex((cur) => Math.max(0, Math.min(activeSession.frames.length - 1, cur + d)));
          }}
          onScrubIndex={(idx) => {
            setIsPlaying(false);
            setCursorIndex(idx);
          }}
          onChangeSpeed={setPlaybackSpeed}
        />

        {toastMessage && (
          <div className="brass-toast" role="status" data-testid="galvanic-toast">
            {toastMessage}
          </div>
        )}
      </div>
    </GalvanicErrorBoundary>
  );
};
export default App;
