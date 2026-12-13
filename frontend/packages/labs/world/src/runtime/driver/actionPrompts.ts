// When the game shows the action key over what pressing it would act on
// (specs/ACTION_PROMPTS.md): after the one who would press it has stood still
// for a moment, fading in, and gone the frame the offer is.

/** The Input rule's settings the driver reads, by id: a wrong one is silent. */
export const INPUT_SETTINGS = {
  rule: 'Input',
  actionKey: 'action_key',
  showsPrompts: 'shows_button_prompts',
} as const;

/** Seconds of standing still before a prompt appears. */
export const PROMPT_DELAY = 1;
/** Seconds a prompt takes to fade in. */
export const PROMPT_FADE = 0.25;
/** World units a body may drift in a frame and still be standing still. */
export const STILL_TOLERANCE = 0.5;

/** One offer, with where its presser is this frame. */
export interface PromptOffer<A> {
  by: A;
  on: A;
  x: number;
  y: number;
}

/**
 * Keeps the time each presser has stood still and each prompt's opacity.
 *
 * A prompt once shown stays while its offer does, however its presser moves:
 * the delay is to keep a prompt from flickering over a pad walked across, not
 * to hide one from a player shuffling on a lever.
 */
export function actionPromptTimer<A>() {
  const still = new Map<A, {x: number; y: number; seconds: number}>();
  const shown = new Map<A, number>();
  return {
    /** The prompts to draw this frame, by what each is over, and how solid. */
    update(offers: readonly PromptOffer<A>[], delta: number): Map<A, number> {
      const pressers = new Set(offers.map(offer => offer.by));
      for (const by of [...still.keys()]) {
        if (!pressers.has(by)) {
          still.delete(by);
        }
      }
      for (const offer of offers) {
        const before = still.get(offer.by);
        const moved =
          !before ||
          Math.abs(offer.x - before.x) > STILL_TOLERANCE ||
          Math.abs(offer.y - before.y) > STILL_TOLERANCE;
        still.set(offer.by, {
          x: offer.x,
          y: offer.y,
          seconds: moved ? 0 : before.seconds + delta,
        });
      }
      const next = new Map<A, number>();
      for (const offer of offers) {
        const opacity = shown.get(offer.on);
        const ready = (still.get(offer.by)?.seconds ?? 0) >= PROMPT_DELAY;
        if (opacity !== undefined || ready) {
          next.set(
            offer.on,
            Math.max(
              next.get(offer.on) ?? 0,
              Math.min(1, (opacity ?? 0) + delta / PROMPT_FADE),
            ),
          );
        }
      }
      shown.clear();
      next.forEach((opacity, on) => shown.set(on, opacity));
      return next;
    },
  };
}
