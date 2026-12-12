// The way to read the JavaScript a page's blocks become, in that page's own
// header: a screen's or an actor's toolbar, or the breadcrumb's bar over
// anything opened inside one (`showCode`).
//
// An icon with its name in a tooltip, since the toolbars it sits in are one
// line beside the preview. Named "JavaScript" and not "Show Code": the Actor
// Editor's Code toggle shows the blocks, and two controls using that word
// for two different panes is a lab nobody can be told about.

import {IconButton, Tooltip} from '@mui/material';

import FontAwesomeV6Icon from '@code-dot-org/component-library/fontAwesomeV6Icon';

import {useShowCode} from './showCode';

/** The kinds of file authored in blocks, which compile to a module to read. */
export const readsAsJavaScript = (name: string | undefined): boolean =>
  /\.(rule|actor|scene|screen)$/.test(name ?? '');

export const JavaScriptButton = () => {
  const {showing, show, hide} = useShowCode();
  return (
    <Tooltip title={showing ? 'Back to the blocks' : 'Show the JavaScript'}>
      <IconButton
        size="small"
        aria-label="JavaScript"
        aria-pressed={showing}
        onClick={showing ? hide : show}
      >
        <FontAwesomeV6Icon iconName="file-code" iconStyle="solid" />
      </IconButton>
    </Tooltip>
  );
};
