// How the viewer wants the gamepad: hidden, or a D-pad or a joystick on
// either side. The viewer's own, kept in this browser where it can be.

export type GamepadChoice =
  | 'hidden'
  | 'dpad-left'
  | 'dpad-right'
  | 'stick-left'
  | 'stick-right';

export const GAMEPAD_CHOICES: ReadonlyArray<{
  value: GamepadChoice;
  label: string;
}> = [
  {value: 'dpad-left', label: 'D-pad on the left'},
  {value: 'dpad-right', label: 'D-pad on the right'},
  {value: 'stick-left', label: 'Joystick on the left'},
  {value: 'stick-right', label: 'Joystick on the right'},
  {value: 'hidden', label: 'Hide the gamepad'},
];

const KEY = 'worldLab.gamepad.layout';

export const readGamepadChoice = (): GamepadChoice => {
  try {
    const held = window.localStorage.getItem(KEY);
    return GAMEPAD_CHOICES.some(one => one.value === held)
      ? (held as GamepadChoice)
      : 'dpad-left';
  } catch {
    return 'dpad-left';
  }
};

export const writeGamepadChoice = (choice: GamepadChoice): void => {
  try {
    window.localStorage.setItem(KEY, choice);
  } catch {
    // Kept for this visit only.
  }
};
