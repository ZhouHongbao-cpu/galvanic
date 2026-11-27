import React, { useEffect, useRef } from 'react';
import { basicSetup } from 'codemirror';
import { EditorState, StateEffect, StateField } from '@codemirror/state';
import { Decoration, type DecorationSet, EditorView, WidgetType } from '@codemirror/view';
import { HighlightStyle, syntaxHighlighting } from '@codemirror/language';
import { tags } from '@lezer/highlight';
import { javascript } from '@codemirror/lang-javascript';
import type { SyntaxPathologyReport } from '../chimera-core/types';

export interface GothicCodeEditorProps {
  readonly code: string;
  readonly deadCodeLines: readonly number[];
  readonly lineComplexityMap: Readonly<Record<number, number>>;
  readonly activeTraceLine?: number;
  readonly syntaxError?: SyntaxPathologyReport;
  readonly onChangeCode: (nextCode: string) => void;
  readonly onResetSpecimen: () => void;
}

interface LineHighlightPayload {
  readonly deadLines: readonly number[];
  readonly complexityMap: Readonly<Record<number, number>>;
  readonly activeLine?: number;
}

class McCabeBadgeWidget extends WidgetType {
  readonly cyclomatic: number;
  constructor(cyclomatic: number) {
    super();
    this.cyclomatic = cyclomatic;
  }

  eq(other: McCabeBadgeWidget): boolean {
    return other.cyclomatic === this.cyclomatic;
  }

  toDOM(): HTMLElement {
    const span = document.createElement('span');
    const severityClass =
      this.cyclomatic >= 10 ? 'necrotic' : this.cyclomatic >= 5 ? 'strained' : 'vital';
    span.className = `cm-mccabe-badge ${severityClass}`;
    span.setAttribute('data-testid', 'mccabe-line-badge');
    span.textContent = `McCabe C:${this.cyclomatic}`;
    return span;
  }
}

const setLineHighlightsEffect = StateEffect.define<LineHighlightPayload>();

const lineHighlightsField = StateField.define<DecorationSet>({
  create() {
    return Decoration.none;
  },
  update(prev, tr) {
    let decos = prev.map(tr.changes);
    for (const eff of tr.effects) {
      if (eff.is(setLineHighlightsEffect)) {
        const builder: Array<{ from: number; side: number; deco: Decoration }> = [];
        const doc = tr.state.doc;

        for (const ln of eff.value.deadLines) {
          if (ln >= 1 && ln <= doc.lines) {
            const lineInfo = doc.line(ln);
            builder.push({
              from: lineInfo.from,
              side: 0,
              deco: Decoration.line({ class: 'cm-dead-tissue-line' }),
            });
          }
        }

        if (eff.value.activeLine && eff.value.activeLine >= 1 && eff.value.activeLine <= doc.lines) {
          const lineInfo = doc.line(eff.value.activeLine);
          builder.push({
            from: lineInfo.from,
            side: 0,
            deco: Decoration.line({ class: 'cm-active-trace-line' }),
          });
        }

        for (const [lineKey, cyc] of Object.entries(eff.value.complexityMap)) {
          const ln = Number(lineKey);
          if (ln >= 1 && ln <= doc.lines && cyc >= 1) {
            const lineInfo = doc.line(ln);
            builder.push({
              from: lineInfo.to,
              side: 1,
              deco: Decoration.widget({
                widget: new McCabeBadgeWidget(cyc),
                side: 1,
              }),
            });
          }
        }

        builder.sort((a, b) => (a.from !== b.from ? a.from - b.from : a.side - b.side));
        decos = Decoration.set(builder.map((b) => b.deco.range(b.from)));
      }
    }
    return decos;
  },
  provide: (f) => EditorView.decorations.from(f),
});

