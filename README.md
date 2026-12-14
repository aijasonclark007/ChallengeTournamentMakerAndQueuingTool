# Challenge Match Day

A web app for running badminton and pickleball events: score matches, run an open-play queue, build a tournament draw and game schedule, take online registrations with an ID check, and share live schedules and standings with players. It runs in a browser, on phones and laptops, with no app to install.

**Live site:** https://challengematchday.com

## What it does

| Tool | What it is for |
|---|---|
| **Scoring** (`u.html`) | Umpire page for one match: live score, serving and receiving, works through a flaky gym connection. |
| **Open Play** (`queue.html`) | Court queue for casual play: players, who is next, who has played, courts. |
| **Tournaments** (`schedule.html`) | Teams, categories and levels, draws, game schedule, knockout rounds, standings, export and print, publish a shared link. |
| **Registrations** (`register.html`, `registrations.html`) | Players sign up and upload an ID. The organizer reviews, approves, and confirms payment. Emails go to players at each step. |
| **Match Control** (`control.html`) | Live view of every court for the helpers running the event: call to court, who is up next, which games are late. |
| **Shared schedule** (`s.html`) | The public page players open: schedule, now playing, standings. A TV mode shows it full screen. |
| **Extras** | Raffle, event checklist, history of saved tournaments, a TV standings board. |

## How it fits together

```mermaid
flowchart LR
  subgraph People["People, in a browser"]
    P["Players"]
    O["Organizer"]
    U["Umpires and helpers"]
  end

  subgraph Vercel["Vercel (static site, no build step)"]
    W["HTML + JavaScript pages"]
  end

  subgraph Supabase["Supabase"]
    A["Auth (sign-in)"]
    D[("Postgres + row-level security")]
    S[("Private storage: ID photos")]
    F1["Edge function: register (public)"]
    F2["Edge function: reg-decide (organizer only)"]
  end

  subgraph Services["Other services"]
    B["Brevo (email)"]
    C["Anthropic Claude (reads IDs, only if the organizer turns it on)"]
  end

  CF["Cloudflare: DNS and email forwarding"]
  GH["GitHub: code, checks, deploys"]
  PH["Player's phone: free ID check (Tesseract.js, Basic mode)"]

  P --> W
  O --> W
  U --> W
  W -- "sign-in, saved tournaments, scores" --> A
  W --> D
  P -- "register" --> F1
  O -- "approve, pay, delete photos" --> F2
  F1 --> D
  F1 --> S
  F2 --> D
  F2 --> S
  F1 -- "optional" --> C
  F1 --> B
  F2 --> B
  P -. "Basic mode" .-> PH
  CF -. "challengematchday.com" .-> W
  GH -- "push to main deploys the site" --> Vercel
  GH -- "Action deploys the functions" --> Supabase
```

**In words.** The site is plain HTML and JavaScript files served by Vercel, with no build step. Everything that needs to be remembered lives in Supabase: sign-in, saved tournaments, published schedules, registrations, and the private ID photos. Two Supabase Edge Functions do the work that cannot run in a browser: `register` (public, because players are not signed in) and `reg-decide` (organizer only). Emails are sent through Brevo. An AI service reads IDs only when the organizer chooses that. Cloudflare holds the DNS records and forwards mail sent to the registration address.

### What happens when someone registers

```mermaid
sequenceDiagram
  participant P as Player
  participant R as register function
  participant DB as Database and storage
  participant AI as ID check
  participant M as Brevo
  participant O as Organizer
  P->>R: names, email, category, ID photo
  R->>R: same email and names in the last 10 minutes? return that entry
  R->>AI: Off: nothing. Basic: the phone's hint. AI: Claude reads the ID
  R->>DB: save the entry, photo in private storage
  R->>M: email the player, email the organizer
  O->>DB: review the entry and the ID photo
  O->>R: approve or reject (reg-decide function)
  R->>M: email the player the result
  P->>R: find my entry, upload payment proof
  O->>R: confirm payment
```

