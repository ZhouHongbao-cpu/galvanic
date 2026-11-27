import React, { useEffect, useRef, useState } from 'react';
import type { ChimeraAutopsySession, OrganNode, TelemetryFrame } from '../../chimera-core/types';
import { getGalvanicPhysicsKernelSync, initGalvanicWasmAsync } from '../../wasm/wasmBridge';
import { WebGLOrganRenderer } from './webglOrganRenderer';
import { renderCanvas2DOrganScene } from './canvas2dFallbackRenderer';

export interface OrganViewportProps {
  readonly session: ChimeraAutopsySession;
  readonly activeFrame: TelemetryFrame | null;
  readonly compact?: boolean;
  readonly chamberSubtitle?: string;
  readonly chamberTone?: 'default' | 'pathological' | 'cured';
  readonly onSelectNode?: (node: OrganNode) => void;
}

export const OrganViewport: React.FC<OrganViewportProps> = ({
  session,
  activeFrame,
  compact = false,
  chamberSubtitle,
  chamberTone = 'default',
  onSelectNode,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const glCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const hudCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const [rendererMode, setRendererMode] = useState<'webgl2' | 'canvas2d'>(() => {
    if (typeof window !== 'undefined' && window.location.search.includes('renderer=canvas2d')) {
      return 'canvas2d';
    }
    return 'webgl2';
  });
  const [wasmBackend, setWasmBackend] = useState<'wasm-binary' | 'ts-parity'>(() =>
    getGalvanicPhysicsKernelSync().backend,
  );
  const [hoveredNode, setHoveredNode] = useState<OrganNode | null>(null);
  const [fpsReadout, setFpsReadout] = useState<number>(60);
  const [isNarrowViewport, setIsNarrowViewport] = useState<boolean>(false);

  const sessionRef = useRef(session);
  const frameRef = useRef(activeFrame);
  const hoveredRef = useRef<OrganNode | null>(null);
  const compactRef = useRef<boolean>(compact);

  sessionRef.current = session;
  frameRef.current = activeFrame;
  hoveredRef.current = hoveredNode;
  compactRef.current = compact;

  useEffect(() => {
    let cancelled = false;
    initGalvanicWasmAsync().then((k) => {
      if (!cancelled) setWasmBackend(k.backend);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!activeFrame) return;
    const target = session.nodes.find((n) => n.id === activeFrame.activeNodeId);
    if (target) {
      target.pulseEnergy = 1.0;
    }
  }, [activeFrame, session.nodes]);

  useEffect(() => {
    if (typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent)) {
      return;
    }
    const glCanvas = glCanvasRef.current;
    const hudCanvas = hudCanvasRef.current;
    const container = containerRef.current;
    if (!glCanvas || !hudCanvas || !container) return;

    const forceC2D =
      typeof window !== 'undefined' && window.location.search.includes('renderer=canvas2d');

    let glRenderer: WebGLOrganRenderer | null = null;
    if (!forceC2D && rendererMode === 'webgl2') {
      glRenderer = WebGLOrganRenderer.tryCreate(glCanvas);
      if (!glRenderer) {
        setRendererMode('canvas2d');
      }
    }

    // Steering Rule 3: Pair both webglcontextlost and webglcontextrestored listeners
    const handleContextLost = (ev: Event) => {
      ev.preventDefault();
      glRenderer?.dispose();
      glRenderer = null;
      setRendererMode('canvas2d');
    };

    const handleContextRestored = () => {
      if (forceC2D) return;
      const recreated = WebGLOrganRenderer.tryCreate(glCanvas);
      if (recreated) {
        glRenderer?.dispose();
        glRenderer = recreated;
        setRendererMode('webgl2');
      }
    };

    glCanvas.addEventListener('webglcontextlost', handleContextLost);
    glCanvas.addEventListener('webglcontextrestored', handleContextRestored);

    let rafId = 0;
    let lastTs = performance.now();
    let frameAcc = 0;
    let elapsedAcc = 0;
    const startTs = lastTs;

    const renderLoop = (now: number) => {
      const dtMs = Math.max(1, Math.min(48, now - lastTs));
      lastTs = now;
      frameAcc++;
      elapsedAcc += dtMs;
      if (elapsedAcc >= 600) {
        setFpsReadout(Math.min(120, Math.round((frameAcc * 1000) / elapsedAcc)));
        frameAcc = 0;
        elapsedAcc = 0;
      }

      const rect = container.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const cssW = Math.max(240, Math.floor(rect.width));
      const cssH = Math.max(200, Math.floor(rect.height));
      const devW = Math.floor(cssW * dpr);
      const devH = Math.floor(cssH * dpr);

      const narrowNow = cssW < 460;
      setIsNarrowViewport((prev) => (prev !== narrowNow ? narrowNow : prev));

      if (glCanvas.width !== devW || glCanvas.height !== devH) {
        glCanvas.width = devW;
        glCanvas.height = devH;
      }
      if (hudCanvas.width !== devW || hudCanvas.height !== devH) {
        hudCanvas.width = devW;
        hudCanvas.height = devH;
      }

      const curSession = sessionRef.current;
      const curFrame = frameRef.current;
      const kernel = getGalvanicPhysicsKernelSync();

      const agitation = curFrame
        ? curFrame.instabilityIndex
        : Math.max(0.08, (100 - curSession.metrics.vitalityScore) / 120);

      kernel.stepOrganLayout(curSession.nodes, curSession.edges, dtMs / 1000, agitation);

      const renderParams = {
        nodes: curSession.nodes,
        edges: curSession.edges,
        activeNodeId: curFrame?.activeNodeId,
        activeEdgeId: curFrame?.activeEdgeId,
        hoveredNodeId: hoveredRef.current?.id,
        timeSec: (now - startTs) / 1000,
        agitation,
        vitalityScore: curSession.metrics.vitalityScore,
        compact: compactRef.current || narrowNow,
      };

      const hudCtx = hudCanvas.getContext('2d');
      if (glRenderer) {
        glRenderer.renderFrame(devW, devH, renderParams);
        if (hudCtx) {
          hudCtx.save();
          hudCtx.scale(dpr, dpr);
          renderCanvas2DOrganScene(hudCtx, cssW, cssH, renderParams, true);
          hudCtx.restore();
        }
      } else if (hudCtx) {
        hudCtx.save();
        hudCtx.scale(dpr, dpr);
        renderCanvas2DOrganScene(hudCtx, cssW, cssH, renderParams, false);
        hudCtx.restore();
      }

      rafId = window.requestAnimationFrame(renderLoop);
    };

    rafId = window.requestAnimationFrame(renderLoop);

    return () => {
      window.cancelAnimationFrame(rafId);
      glCanvas.removeEventListener('webglcontextlost', handleContextLost);
      glCanvas.removeEventListener('webglcontextrestored', handleContextRestored);
      glRenderer?.dispose();
    };
  }, [rendererMode]);

  const pickNodeAtPointer = (e: React.MouseEvent<HTMLDivElement>): OrganNode | null => {
    const container = containerRef.current;
    if (!container) return null;
    const rect = container.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    const ny = -(((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1);

    let closest: OrganNode | null = null;
    let bestDist = 0.22;
    for (const n of session.nodes) {
      const d = Math.hypot(n.x - nx, n.y - ny);
      if (d < bestDist) {
        bestDist = d;
        closest = n;
      }
    }
    return closest;
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const picked = pickNodeAtPointer(e);
    if (picked?.id !== hoveredNode?.id) {
      setHoveredNode(picked);
    }
  };

  const handleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const picked = pickNodeAtPointer(e);
    if (picked && onSelectNode) {
      onSelectNode(picked);
    }
  };

  const borderToneClass =
    chamberTone === 'pathological'
      ? 'chamber-border-crimson'
      : chamberTone === 'cured'
        ? 'chamber-border-cyan'
        : '';

  const defaultTitle =
    session.domain === 'vivisector'
      ? isNarrowViewport
        ? 'CALL ORGAN'
        : 'BIO-ELECTRIC CALL ORGAN'
      : isNarrowViewport
        ? 'PIPE ORGAN'
        : 'DISTRIBUTED PIPE ORGAN';

  return (
    <div
      ref={containerRef}
      className={`organ-viewport-shell ${borderToneClass}`}
      onMouseMove={handleMouseMove}
      onMouseLeave={() => setHoveredNode(null)}
      onClick={handleClick}
      data-testid="organ-viewport"
      data-renderer={rendererMode}
    >
      <canvas
        ref={glCanvasRef}
        className="organ-canvas-layer"
        style={{ display: rendererMode === 'webgl2' ? 'block' : 'none' }}
      />
      <canvas ref={hudCanvasRef} className="organ-canvas-layer organ-hud-layer" />

      <div className="viewport-corner-tag top-left">
        <span className="brass-micro-label">{chamberSubtitle ?? defaultTitle}</span>
      </div>

      <div className="viewport-corner-tag top-right">
        <span className="engine-pill">
          {compact || isNarrowViewport
            ? `${rendererMode === 'webgl2' ? 'WebGL2' : 'Canvas2D'} · ${
                wasmBackend === 'wasm-binary' ? 'WASM' : 'TS'
              }`
            : `${rendererMode === 'webgl2' ? 'WebGL2 GLSL' : 'Canvas2D'} · ${
                wasmBackend === 'wasm-binary' ? 'WASM Kernel' : 'TS Parity'
              } · ${fpsReadout} FPS`}
        </span>
      </div>

      {!compact && (
        <div className="viewport-corner-tag bottom-left" data-testid="organ-legend">
          <span className="legend-item">
            <span className="legend-dot vital" /> Vital
          </span>
          <span className="legend-item">
            <span className="legend-dot strained" /> Strained
          </span>
          <span className="legend-item">
            <span className="legend-dot necrotic" /> Necrotic
          </span>
          <span className="legend-item">
            <span className="legend-dot calcified" /> Dead Code
          </span>
        </div>
      )}

      {hoveredNode && (
        <div className="anatomical-tooltip" role="status" data-testid="organ-node-tooltip">
          <div className="tooltip-title">{hoveredNode.label}</div>
          <div className="tooltip-row">
            <span>Tissue State:</span>
            <strong className={`tone-${hoveredNode.healthClass}`}>{hoveredNode.healthClass.toUpperCase()}</strong>
          </div>
          <div className="tooltip-row">
            <span>McCabe / Fan-out:</span>
            <strong>{hoveredNode.cyclomaticRaw}</strong>
          </div>
          {hoveredNode.circuitState && (
            <div className="tooltip-row">
              <span>Circuit Ward:</span>
              <strong>{hoveredNode.circuitState}</strong>
            </div>
          )}
          {hoveredNode.sourceLineStart !== undefined && (
            <div className="tooltip-row">
              <span>Source Coordinates:</span>
              <strong>
                L{hoveredNode.sourceLineStart}–L{hoveredNode.sourceLineEnd ?? hoveredNode.sourceLineStart} (Click to jump)
              </strong>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
