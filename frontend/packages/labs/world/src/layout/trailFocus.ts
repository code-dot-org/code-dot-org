// FOCUS FOLLOWS WHAT OPENS. Whatever opened a page — Open, an Edit, a New, a
// step back along the trail, a mode or a screen chosen — was in the page that
// went, and focus would be left on nothing. It goes to where the new page
// says where it is: the breadcrumb's last step, or on a mode's own page,
// which has no breadcrumb, the page's name in its header (`data-trail-home`).
// Not on the first page, which nobody opened.

import {useEffect, useRef} from 'react';

import type {Trail} from './trail';

/** How long the page has to draw what focus goes to, in frames. */
const PATIENCE = 30;

export function useTrailFocus(trail: Trail): void {
  const tip = trail.at(-1);
  const key = tip ? `${trail.length}:${JSON.stringify(tip)}` : '';
  const onTop = trail.length === 1;
  const seen = useRef(key);
  useEffect(() => {
    if (seen.current === key) {
      return;
    }
    seen.current = key;
    let frame = 0;
    let waiting = 0;
    const land = () => {
      const target = document.querySelector<HTMLElement>(
        onTop
          ? '[data-trail-home]'
          : 'nav[aria-label="Breadcrumb"] [aria-current="page"]',
      );
      if (target) {
        target.focus();
      } else if (frame++ < PATIENCE) {
        waiting = requestAnimationFrame(land);
      }
    };
    land();
    return () => cancelAnimationFrame(waiting);
  }, [key, onTop]);
}
