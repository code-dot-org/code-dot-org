# Routes

BUILT (2026-12-15). Waypoints placed in the scene, walked in order.

## The rule

`Routes` holds one trait, **Follows a Route**:

- `path`: a list of points, each an offset from where the actor is placed.
  The actor's own spot is the start and is never one of them. The
  declaration carries a `path` mark naming the trait's `goes round`
  property, which is how the scene editor knows to draw it.
- `route speed`: tiles a second, with the words slow, medium and fast.
- `goes round`: at the last point, carry on to the start instead of
  walking back the way it came.
- `start`, `started`, `toward` and `route heading` are read-only state.

It sets velocity in `decide`, as Patrol does, so walls and riders treat it
like anything that moves. A point within this frame's travel is reached:
the actor is put exactly on it and turned toward the next.

A route with no points stands still. The abilities never write one.

## Abilities

- **Walks back and forth** (`patrols`): out along the points and back.
- **Walks a loop** (`walks-a-loop`): on from the last point to the start.

Both wear the same trait and differ by `goes round`, so giving one takes
the other's place and keeps the points. Each writes one point three tiles
right if the actor has none. The timed Patrol rule stays for the full lab.

## The scene editor

For the selected placement only:

- a thick line from the actor through its points, closed back to it for a
  loop with more than one point;
- a square on each point, dragged and snapped to the grid like an actor
  (Alt frees it), stored relative to the actor so it moves with it;
- a double-click on the line adds a point there, on the closing leg of a
  loop as the last point;
- a selected point has a remove button beside it, and Delete removes it.
  The last point cannot be removed.

Keys: P takes the next point in hand; Shift and an arrow moves it a tile;
Insert or + adds one a tile past it; Delete removes it; Escape lets go. The
canvas's spoken name says so while a route is selected.

The full lab's inspector lists the points as x and y rows, with Add a point
and Remove.

The route is per placement: dragging one bat's points leaves the other bats
on the kind's route.

## OPEN

- Turn-based routes, a square a step on each turn, as their own rule.
- The route is not drawn while the game runs.
