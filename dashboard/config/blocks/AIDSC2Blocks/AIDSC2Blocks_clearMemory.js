// AIDSC2Blocks: clear memory. Uses the memory code in
// AIDSC2Blocks_turnOnMemory. Forgets every saved message, so the next
// ask AI starts a fresh chat. Memory stays on with the same number of
// messages; to turn it off, use turn on memory: keep last 0 messages.
// Prompt layers (persona, context, format, constraints) don't change.
function clearMemory() {
  AIDSC2_memory.messages = [];
}