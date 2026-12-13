import { useEffect, useRef } from 'react';
import { EditorState } from '@codemirror/state';
import {
  EditorView,
  keymap,
  lineNumbers,
  highlightActiveLine,
  highlightActiveLineGutter,
} from '@codemirror/view';
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import { python } from '@codemirror/lang-python';
import {
  autocompletion,
  completionKeymap,
  type CompletionContext,
} from '@codemirror/autocomplete';
import {
  HighlightStyle,
  indentOnInput,
  syntaxHighlighting,
} from '@codemirror/language';
import { tags } from '@lezer/highlight';

const PYTHON_DL_COMPLETIONS = [
  { label: 'import numpy as np', type: 'keyword', detail: 'NumPy import' },
  { label: 'np.array', type: 'function', apply: 'np.array()', detail: 'Create array' },
  { label: 'np.zeros', type: 'function', apply: 'np.zeros(())', detail: 'Zero tensor' },
  { label: 'np.ones', type: 'function', apply: 'np.ones(())', detail: 'Ones tensor' },
  { label: 'np.random.randn', type: 'function', apply: 'np.random.randn()', detail: 'Normal noise' },
  { label: 'np.maximum', type: 'function', apply: 'np.maximum(0, )', detail: 'Elementwise max (ReLU)' },
  { label: 'np.exp', type: 'function', apply: 'np.exp()', detail: 'Exponential' },
  { label: 'np.sum', type: 'function', apply: 'np.sum(, axis=-1, keepdims=True)', detail: 'Sum along axis' },
  { label: 'np.mean', type: 'function', apply: 'np.mean(, axis=0)', detail: 'Mean' },
  { label: 'np.std', type: 'function', apply: 'np.std(, axis=0)', detail: 'Std dev' },
  { label: 'np.dot', type: 'function', apply: 'np.dot(, )', detail: 'Dot product' },
  { label: 'np.linalg.norm', type: 'function', apply: 'np.linalg.norm()', detail: 'Vector/matrix norm' },
  { label: 'np.clip', type: 'function', apply: 'np.clip(, -127, 127)', detail: 'Clamp values' },
  { label: 'np.round', type: 'function', apply: 'np.round(, 4)', detail: 'Round values' },
  { label: 'reshape', type: 'method', apply: 'reshape()', detail: 'Reshape tensor' },
  { label: 'transpose', type: 'method', apply: 'transpose()', detail: 'Permute axes' },
  { label: 'def ', type: 'keyword', detail: 'Function definition' },
  { label: 'return ', type: 'keyword', detail: 'Return value' },
  { label: 'print', type: 'function', apply: 'print()', detail: 'Print to stdout' },
  { label: 'enumerate', type: 'function', apply: 'enumerate()', detail: 'Index & item' },
  { label: 'range', type: 'function', apply: 'range()', detail: 'Integer range' },
  { label: 'zip', type: 'function', apply: 'zip(, )', detail: 'Pair iterables' },
];

function dlPythonCompletionSource(context: CompletionContext) {
  const word = context.matchBefore(/[\w.]+/);
  if (!word || (word.from === word.to && !context.explicit)) return null;
  return {
    from: word.from,
    options: PYTHON_DL_COMPLETIONS,
    validFor: /^[\w.]*$/,
  };
}

const neuralEditorialTheme = EditorView.theme({
  '&': {
    backgroundColor: 'var(--bg-subtle)',
    color: 'var(--text-primary)',
    fontSize: '13.5px',
    fontFamily: 'var(--font-mono)',
    fontVariantNumeric: 'tabular-nums',
  },
  '.cm-content': {
    caretColor: 'var(--accent-primary)',
    padding: '10px 0',
    minHeight: '180px',
  },
  '.cm-gutters': {
    backgroundColor: 'var(--bg-muted)',
    color: 'var(--text-muted)',
    borderRight: '1px solid var(--border-subtle)',
    userSelect: 'none',
  },
  '.cm-activeLineGutter': {
    backgroundColor: 'var(--bg-hover)',
    color: 'var(--text-primary)',
  },
  '.cm-activeLine': {
    backgroundColor: 'var(--accent-primary-soft)',
  },
  '.cm-selectionBackground, ::selection': {
    backgroundColor: 'var(--accent-primary-border) !important',
  },
  '.cm-cursor': {
    borderLeftColor: 'var(--text-primary)',
    borderLeftWidth: '2px',
  },
  '&.cm-focused': {
    outline: 'none',
  },
  '.cm-scroller': {
    overflow: 'auto',
    lineHeight: '1.6',
  },
});

