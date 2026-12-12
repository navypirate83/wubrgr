/* =====================================================================
   THE "WRITTEN ANSWERS LEFT TODAY" LINE (plain TypeScript)
   The Help search and the Magic rules search each have a daily limit on
   AI-written answers (the server counts them). This turns the server's
   count into the plain-words line shown under the search box.
   ===================================================================== */

// How many written answers are left today for one search. "sharedUp" is true when everyone's shared limit has
// run out (the person may still have had some of their own).
export type AnswersLeft = { left: number; sharedUp: boolean };

// The line, in plain words. "what" is what still comes back when no answer can be written.
export function leftWords({ left, sharedUp }: AnswersLeft, what: 'rules' | 'sections'): string {
  if (left > 0) return `${left} written ${left === 1 ? 'answer' : 'answers'} left today.`;
  const rest = `You still get the matching ${what}.`;
  return sharedUp ? `Today's shared limit for written answers is used up. ${rest}` : `No written answers left today. ${rest}`;
}
