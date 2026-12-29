/* =====================================================================
   THE GATEKEEPER PAGE'S HELPERS (plain TypeScript, no React)
   What the server sends about the photo Gatekeeper, and the small jobs the
   page does with it: counting verdicts, filtering, and writing a card's
   name in words.
   ===================================================================== */

export type Verdict = 'right' | 'wrong' | 'unsure' | 'none';
export type Fix = { status: 'proposed' | 'confirmed' | 'gave up'; name: string; set: string; number: string; lang: string };
export type GateItem = { n: number; verdict: Verdict; reason: string; fix?: Fix };
export type GateRun = { name: string; ranAt: string; ok: boolean; problems: string[]; items: GateItem[]; approved: boolean; streak: number };
export type GateSummary = { latest: GateRun | null; lastGood: GateRun | null; waiting: number; lastHeard: string | null };

// The filter chips, in the order shown. "To check" is everything that is not plainly right.
export const GATE_FILTERS = [
  { id: 'check', label: 'To check' },
  { id: 'wrong', label: 'Wrong' },
  { id: 'unsure', label: 'Unsure' },
  { id: 'right', label: 'Right' },
] as const;
export type GateFilter = (typeof GATE_FILTERS)[number]['id'];

// The word shown on each line ("none" means the run ended before judging that photo)
export const VERDICT_LABEL: Record<Verdict, string> = { right: 'Right', wrong: 'Wrong', unsure: 'Unsure', none: 'Not judged' };

// The lines one chip leaves showing
export function visibleItems(items: GateItem[], filter: GateFilter): GateItem[] {
  return items.filter((item) => (filter === 'check' ? item.verdict !== 'right' : item.verdict === filter));
}

// How many photos got each result, and how many real cards were found out of those looked for
export function gateCounts(items: GateItem[]) {
  const count = (verdict: Verdict) => items.filter((item) => item.verdict === verdict).length;
  return {
    right: count('right'),
    wrong: count('wrong'),
    unsure: count('unsure'),
    found: items.filter((item) => item.fix?.status === 'confirmed').length,
    looked: items.filter((item) => item.fix).length,
  };
}

// The line about the real card: its name, set, number and language, or that it couldn't be worked out
export function fixText(fix: Fix): string {
  if (fix.status === 'gave up') return "The real card couldn't be worked out.";
  const language = fix.lang === 'en' ? 'English' : fix.lang === 'ja' ? 'Japanese' : fix.lang.toUpperCase();
  const card = `${fix.name}, ${fix.set.toUpperCase()} ${fix.number}, ${language}`;
  return fix.status === 'confirmed' ? `Real card: ${card}` : `Possibly: ${card}`;
}
