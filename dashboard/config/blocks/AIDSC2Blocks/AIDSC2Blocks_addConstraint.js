// AIDSC2Blocks: add constraint. Uses the prompt-layer code in
// AIDSC2Blocks_setPersona. Each rule is added once.
function addConstraint(text) {
  var rule = AIDSC2_text(text);
  if (rule && AIDSC2_layers.constraints.indexOf(rule) < 0) {
    AIDSC2_layers.constraints.push(rule);
  }
  AIDSC2_updateSystemPrompt();
}
