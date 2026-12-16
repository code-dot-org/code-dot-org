// AIDSC2Blocks: [text] contains [ ]. True if the text has the other text
// in it, exactly as typed: a plain substring check, like JavaScript's
// includes(). Capital letters matter ("Book" doesn't contain "book"), and
// empty text is in every text.
// The rule option for routing typed text: if userMessage contains "book".
function textContains(text, part) {
  var whole = text === undefined || text === null ? '' : String(text);
  var piece = part === undefined || part === null ? '' : String(part);
  return whole.indexOf(piece) >= 0;
}