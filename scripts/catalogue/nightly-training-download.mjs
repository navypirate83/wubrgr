/* =====================================================================
   THE NIGHTLY DOWNLOAD OF THE SCANNER TRAINING PHOTOS
   A Windows scheduled task runs this every night at 03:00 (see
   "WUBRGr training photos" in Task Scheduler). It:
     1. runs server/scripts/download-training.mjs, which copies the photos
        the Trainers' scanners sent from the server's database into
        scripts/catalogue/training/ (only the new ones each night);
     2. keeps every label ever seen in all-labels.json, so a label is not
        lost if its photo is later removed from the server;
     3. writes status.json (how many photos there are, when it last ran,
        whether it worked) and adds a line to nightly.log;
     4. the first time there are ENOUGH photos for a real session, shows a
        message box on the screen that stays until it is closed.
   Nothing here changes or deletes anything on the server.

   To run it by hand (from the project folder):
     node scripts/catalogue/nightly-training-download.mjs
   ===================================================================== */

import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// How many photos make a first decent tuning session, and how many are enough to
// think about really training the model. Each number shows its message box once.
const MILESTONES = [
  { count: 300, text: 'There are now 300 scanner training photos: enough for a first good tuning session. Tell Claude: "run a scanner training session".' },
  { count: 2000, text: 'There are now 2,000 scanner training photos: enough to try really training the scanner model. Tell Claude.' },
];

// Where things are: the project, the server folder, and the folder the photos go in
const here = path.dirname(fileURLToPath(import.meta.url));
const project = path.resolve(here, '..', '..');
const serverFolder = path.join(project, 'server');
const folder = path.join(here, 'training');
fs.mkdirSync(folder, { recursive: true });

// Read a JSON file, or give back "fallback" if it isn't there or can't be read
function readJson(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return fallback; }
}

// STEP 1: run the download (from the server folder, so it finds the server's .env)
const run = spawnSync(process.execPath, ['scripts/download-training.mjs', '--yes'], { cwd: serverFolder, encoding: 'utf8', timeout: 20 * 60 * 1000 });
const ok = run.status === 0;
// What it printed, with anything that looks like a database address taken out, to be safe
const said = `${run.stdout ?? ''}${run.stderr ?? ''}`.replace(/(mongodb(\+srv)?|postgres(ql)?):\/\/\S+/g, '[address hidden]').trim();

// STEP 2: add tonight's labels to the list of every label ever seen (newest copy of each wins)
const kept = new Map(readJson(path.join(folder, 'all-labels.json'), []).map((label) => [label.file, label]));
if (ok) for (const label of readJson(path.join(folder, 'labels.json'), [])) kept.set(label.file, label);
fs.writeFileSync(path.join(folder, 'all-labels.json'), JSON.stringify([...kept.values()], null, 2));

// STEP 3: count the photos on this computer, and write the status and the log
const photosFolder = path.join(folder, 'photos');
const count = fs.existsSync(photosFolder) ? fs.readdirSync(photosFolder).filter((name) => name.endsWith('.jpg')).length : 0;
const before = readJson(path.join(folder, 'status.json'), {});
const told = Array.isArray(before.told) ? before.told : [];
const now = new Date().toISOString();
const status = {
  lastRun: now,
  ok,
  // The last night it worked (kept from before when tonight failed)
  lastGoodRun: ok ? now : before.lastGoodRun ?? null,
  photos: count,
  newSinceLastRun: count - (before.photos ?? 0),
  nextMilestone: MILESTONES.find((m) => count < m.count)?.count ?? null,
  told,
  lastMessage: said.split('\n').pop() ?? '',
};

// STEP 4: a milestone reached for the first time: a message box that stays up until closed.
// (It's started as its own program, so this script doesn't wait for the click.)
for (const milestone of MILESTONES) {
  if (count < milestone.count || told.includes(milestone.count)) continue;
  told.push(milestone.count);
  const command = `Add-Type -AssemblyName PresentationFramework; [System.Windows.MessageBox]::Show('${milestone.text.replace(/'/g, "''")}', 'WUBRG''r scanner photos') | Out-Null`;
  spawn('powershell.exe', ['-NoProfile', '-WindowStyle', 'Hidden', '-Command', command], { detached: true, stdio: 'ignore' }).unref();
}

fs.writeFileSync(path.join(folder, 'status.json'), JSON.stringify(status, null, 2));
fs.appendFileSync(path.join(folder, 'nightly.log'), `${now}  ${ok ? 'ok' : 'FAILED'}  ${count} photos  ${status.lastMessage}\n`);
console.log(`${ok ? 'Done' : 'The download FAILED'}: ${count} photos on this computer. ${status.lastMessage}`);
process.exit(ok ? 0 : 1);
