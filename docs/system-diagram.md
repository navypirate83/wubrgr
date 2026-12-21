# WUBRG'r system diagram

## Where each part runs

```mermaid
flowchart LR
  subgraph devices["Your devices"]
    web["Web browser"]
    phone["Android app"]
  end
  github["GitHub: the code<br/>navypirate83/wubrgr"]
  pages["GitHub Pages<br/>the website<br/>wubrgr.navypirate83.com"]
  render["Render<br/>Express server<br/>api.navypirate83.com"]
  neon[("Neon PostgreSQL<br/>database")]
  r2[("Cloudflare R2<br/>scanner photos and AI files")]
  eas["Expo build service (EAS)"]
  cf["Cloudflare<br/>domain navypirate83.com"]
  scry["Scryfall<br/>card data"]
  resend["Resend<br/>account emails"]
  uptime["UptimeRobot"]
  watcher["GitHub Actions<br/>server health watcher"]
  chat["Chat assistants<br/>(Claude)"]
  spell["Commander Spellbook<br/>combo lookups"]
  cfai["Cloudflare Workers AI<br/>Help search and answers"]
  google["Google<br/>sign-in"]
  decksites["Archidekt and Moxfield<br/>deck import"]

  github -- "push to main: GitHub Actions builds and publishes" --> pages
  github -- "server/ folder, built by Render" --> render
  github -. "app code" .-> eas
  eas -. "installer (APK)" .-> phone
  web -- "loads the website (HTTPS)" --> pages
  web -- "data (HTTPS + JSON)" --> render
  phone -- "data (HTTPS + JSON)" --> render
  render -- "reads and saves" --> neon
  render -- "photos and AI files" --> r2
  render --> scry
  render --> resend
  uptime -- "checks it is up" --> render
  watcher -- "every 15 minutes (deep check every 6 hours)" --> render
  chat -- "sign-in (OAuth) and the chat door, /mcp (HTTPS)" --> render
  render --> spell
  render --> cfai
  render --> google
  render --> decksites
  web -. "when logged out" .-> scry
  phone -. "when logged out" .-> scry
  cf -. "wubrgr." .-> pages
  cf -. "api." .-> render
```

| Part | Where it runs | Address |
|---|---|---|
| Website | GitHub Pages | https://wubrgr.navypirate83.com |
| Server | Render | https://api.navypirate83.com |
| Database | Neon (PostgreSQL) | only the server connects to it |
| Scanner photos and AI files | Cloudflare R2 (private buckets) | only the server connects to it; each photo's record is in Postgres |
| Domain names | Cloudflare | navypirate83.com |
| Android app | installed on the phone | built with Expo's build service |
| Chat door | the same server (Render) | https://api.navypirate83.com/mcp, for chat assistants that a person has connected |
| Health watcher | GitHub Actions | checks the server every 15 minutes, and the database, Scryfall and file storage every 6 hours |

## How a chat assistant is allowed in

The assistant never sees a password. The person says yes on the website's own Connect page, and the assistant gets tokens
that open only the chat door (not the rest of the API).

```mermaid
flowchart LR
  chat["Chat assistant"] -- "1. introduces itself: POST /oauth/register" --> api["Server (Render)"]
  chat -- "2. sends the person to GET /oauth/authorize" --> api
  api -- "3. passes them on to the Connect page" --> site["Website: Connect page"]
  site -- "4. person signed in says yes: POST /oauth/consent" --> api
  api -- "5. one-time code, back to the assistant" --> chat
  chat -- "6. swaps it for tokens: POST /oauth/token" --> api
  chat -- "7. asks with a token: POST /mcp" --> door["Chat door:<br/>look, or change a switched-on deck"]
  door -- "every request leaves a line" --> log[("chat_audit_log")]
```

## What happens on a signed-in request

```mermaid
flowchart LR
  app["App or website"] --> checks["CORS and security headers"] --> limit["Rate limit"] --> auth["Check the login token"] --> route["Route: check the input,<br/>filter by owner"] --> db[("Postgres")]
```

Secrets (the database address, the file storage keys, the token signing key and the email key) are settings on Render.
They are not in the code. The Google Drive backup is in the code but switched off for now.
