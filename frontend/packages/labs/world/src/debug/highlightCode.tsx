// JavaScript as runs of text, each marked with what it is.
//
// The code in the panel is read and never edited, so it is a `<pre>` of
// spans rather than an editor: CodeMirror's JavaScript grammar parses it, and
// Lezer's class highlighter names each token (`tok-keyword`, `tok-string`),
// which the panel's sheet colours in light and dark.

import {javascriptLanguage} from '@codemirror/lang-javascript';
import {classHighlighter, highlightCode} from '@lezer/highlight';
import type {ReactNode} from 'react';

/** The code as React nodes: a span per highlighted run, text between. */
export function highlightJavaScript(code: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  highlightCode(
    code,
    javascriptLanguage.parser.parse(code),
    classHighlighter,
    (text, classes) => {
      nodes.push(
        classes ? (
          <span key={nodes.length} className={classes}>
            {text}
          </span>
        ) : (
          text
        ),
      );
    },
    () => nodes.push('\n'),
  );
  return nodes;
}
