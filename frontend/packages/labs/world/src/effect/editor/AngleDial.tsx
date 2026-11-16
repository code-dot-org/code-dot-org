// An angle, to turn: a circle with a hand pointing the way the angle does,
// degrees clockwise from east, as the lab's own dial reads (`AngleInput`). The
// effect editor imports nothing from the rest of the lab, so it has its own.
//
// A slider to a screen reader: arrow keys turn it by one degree, with Shift by
// fifteen, and Home and End go to its ends.

import {useRef, type KeyboardEvent, type PointerEvent} from 'react';

/** How big the dial is drawn, in CSS pixels. */
const SIZE = 36;

export interface AngleDialProps {
  /** Degrees. */
  value: number;
  min: number;
  max: number;
  label: string;
  className?: string;
  onChange: (degrees: number) => void;
}

const within = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

export function AngleDial({
  value,
  min,
  max,
  label,
  className,
  onChange,
}: AngleDialProps) {
  const dial = useRef<SVGSVGElement>(null);
  const radians = (value * Math.PI) / 180;
  const middle = SIZE / 2;
  const reach = middle - 4;

  /** The angle under the pointer, in whole degrees, kept to the dial's range. */
  const pointedAt = (event: PointerEvent<SVGSVGElement>) => {
    const box = dial.current!.getBoundingClientRect();
    const x = event.clientX - box.left - box.width / 2;
    const y = event.clientY - box.top - box.height / 2;
    const degrees = Math.round((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
    return within(degrees, min, max);
  };

  const keys = (event: KeyboardEvent<SVGSVGElement>) => {
    const by = event.shiftKey ? 15 : 1;
    const next =
      event.key === 'ArrowRight' || event.key === 'ArrowUp'
        ? value + by
        : event.key === 'ArrowLeft' || event.key === 'ArrowDown'
          ? value - by
          : event.key === 'Home'
            ? min
            : event.key === 'End'
              ? max
              : undefined;
    if (next !== undefined) {
      event.preventDefault();
      onChange(within(next, min, max));
    }
  };

  return (
    <svg
      ref={dial}
      className={className}
      width={SIZE}
      height={SIZE}
      viewBox={`0 0 ${SIZE} ${SIZE}`}
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={Math.round(value)}
      aria-valuetext={`${Math.round(value)} degrees`}
      onKeyDown={keys}
      onPointerDown={event => {
        event.currentTarget.setPointerCapture(event.pointerId);
        onChange(pointedAt(event));
      }}
      onPointerMove={event => {
        if (event.currentTarget.hasPointerCapture(event.pointerId)) {
          onChange(pointedAt(event));
        }
      }}
    >
      <circle
        cx={middle}
        cy={middle}
        r={middle - 1}
        fill="var(--effect-editor-surface, transparent)"
        stroke="currentColor"
        strokeOpacity={0.5}
      />
      <line
        x1={middle}
        y1={middle}
        x2={middle + Math.cos(radians) * reach}
        y2={middle + Math.sin(radians) * reach}
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
      />
      <circle cx={middle} cy={middle} r={2} fill="currentColor" />
    </svg>
  );
}
