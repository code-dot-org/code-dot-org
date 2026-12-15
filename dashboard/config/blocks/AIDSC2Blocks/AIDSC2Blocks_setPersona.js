// AIDSC2Blocks prompt layers. Shared by setPersona, addContext,
// setOutputFormat and addConstraint (keep this block in the pool).
// Joins the system prompt in this order:
//   <set system prompt text>
//   PERSONA: ...              set: the last one wins
//   CONTEXT: <label> <value>  add: the same label replaces its old value
//   FORMAT: ...               set: the last one wins
//   CONSTRAINT: ...           add: one line each, no duplicates
// `set system prompt` is rerouted here so it becomes the top line instead of
// replacing the layers. Resets on every run, like the lab's system prompt.
var AIDSC2_layers = {
  systemPrompt: '',
  persona: '',
  contextLabels: [],
  contextValues: [],
  format: '',
  constraints: []
};
var AIDSC2_labSetSystemPrompt = setSystemPrompt;
function AIDSC2_text(value) {
  return value === undefined || value === null ? '' : String(value);
}
function AIDSC2_updateSystemPrompt() {
  var layers = AIDSC2_layers;
  var lines = [];
  var i;
  if (layers.systemPrompt) {
    lines.push(layers.systemPrompt);
  }
  if (layers.persona) {
    lines.push('PERSONA: ' + layers.persona);
  }
  for (i = 0; i < layers.contextLabels.length; i++) {
    lines.push(('CONTEXT: ' + layers.contextLabels[i] + ' ' + layers.contextValues[i]).trim());
  }
  if (layers.format) {
    lines.push('FORMAT: ' + layers.format);
  }
  for (i = 0; i < layers.constraints.length; i++) {
    lines.push('CONSTRAINT: ' + layers.constraints[i]);
  }
  AIDSC2_labSetSystemPrompt(lines.join('\n'));
}
setSystemPrompt = function (text) {
  AIDSC2_layers.systemPrompt = AIDSC2_text(text);
  AIDSC2_updateSystemPrompt();
};
function setPersona(text) {
  AIDSC2_layers.persona = AIDSC2_text(text);
  AIDSC2_updateSystemPrompt();
}
