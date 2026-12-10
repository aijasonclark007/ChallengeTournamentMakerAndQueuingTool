# Online registration with ID check: setup (about 20 minutes, once)

Players open `register.html?e=<your-page-address>`, enter their details, upload a government ID, and get an **entry number**.
An AI reads the name off the ID and saves that as the official name. You review entries on `registrations.html`
(button **Registrations** on the Standings tool row in Draw & Schedule). Players find their entry and send payment proof on the
**Find my entry & pay** tab, using entry number + email.

## 1. Database (SQL Editor)
Run `supabase-step25.sql`, then `supabase-step26.sql` (remembers emails that could not be sent). It creates the tables and a **private** storage bucket `reg-files`.

## 2. Accounts and keys (you create these; never paste them into chat or into the code)
| What | Where | Used for |
|---|---|---|
| **Email: pick ONE** (A or B below). A is your own Gmail, no domain needed. B is Brevo. If the Gmail secrets in step 3 are set, Gmail is used | | |
| (B) Brevo account, **API key** (Settings > SMTP & API > API keys) and a **sender address on a domain you own**, with that domain authenticated in Brevo (Brevo code, DKIM, DMARC). A Gmail address or a `vercel.app` address cannot be authenticated, and mail from them is rejected or lands in spam | brevo.com | emails to players |
| Anthropic **API key** with a small prepaid balance (about $5 is plenty) | console.anthropic.com | reading the ID photo |
| A long random text for hashing ID numbers (a password-manager generated 40+ characters) | you | catching duplicate IDs. **Never change it mid-event** |

### Email option A: your Gmail (the same idea as FBCxRacketeers, no domain needed)
1. Open script.google.com, New project, paste the whole of `apps-script/MailRelay.gs`, save.
2. Run `setup` once from the editor and allow the permissions. It creates a secret and shows your quota.
3. Project Settings > Script properties: copy the value of `RELAY_SECRET`.
4. Deploy > New deployment > Web app > Execute as **Me**, access **Anyone** > Deploy. Copy the Web app URL.
5. Later edits to the script need Deploy > Manage deployments > **New version** (the URL stays the same).
Limit: a free Gmail account may send to **100 recipients a day** through Apps Script (Google Workspace 1,500), and each registration sends 1 to 3 emails. If the limit is hit, that entry shows "Email not sent" with a **Resend email** button in the Registrations page. Send again the next day.

## 3. Add the secrets in Supabase
Project > Edge Functions > Secrets (or CLI `supabase secrets set NAME=value`):

- `ANTHROPIC_API_KEY`
- Gmail option A: `GMAIL_RELAY_URL` (the Web app URL) and `GMAIL_RELAY_SECRET` (the RELAY_SECRET value). `BREVO_SENDER_NAME` and `BREVO_REPLY_TO` still work (reply-to is where replies go)
- Brevo option B: `BREVO_API_KEY`
- `BREVO_SENDER_EMAIL` (the sender address on your authenticated domain, e.g. `registration@yourdomain.com`)
- `BREVO_SENDER_NAME` (optional, e.g. `Challenge Match Day`)
- `BREVO_REPLY_TO` (optional: replies from players go here. This one CAN be your Gmail)
- `ID_HASH_PEPPER` (the long random text)
- `SITE_URL` (optional, default `https://challengematchday.vercel.app`; used for the "Find my entry & pay" link in emails)
- `CRON_SECRET` (optional, only for the scheduled clean-up below)

## 4. Deploy the two functions
```
supabase functions deploy register --no-verify-jwt
supabase functions deploy reg-decide
```
(`register` must be public, because players are not signed in. `reg-decide` checks that you are the owner.)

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
- The AI can misread a photo. Anything unsure, mismatched, expired, unreadable or a repeat ID is marked **Needs review** and never approved automatically. A person always approves.
- A repeat ID is flagged "Same ID as No. X": the same person under a different name, or a second legitimate category. You decide.
- This does not detect fake IDs, or someone using another person's real ID.
- Players are told on the form that the photo is read by an AI service and deleted on the date you set. Check the wording against the Philippine Data Privacy Act with someone who knows it.
- Free-plan limits: Gmail through Apps Script 100 recipients a day, Brevo 300 emails a day. Each registration sends 1 to 3 emails.
