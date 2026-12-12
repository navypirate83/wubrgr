# Break and recover: what happened, in plain words

**In one sentence:** On my own computer (not the live site) I gave the server a database address that doesn't exist, so it refused to start; if that had happened on the live site, a user would have found the app unable to load or save anything until the right address was put back, and it came straight back as soon as it was.

## The three steps, with the log lines that show them

1. **Healthy start.** The server connected to its database (`db_connected`) and began listening for requests (`server_listening`).
2. **The break.** In the terminal, `DATABASE_URL` was set to a fake address. The server logged `db_connect_failed` (with the reason) and stopped with exit code 1, so it never began listening.
3. **The recovery.** The fake setting was removed (`Remove-Item Env:DATABASE_URL`). The server started again: `db_connected`, then `server_listening`.

## What this was and wasn't

- The break was done **only on the development computer**, never on the live site, so no real user was affected.
- The live server doesn't carry on half-working when the database is unreachable. It stops with a clear log line, so the problem is easy to see and nothing is saved wrongly.
