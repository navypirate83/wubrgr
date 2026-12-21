/* =====================================================================
   WRITE docs/data-model.md FROM THE TABLE DEFINITIONS
   The page that describes every table is made from server/db/schema.js
   itself, so it can never say something the database doesn't. Only the
   one-line description of each table (below) is written by hand.
   Run it from the server folder after changing the tables:
     node scripts/make-data-model.mjs
   ===================================================================== */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getTableConfig } from 'drizzle-orm/pg-core';
import { ABOUT, plainDefault, plainType, tableFor } from './dataModelInfo.mjs';

const lines = [];
const write = (text = '') => lines.push(text);

write('# WUBRG\'r data model');
write();
write('The server keeps its data in **PostgreSQL** (hosted on Neon), through Drizzle. The table definitions are in `server/db/schema.js`,');
write('and the saved changes that build them are in `server/drizzle/`. This page is written from those definitions by');
write('`server/scripts/make-data-model.mjs`, so it cannot disagree with the database.');
write();
write('Ids are text of 24 letters and digits, made by the database (accounts that came from the old MongoDB keep their old ids).');
write('The scanner\'s training photos and AI model files are NOT in Postgres: they are kept as files in Cloudflare R2 (the photo records are in training_photos).');
write();
write('**Owner** marks the column that says who a row belongs to. Every route filters by the signed-in account, so a person can only read or change their own rows.');
write('`login_tries`, `scryfall_cache`, `oauth_clients` and the AI files have no owner.');
write();
write('**Deleting.** Deleting an account deletes everything that belongs to it, in one step, because every table points at the account with "delete along with it". Deleting a binder, list or deck deletes that container\'s own cards only. Cards in a deck and cards in a binder are separate rows with no link between them, so removing one never touches the other.');
write();
write('## How the tables connect');
write();
write('```mermaid');
write('erDiagram');
write('  users ||--o{ binders : owns');
write('  binders ||--o{ binder_cards : holds');
write('  users ||--o{ lists : owns');
write('  lists ||--o{ list_cards : holds');
write('  users ||--o{ decks : owns');
write('  decks ||--o{ deck_cards : holds');
write('  users ||--o{ prism_sets : owns');
write('  users ||--o| user_settings : "has one"');
write('  users ||--o{ refresh_tokens : "stays signed in"');
write('  users ||--o| password_resets : "reset codes"');
write('  users ||--o| chat_access : "chat editing switches"');
write('  decks ||--o| deck_chat : "chat settings"');
write('  decks ||--o{ deck_chat_changes : "undo history"');
write('  users ||--o{ chat_audit_log : "chat door activity"');
write('  users ||--o{ oauth_grants : "allowed chat apps"');
write('  oauth_clients ||--o{ oauth_grants : "is allowed by"');
write('  oauth_grants ||--o{ oauth_tokens : "its tokens"');
write('  oauth_clients ||--o{ oauth_codes : "sign-in codes"');
write('```');

for (const [tableName, [title, about]] of Object.entries(ABOUT)) {
  const config = getTableConfig(tableFor(tableName));
  write();
  write(`## ${title}`);
  write();
  write(`\`${tableName}\` · ${about}`);
  write();
  write('| Column | Type | Required | Default |');
  write('|---|---|---|---|');
  for (const column of config.columns) {
    const link = config.foreignKeys.find((fk) => fk.reference().columns.some((c) => c.name === column.name));
    const type = link ? `link to ${getTableConfig(link.reference().foreignTable).name}` : plainType(column);
    write(`| ${column.name} | ${type} | ${column.notNull ? 'yes' : 'no'} | ${plainDefault(column)} |`);
  }
  const rules = [
    ...config.checks.map((c) => c.name),
    ...config.indexes.filter((i) => i.config.unique).map((i) => i.config.name),
  ];
  if (rules.length > 0) {
    write();
    write(`Rules the database enforces: ${rules.map((r) => `\`${r}\``).join(', ')}.`);
  }
}

const out = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'docs', 'data-model.md');
fs.writeFileSync(out, `${lines.join('\n')}\n`);
console.log(`Wrote ${out}`);