const obsidianEditorTheme = EditorView.theme(
  {
    '&': {
      color: '#EDE6D6',
      backgroundColor: '#090B10',
    },
    '.cm-content': {
      caretColor: '#38F2C2',
      fontFamily: '"JetBrains Mono", Consolas, monospace',
      padding: '10px 0',
    },
    '&.cm-focused .cm-cursor': {
      borderLeftColor: '#38F2C2',
    },
    '&.cm-focused .cm-selectionBackground, ::selection': {
      backgroundColor: 'rgba(212, 175, 99, 0.24)',
    },
    '.cm-activeLine': {
      backgroundColor: 'rgba(255, 255, 255, 0.03)',
    },
    '.cm-activeLineGutter': {
      backgroundColor: 'rgba(212, 175, 99, 0.12)',
      color: '#D4AF63',
    },
  },
  { dark: true },
);

const galvanicSyntaxHighlight = HighlightStyle.define([
  { tag: [tags.keyword, tags.controlKeyword, tags.operatorKeyword, tags.modifier], color: '#E8C574', fontWeight: '600' },
  { tag: [tags.typeName, tags.className, tags.namespace], color: '#63F2CC' },
  { tag: [tags.function(tags.variableName), tags.function(tags.propertyName)], color: '#7CE8FF' },
  { tag: [tags.variableName, tags.propertyName], color: '#EDE6D6' },
  { tag: [tags.number, tags.bool, tags.null], color: '#F0A854' },
  { tag: [tags.string, tags.special(tags.string)], color: '#D8B47C' },
  { tag: [tags.comment, tags.lineComment, tags.blockComment], color: '#8F8779', fontStyle: 'italic' },
  { tag: [tags.punctuation, tags.operator], color: '#C8A45D' },
]);

export const GothicCodeEditor: React.FC<GothicCodeEditorProps> = ({
  code,
  deadCodeLines,
  lineComplexityMap,
  activeTraceLine,
  syntaxError,
  onChangeCode,
  onResetSpecimen,
}) => {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const viewRef = useRef<EditorView | null>(null);
  const onChangeRef = useRef(onChangeCode);
  const internalUpdateRef = useRef(false);

  onChangeRef.current = onChangeCode;

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const state = EditorState.create({
      doc: code,
      extensions: [
        basicSetup,
        javascript({ typescript: true }),
        obsidianEditorTheme,
        syntaxHighlighting(galvanicSyntaxHighlight, { fallback: false }),
        lineHighlightsField,
        EditorView.updateListener.of((update) => {
          if (update.docChanged && !internalUpdateRef.current) {
            onChangeRef.current(update.state.doc.toString());
          }
        }),
      ],
    });

    const view = new EditorView({ state, parent: host });
    viewRef.current = view;

    return () => {
      view.destroy();
      viewRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const currentText = view.state.doc.toString();
    if (currentText !== code) {
      internalUpdateRef.current = true;
      view.dispatch({
        changes: { from: 0, to: currentText.length, insert: code },
      });
      internalUpdateRef.current = false;
    }
  }, [code]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: setLineHighlightsEffect.of({
        deadLines: deadCodeLines,
        complexityMap: lineComplexityMap,
        activeLine: activeTraceLine,
      }),
    });
  }, [deadCodeLines, lineComplexityMap, activeTraceLine, code]);

  return (
    <div className="gothic-editor-container" data-testid="gothic-code-editor">
      <div className="panel-header-strip">
        <span className="brass-micro-label">DISSECTING SLAB · TS / JS AST PROBE</span>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {deadCodeLines.length > 0 && (
            <span className="tone-necrotic" style={{ fontFamily: 'var(--font-mono)', fontSize: '0.66rem' }}>
              {deadCodeLines.length} Dead Lines
            </span>
          )}
          <button
            type="button"
            className="micro-tab"
            onClick={onResetSpecimen}
            title="Restore Original Specimen Source"
          >
            RESET
          </button>
        </div>
      </div>

      <div ref={hostRef} className="cm-mount-box" />

      {syntaxError && (
        <div className="syntax-rupture-banner" role="alert" data-testid="syntax-error-banner">
          <strong>
            Syntax Pathology (Line {syntaxError.line}, Col {syntaxError.column}):
          </strong>{' '}
          {syntaxError.message}
        </div>
      )}
    </div>
  );
};
