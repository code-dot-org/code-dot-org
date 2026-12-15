// AIDSC2Blocks: [sprite] say AI answer to [ ]. Asks the AI and shows the
// answer in the sprite's speech bubble for 8 seconds when it arrives: no variable and no
// "when answered" event. The blocks below it don't wait.
// It goes through ask AI, so the prompt layers and memory apply.
// One question at a time per sprite, like ask AI's one per variable.
function sayAiAnswer(sprite, promptText) {
  askAI(promptText, 'AIDSC2_say_' + JSON.stringify(sprite), function (answer) {
    spriteSayTime(sprite, answer, 8);
  });
}