The organizer chooses how IDs are checked, per registration page: **Off** (you look at every photo), **Basic** (the player's own phone checks that the photo is readable and has the typed name, nothing is sent to an AI), or **AI** (Claude reads the ID and flags problems). In every mode a person approves each entry.

## Tech

| Part | What |
|---|---|
| Front end | Plain HTML, CSS and JavaScript (no framework, no build). Each tool is one page. `index.html` is the shell that loads the tools. |
| Hosting | Vercel. Every push to `main` deploys. |
| Database and sign-in | Supabase: Postgres with row-level security, Supabase Auth. |
| Functions | Supabase Edge Functions in TypeScript (Deno): `register` and `reg-decide`, with shared code in `_shared/`. |
| Email | Brevo, sending from a domain authenticated with DKIM and DMARC. Replies go to the organizer's own email. |
| ID reading | Optional: Anthropic Claude vision. Free alternative: Tesseract.js running on the player's phone. |
| Domain | Cloudflare DNS, plus Email Routing so the registration address forwards to a real inbox. |
| Tests | Node and Playwright. GitHub Actions runs them on every pull request. |
| Offline | A small service worker keeps the umpire page usable when the gym wifi drops. |

## Repository layout

```
index.html              the shell: sign-in, sport menu, loads each tool in a frame
schedule.html           Tournaments: draw, schedule, knockout, standings, publish
queue.html              Open Play queue
u.html                  umpire scoring page
control.html            Match Control for helpers
s.html                  public shared schedule viewer (+ TV mode)
register.html           player registration and "find my entry and pay"
registrations.html      organizer: review entries, settings, payments
basic-id-check.js       the free on-phone ID check (Basic mode)
platform.js             talks to Supabase (sign-in, saved data)
platform-config.js      your Supabase URL and public key (safe to publish, see below)
sports/                 badminton and pickleball rules and scoring
supabase/functions/     register, reg-decide, and _shared helpers
supabase-stepN.sql      database setup, run in order (see Setup)
tests/                  automated checks
REGISTRATION-SETUP.md   step-by-step setup for online registration
```

## Run it locally

```bash
git clone https://github.com/aijasonclark007/ChallengeTournamentMakerAndQueuingTool
cd ChallengeTournamentMakerAndQueuingTool
python3 -m http.server 8765      # any static server works
# open http://localhost:8765
npm install && npm test          # the automated checks
```

Without a Supabase project filled into `platform-config.js`, the pages open but saving and sign-in are unavailable.

## Setup for your own copy

1. **Supabase:** create a project. In the SQL Editor run the `supabase-stepN.sql` files in numeric order, reading each header first.
2. **Config:** paste your project URL and its **publishable (anon) key** into `platform-config.js`. These two values are designed to be public. Access is controlled by the row-level security rules in the SQL files, not by hiding the key.
3. **Vercel:** import the repository. No build command is needed.
4. **Registration (optional):** follow `REGISTRATION-SETUP.md`: a Brevo account with an authenticated sender domain, an optional Anthropic key, Supabase function secrets, and the GitHub secrets for the deploy Action.
5. **Functions:** run the GitHub Action **Deploy registration functions** whenever anything under `supabase/functions/` changes. Website changes deploy by themselves when merged to `main`.

## Security and privacy

- **No secrets in the repository.** API keys (Brevo, Anthropic) and the ID-hashing secret live only as Supabase function secrets. Deploy tokens live in GitHub Actions secrets. Never commit them or paste them into chat.
- **Row-level security** limits every table to its owner. An organizer sees only their own events and entries.
- **ID photos** go to a private storage bucket. They are opened only through short-lived links the organizer requests, and are deleted on a date the organizer sets (the settings page keeps it within 30 days after the event).
- **ID numbers** are never stored readable. Only a one-way scrambled code is kept, to spot the same ID used twice.
- **Spam and abuse:** one registration page accepts at most 40 entries in 10 minutes, one email can make at most 3 entries, and a retry within 10 minutes (same email and names) returns the saved entry instead of creating a second one. These are simple guards, not a bot check.
- The player-facing privacy notice is at `/privacy.html`.

## Tests and CI

`npm test` runs the schedule and standings checks, the ID-matching tests, and browser checks with Playwright. GitHub Actions runs the same on every pull request. Vercel builds only the `main` branch (see `vercel.json`).

## Known limits

- Payments are confirmed by hand from the player's screenshot. There is no payment gateway.
- The AI ID check can misread photos and cannot tell a fake ID from a real one. A person approves every entry.
- Basic mode is less accurate than AI and cannot catch duplicate ID numbers.
- All organizers send registration emails from one shared sender address, so one organizer's spam complaints can affect everyone's delivery. The free Brevo plan caps daily email volume.
- There is no bot check (such as a CAPTCHA) on the public registration form yet.

## License

No license has been chosen yet. All rights reserved by the author until one is added.
