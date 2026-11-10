// The view in front, kept in the address bar's fragment (specs/SHELL_PLAN.md,
// "The address").
//
// Written with `replaceState`, never pushed: studio owns the page's history,
// and its handler takes any entry carrying a level for a change of level. The
// state already there is kept for the same reason.

import {useEffect, useRef} from 'react';

import type {MultiFileSource} from '@code-dot-org/core/api';

import {routeOf, trailOf} from './route';
import type {Trail} from './trail';

const write = (route: string) => {
  const url = new URL(window.location.href);
  url.hash = route;
  if (url.href !== window.location.href) {
    window.history.replaceState(window.history.state, '', url);
  }
};

/**
 * Keeps the fragment naming `trail`; and opens the trail the fragment names
 * when the project is first in front or replaced (`epoch`), or when the
 * fragment is changed by hand. `visit` opens a trail; `leaving` says whether
 * the view it replaces is a page Back should return to.
 */
export function useAddress(
  trail: Trail,
  source: MultiFileSource,
  epoch: number,
  visit: (trail: Trail, leaving: boolean) => void,
) {
  const sourceRef = useRef(source);
  sourceRef.current = source;
  const visitRef = useRef(visit);
  visitRef.current = visit;
  const trailRef = useRef(trail);
  trailRef.current = trail;
  // The trail in front when the fragment was read, which has not yet given
  // way to the one it named: writing it would overwrite the name.
  const outgoing = useRef<Trail | null>(null);

  useEffect(() => {
    const named = trailOf(window.location.hash, sourceRef.current);
    if (named) {
      outgoing.current = trailRef.current;
      visitRef.current(named, false);
    }
  }, [epoch]);

  useEffect(() => {
    const changed = () => {
      const named = trailOf(window.location.hash, sourceRef.current);
      if (named) {
        outgoing.current = trailRef.current;
        visitRef.current(named, true);
      }
    };
    window.addEventListener('hashchange', changed);
    return () => window.removeEventListener('hashchange', changed);
  }, []);

  const route = routeOf(trail, source);
  useEffect(() => {
    if (trailRef.current === outgoing.current) {
      return;
    }
    outgoing.current = null;
    write(route);
  }, [route]);
  useEffect(() => () => write(''), []);
}
