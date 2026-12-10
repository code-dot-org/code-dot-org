import {classHighlighter, highlightTree} from '@lezer/highlight';
import {parser} from '@lezer/javascript';
import React from 'react';

interface HighlightedCodeProps {
  code: string;
}

/**
 * JavaScript with each part the highlighter names (keyword, string, variable
 * name, punctuation and so on) in a span. The span carries tok- class names,
 * such as tok-keyword, for a stylesheet to color.
 */
const HighlightedCode: React.FunctionComponent<HighlightedCodeProps> =
  React.memo(({code}) => {
    const parts: React.ReactNode[] = [];
    let end = 0;
    highlightTree(parser.parse(code), classHighlighter, (from, to, classes) => {
      parts.push(
        code.slice(end, from),
        <span key={from} className={classes}>
          {code.slice(from, to)}
        </span>
      );
      end = to;
    });
    parts.push(code.slice(end));
    return <>{parts}</>;
  });

export default HighlightedCode;
