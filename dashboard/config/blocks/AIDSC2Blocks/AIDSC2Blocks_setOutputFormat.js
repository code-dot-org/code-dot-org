// AIDSC2Blocks: set output format. Uses the prompt-layer code in
// AIDSC2Blocks_setPersona. The last one wins.
function setOutputFormat(text) {
  AIDSC2_layers.format = AIDSC2_text(text);
  AIDSC2_updateSystemPrompt();
}
