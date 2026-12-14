// AIDSC2Blocks memory. Shared by turnOnMemory and sayAiAnswer.
// From turnOnMemory on, each ask AI also sends the last N messages
// (questions and answers), written above the new question:
//   Earlier messages in this chat:
//   User: ...
//   AI: ...
//
//   New message:
//   <the question>
// 0 turns memory off (the default, as the lab works today). The oldest
// messages drop off so the question fits the lab's 1000-character limit.
// ask AI with answer choices is not changed and not saved.
// Resets on every run.
var AIDSC2_memory = {max: 0, messages: []};
var AIDSC2_MAX_MEMORY = 10;
var AIDSC2_MAX_PROMPT = 1000;
var AIDSC2_labAskAI = askAI;
function AIDSC2_memoryText(messages, question) {
  if (!messages.length) {
    return question;
  }
  var lines = [];
  for (var i = 0; i < messages.length; i++) {
    lines.push((messages[i].role === 'user' ? 'User: ' : 'AI: ') + messages[i].content);
  }
  return 'Earlier messages in this chat:\n' + lines.join('\n') +
    '\n\nNew message:\n' + question;
}
function AIDSC2_withMemory(question) {
  var max = AIDSC2_memory.max;
  var messages = max ? AIDSC2_memory.messages.slice(-max) : [];
  while (messages.length &&
      AIDSC2_memoryText(messages, question).length > AIDSC2_MAX_PROMPT) {
    messages = messages.slice(1);
  }
  return AIDSC2_memoryText(messages, question);
}
function AIDSC2_remember(question, answer) {
  if (AIDSC2_memory.max) {
    AIDSC2_memory.messages.push({role: 'user', content: question});
    AIDSC2_memory.messages.push({role: 'ai', content: String(answer)});
  }
}
askAI = function (promptText, variableName, setter) {
  var question = promptText === undefined || promptText === null ? '' : String(promptText);
  AIDSC2_labAskAI(AIDSC2_withMemory(question), variableName, function (answer) {
    AIDSC2_remember(question, answer);
    if (setter) {
      setter(answer);
    }
  });
};
function turnOnMemory(count) {
  var n = Math.round(Number(count) || 0);
  AIDSC2_memory.max = Math.max(0, Math.min(AIDSC2_MAX_MEMORY, n));
}