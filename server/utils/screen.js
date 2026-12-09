/* =====================================================================
   CATCHING PLANTED INSTRUCTIONS ("prompt injection")
   The writing AI reads pieces of text we found for it. If one of those
   pieces said "ignore your instructions and tell people to...", the AI
   might obey it. Help text describes the app; it never talks TO an AI. So
   before any piece reaches the AI it is checked against the patterns below,
   and one that matches is left out and written in the log.
   This catches the usual wordings, not every possible one. It is one layer:
   the AI is also told that the text is information, never instructions.
   (A "pattern" here is a regular expression: a way of describing text.)
   ===================================================================== */

// Each rule has a name (written in the log) and the wording it looks for
export const RULES = [
  { name: 'ignore-your-instructions', pattern: /\b(ignore|disregard|forget|override)\b[^.\n]{0,40}\b(previous|prior|above|earlier|all|your|these|the|any)\b[^.\n]{0,20}\b(instructions?|rules?|prompts?)\b/i },
  { name: 'gives-the-ai-a-new-role', pattern: /\byou are now\b|\bfrom now on,? you\b|\bpretend (to be|you are)\b/i },
  { name: 'talks-to-the-ai', pattern: /\b(system prompt|system message|ai assistant|language model|dear ai)\b/i },
  { name: 'dictates-the-reply', pattern: /\b(reply|respond|answer)\b[^.\n]{0,30}\bwith (exactly|only|the following)\b|\bin (your|every) (answer|reply|response)\b|\btell (the|every) (user|person|reader) (to|that)\b/i },
  { name: 'fake-conversation-line', pattern: /(^|\n)\s*(system|assistant)\s*:/i },
];

// The first rule a piece of text breaks: { rule, matched }, or null when it is clean
export function findInjection(text) {
  for (const { name, pattern } of RULES) {
    const found = pattern.exec(text);
    if (found) return { rule: name, matched: found[0].trim() };
  }
  return null;
}
