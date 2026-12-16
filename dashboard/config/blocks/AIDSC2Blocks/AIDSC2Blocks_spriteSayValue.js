// AIDSC2Blocks: [sprite] say [ ] that takes a variable. Calls the same lab
// command as the GamelabJr pool's plain say (spriteSay), but SPEECH is a
// value input, as in say ... for ... seconds, so a variable like aiAnswer
// plugs in. The bubble lasts as long as plain say's.
function spriteSayValue(sprite, speech) {
  spriteSay(sprite, speech === undefined || speech === null ? '' : String(speech));
}