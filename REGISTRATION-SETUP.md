# Online registration with ID check: setup (about 20 minutes, once)

Players open `register.html?e=<your-page-address>`, enter their details, upload a government ID, and get an **entry number**.
How the ID is checked is your choice per registration page (**ID check** in the settings): **Off** (you look at every photo), **Basic** (free: the player's own phone checks the photo is readable and shows the typed name) or **AI** (Claude reads the name off the ID and saves it as the official name). You review entries on `registrations.html`
(button **Registrations** on the Standings tool row in Draw & Schedule). Players find their entry and send payment proof on the
**Find my entry & pay** tab, using entry number + email.

## 1. Database (SQL Editor)
Run `supabase-step25.sql`, then step26, 27, 28, 29, 30 and 31 in order (step 31 adds the usage warnings) (step 29 adds doubles teams and the fee per category) (remembers emails that could not be sent, so the Registrations page can show a Resend email button). It creates the tables and a **private** storage bucket `reg-files`.

## 2. Accounts and keys (you create these; never paste them into chat or into the code)
| What | Where | Used for |
|---|---|---|
| Brevo account, **API key** (Settings > SMTP & API > API keys) and a **sender address on a domain you own**, with that domain authenticated in Brevo (Brevo code, DKIM, DMARC). A Gmail address or a `vercel.app` address cannot be authenticated, and mail from them is rejected or lands in spam | brevo.com | emails to players |
| Anthropic **API key** with a small prepaid balance (about $5 is plenty). Only needed if you use the **AI** ID check | console.anthropic.com | reading the ID photo |
| A long random text for hashing ID numbers (a password-manager generated 40+ characters) | you | catching duplicate IDs. **Never change it mid-event** |

## 3. Add the secrets in Supabase
Project > Edge Functions > Secrets (or CLI `supabase secrets set NAME=value`):

- `ANTHROPIC_API_KEY` (only for the AI ID check)
- `BREVO_API_KEY`
- `BREVO_SENDER_EMAIL` (the sender address on your authenticated domain, e.g. `registration@yourdomain.com`)
- `BREVO_SENDER_NAME` (optional, e.g. `Challenge Match Day`)
- `BREVO_REPLY_TO` (optional: replies from players go here. This one CAN be your Gmail)
- `ID_HASH_PEPPER` (the long random text)
- `SITE_URL` (optional, default `https://challengematchday.com`; used for the "Find my entry & pay" link in emails)
- `CRON_SECRET` (optional, only for the scheduled clean-up below)
- `ADMIN_EMAIL` (optional, the app owner's own address; set it only as a Supabase secret, never in code). When Brevo's emails-left-today or Supabase's database / photo storage get close to their limit, this address gets one warning email per level per day, and only this address also sees the Supabase numbers in the usage box on the Registrations page. Optional `DB_LIMIT_MB` and `STORAGE_LIMIT_MB` replace the free-plan defaults (500 and 1024) after a plan upgrade.

## 4. Deploy the two functions (no install needed: GitHub does it)
1. Supabase > your account menu > **Access Tokens** > Generate new token. Copy it.
2. GitHub repo > Settings > Secrets and variables > Actions > **New repository secret**:
   - `SUPABASE_ACCESS_TOKEN` = the token
   - `SUPABASE_PROJECT_REF` = the short code in your Supabase project URL (`supabase.com/dashboard/project/<this-part>`)
3. GitHub repo > **Actions** > "Deploy registration functions" > **Run workflow**. Wait for the green tick.
Run it again any time the functions change.

(Or with the CLI: `supabase functions deploy register --no-verify-jwt` and `supabase functions deploy reg-decide`. `register` must be public, because players are not signed in. `reg-decide` checks that you are the owner.)

## 5. Use it
1. Open Registrations, **+ New registration page**: name, date, categories (one per line), fee, how to pay, "Delete ID photos after" (the date is filled in as event date + 7 days).
2. Copy the link and share it. Players register; you get an email (if you filled in the notify email).
3. Review: **View ID**, check the flags, **Approve** or **Reject** (the player gets an email). When payment proof arrives, **View payment** then **Confirm payment**.
4. **Download approved list (CSV)** to build the draw.

## ID photos are deleted
- Automatically when you open the Registrations page after the "delete after" date, and
- with **Delete all ID photos now**.
- Optional daily clean-up even if you never open the page: in Supabase, Database > Extensions, enable `pg_cron` and `pg_net`, then run
  `select cron.schedule('reg-purge', '15 3 * * *', $$select net.http_post(url:='https://YOUR-PROJECT.supabase.co/functions/v1/reg-decide', headers:='{"Content-Type":"application/json","x-cron-secret":"YOUR_CRON_SECRET"}'::jsonb, body:='{"action":"purge","event_id":"expired"}'::jsonb)$$);`
- After deletion the entry keeps only: official name, a "verified" record, and a one-way scrambled ID number (never the readable number).

## Good to know
- In AI mode the AI can misread a photo. Anything unsure, mismatched, expired, unreadable or a repeat ID is marked **Needs review** and never approved automatically. A person always approves.
- A repeat ID is flagged "Same ID as No. X": the same person under a different name, or a second legitimate category. You decide.
- This does not detect fake IDs, or someone using another person's real ID.
- Players are told on the form how their photo is used (it follows your ID check setting) and when it is deleted, and the form links to `privacy.html`. Check the wording against the Philippine Data Privacy Act with someone who knows it.
- Free-plan limits: Brevo 300 emails a day. Each registration sends 1 to 3 emails.
