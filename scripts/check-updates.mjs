/* =====================================================================
   CHECK THAT THE WHOLE SITE IS UP TO DATE
   Looks at the website/phone app (this folder) and the server (server/)
   and reports, in plain words:
     1. SECURITY WARNINGS (npm audit): how many, how bad, and which package.
     2. NEWER VERSIONS of the things the project uses. It only counts
        STABLE releases (npm's "latest"), never beta or release-candidate
        ones, so a half-finished version is never suggested.
     3. THE WATCH LIST below: things we are waiting on, like a stable
        drizzle-kit that no longer has a known warning.
   It changes nothing. It only reads, and writes its answer to
   scripts/updates/status.json (kept on this computer, not in git) so a
   later check can say what is NEW since the last time.
   Run it from the project folder:  node scripts/check-updates.mjs
   ===================================================================== */

import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, '..');
const places = [{ name: 'app (website + phone)', dir: root }, { name: 'server', dir: path.join(root, 'server') }];

/* ---------- THINGS WE ARE WAITING ON ----------
   "package": the npm package. "waitingFor": what would make this worth acting on.
   "done": a test run on that package's newest stable version (its details from npm); true means "it has happened". */
const WATCH = [
  {
    package: 'drizzle-kit',
    waitingFor: 'a stable version that no longer depends on @esbuild-kit (this clears 4 moderate warnings, which today can only be fixed by an unfinished beta)',
    done: (info) => !Object.keys(info.dependencies ?? {}).some((name) => name.startsWith('@esbuild-kit')),
  },
  {
    package: 'expo',
    waitingFor: 'a stable Expo SDK 59 (it unlocks the newer React 19.3.1, reanimated 4.8, gesture-handler 3.5, screens 4.31, worklets 0.14 and AsyncStorage 3 that are held back today because SDK 58 pins exact versions; AsyncStorage 3 changes how everything saved on the phone is stored, so try it with real data in the build)',
    done: (info) => Number(String(info.version).split('.')[0]) >= 59,
  },
];

// Run a command and give back its text, even when it "fails" (npm audit and npm outdated exit with 1 when they find something)
function run(command, cwd) {
  try {
    return execSync(command, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 50 * 1024 * 1024, timeout: 180000 });
  } catch (err) {
    return err.stdout?.toString() ?? '';
  }
}
const json = (text, fallback) => { try { return JSON.parse(text); } catch { return fallback; } };

const report = { checkedAt: new Date().toISOString(), places: {}, watch: [] };

for (const place of places) {
  const audit = json(run('npm audit --json', place.dir), {});
  const counts = audit.metadata?.vulnerabilities ?? {};
  const named = Object.values(audit.vulnerabilities ?? {}).map((v) => ({ package: v.name, severity: v.severity, fixAvailable: v.fixAvailable === true || (typeof v.fixAvailable === 'object' && v.fixAvailable?.isSemVerMajor !== true) }));
  const outdated = json(run('npm outdated --json', place.dir), {});
  const newer = Object.entries(outdated)
    // (a package that is only "outdated" because its newest stable version is the one already installed is not listed by npm)
    .filter(([, v]) => v.latest && v.current && v.latest !== v.current)
    .map(([name, v]) => ({ package: name, current: v.current, wanted: v.wanted, latest: v.latest, major: String(v.latest).split('.')[0] !== String(v.current).split('.')[0] }));
  report.places[place.name] = { audit: { critical: counts.critical ?? 0, high: counts.high ?? 0, moderate: counts.moderate ?? 0, low: counts.low ?? 0, packages: named }, newer };
}

for (const item of WATCH) {
  const info = json(run(`npm view ${item.package}@latest --json`, root), {});
  report.watch.push({ package: item.package, latestStable: info.version ?? 'unknown', waitingFor: item.waitingFor, happened: info.version ? item.done(info) : false });
}

// What was new since the last check
const statusFile = path.join(here, 'updates', 'status.json');
let before = null;
try { before = JSON.parse(fs.readFileSync(statusFile, 'utf8')); } catch { /* the first check */ }
fs.mkdirSync(path.dirname(statusFile), { recursive: true });
fs.writeFileSync(statusFile, JSON.stringify(report, null, 2));

/* ---------- SAY IT IN PLAIN WORDS ---------- */
const lines = [];
const say = (text = '') => lines.push(text);
let needsAttention = false;
for (const [name, p] of Object.entries(report.places)) {
  say(`== ${name}`);
  const a = p.audit;
  say(`   Security warnings: ${a.critical} critical, ${a.high} high, ${a.moderate} moderate, ${a.low} low`);
  if (a.critical + a.high > 0) needsAttention = true;
  for (const v of a.packages.filter((x) => ['critical', 'high'].includes(x.severity))) say(`     ${v.severity.toUpperCase()}: ${v.package} (${v.fixAvailable ? 'a fix is available' : 'no easy fix yet'})`);
  const small = p.newer.filter((n) => !n.major);
  const big = p.newer.filter((n) => n.major);
  say(`   Newer stable versions: ${small.length} small, ${big.length} big (a new first number, which can change how things work)`);
  for (const n of big) say(`     big: ${n.package} ${n.current} -> ${n.latest}`);
  if (small.length > 0) say(`     small: ${small.slice(0, 12).map((n) => `${n.package} ${n.current} -> ${n.latest}`).join(', ')}${small.length > 12 ? `, and ${small.length - 12} more` : ''}`);
}
say('== On the watch list');
for (const w of report.watch) {
  say(`   ${w.package}: newest stable is ${w.latestStable}. ${w.happened ? 'IT HAS HAPPENED: ' : 'Still waiting for: '}${w.waitingFor}`);
  if (w.happened) needsAttention = true;
}
if (before) {
  const wasHappened = new Set(before.watch.filter((w) => w.happened).map((w) => w.package));
  const fresh = report.watch.filter((w) => w.happened && !wasHappened.has(w.package));
  if (fresh.length > 0) say(`\nNEW since the last check: ${fresh.map((w) => w.package).join(', ')}`);
} else {
  say('\n(This is the first check, so there is nothing to compare with yet.)');
}
say(needsAttention ? '\nSomething needs a look.' : '\nNothing urgent.');
console.log(lines.join('\n'));
