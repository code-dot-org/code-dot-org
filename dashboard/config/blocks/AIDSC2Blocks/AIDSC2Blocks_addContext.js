// AIDSC2Blocks: add context. Uses the prompt-layer code in
// AIDSC2Blocks_setPersona. The same label replaces its old value.
function addContext(label, value) {
  var layers = AIDSC2_layers;
  var key = AIDSC2_text(label);
  var i = layers.contextLabels.indexOf(key);
  if (i < 0) {
    layers.contextLabels.push(key);
    layers.contextValues.push(AIDSC2_text(value));
  } else {
    layers.contextValues[i] = AIDSC2_text(value);
  }
  AIDSC2_updateSystemPrompt();
}