const neuralEditorialHighlightStyle = HighlightStyle.define([
  { tag: [tags.keyword, tags.controlKeyword, tags.operatorKeyword], color: 'var(--code-keyword)', fontWeight: '500' },
  { tag: [tags.function(tags.variableName), tags.function(tags.propertyName)], color: 'var(--code-fn)' },
  { tag: [tags.definition(tags.variableName), tags.className], color: 'var(--text-primary)', fontWeight: '600' },
  { tag: [tags.string, tags.special(tags.string)], color: 'var(--code-string)' },
  { tag: [tags.number, tags.bool, tags.null], color: 'var(--code-number)' },
  { tag: tags.comment, color: 'var(--code-comment)', fontStyle: 'italic' },
  { tag: [tags.operator, tags.punctuation], color: 'var(--text-secondary)' },
  { tag: tags.variableName, color: 'var(--text-primary)' },
]);

const QUICK_KEYS: Array<{ label: string; insert: string }> = [
  { label: 'Tab', insert: '    ' },
  { label: '(', insert: '(' },
  { label: ')', insert: ')' },
  { label: '[', insert: '[' },
  { label: ']', insert: ']' },
  { label: ':', insert: ':' },
  { label: '=', insert: '=' },
  { label: '_', insert: '_' },
  { label: '.', insert: '.' },
];

interface CodeEditorProps {
  value: string;
  onChange: (next: string) => void;
  minHeight?: number;
  maxHeight?: number;
  readOnly?: boolean;
  showMobileBar?: boolean;
}

export function CodeEditor({
  value,
  onChange,
  minHeight = 200,
  maxHeight = 400,
  readOnly = false,
  showMobileBar = true,
}: CodeEditorProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const viewRef = useRef<EditorView | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  useEffect(() => {
    if (!hostRef.current) return;

    const state = EditorState.create({
      doc: value,
      extensions: [
        lineNumbers(),
        highlightActiveLineGutter(),
        highlightActiveLine(),
        history(),
        indentOnInput(),
        python(),
        autocompletion({ override: [dlPythonCompletionSource] }),
        neuralEditorialTheme,
        syntaxHighlighting(neuralEditorialHighlightStyle),
        keymap.of([indentWithTab, ...completionKeymap, ...defaultKeymap, ...historyKeymap]),
        EditorState.readOnly.of(readOnly),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) {
            onChangeRef.current(update.state.doc.toString());
          }
        }),
      ],
    });

    const view = new EditorView({ state, parent: hostRef.current });
    viewRef.current = view;

    return () => {
      view.destroy();
      viewRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [readOnly]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const current = view.state.doc.toString();
    if (current !== value) {
      view.dispatch({
        changes: { from: 0, to: current.length, insert: value },
      });
    }
  }, [value]);

  const insertToken = (token: string) => {
    const view = viewRef.current;
    if (!view || readOnly) return;
    const { from, to } = view.state.selection.main;
    view.dispatch({
      changes: { from, to, insert: token },
      selection: { anchor: from + token.length },
    });
    view.focus();
  };

  return (
    <div className="overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]">
      <div
        ref={hostRef}
        style={{ minHeight: `${minHeight}px`, maxHeight: `${maxHeight}px` }}
        className="overflow-y-auto"
      />
      {showMobileBar && !readOnly && (
        <div className="flex items-center gap-1.5 overflow-x-auto border-t border-[var(--border-subtle)] bg-[var(--bg-muted)] px-2.5 py-2">
          {QUICK_KEYS.map((item) => (
            <button
              key={item.label}
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => insertToken(item.insert)}
              className="min-h-[32px] min-w-[34px] shrink-0 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-card)] px-2.5 font-mono text-xs font-medium text-[var(--text-primary)] active:scale-95 active:bg-[var(--bg-hover)]"
            >
              {item.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
