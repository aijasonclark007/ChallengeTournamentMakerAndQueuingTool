const pad = n => String(n).padStart(3, '0');
export const entryLabel = n => 'No. ' + pad(n);
const E = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const teamNames = e => e.p2_official_name ? `${e.official_name} & ${e.p2_official_name}` : e.official_name;
export const fromName = ev => String((ev && ev.name) || '').replace(/[<>"\r\n]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);
const SYM = { PHP: '\u20b1', USD: '$', SGD: 'S$', MYR: 'RM', THB: '\u0e3f', IDR: 'Rp', VND: '\u20ab', HKD: 'HK$', JPY: '\u00a5', KRW: '\u20a9', INR: '\u20b9', AUD: 'A$', NZD: 'NZ$', GBP: '\u00a3', EUR: '\u20ac', AED: 'AED ' };
export const currencyOf = ev => { const c = ev && ev.cat_fees && ev.cat_fees._cur; return SYM[c] ? c : 'PHP'; };
const feeLine = (e, ev) => e.fee_due ? `<p>${ev && ev.cat_fees && ev.cat_fees._mode === 'single' ? 'Your fee' : 'Fee for your team'}: <b>${E(SYM[currencyOf(ev)])}${E(Number(e.fee_due).toLocaleString('en-US'))}</b></p>` : '';
const LOGO = 'https://challengematchday.com/icons/icon-192.png';   // the website icon, served from the live site
const wrap = (title, body) => `<div style="font-family:-apple-system,Segoe UI,Arial,sans-serif;max-width:520px;margin:0 auto;padding:18px;color:#1c1c1e;line-height:1.5"><table role="presentation" style="border-collapse:collapse;margin:0 0 14px"><tr><td style="padding:0 12px 0 0"><img src="${LOGO}" width="48" height="48" alt="Challenge Match Day" style="display:block;border-radius:12px;border:0"></td><td style="font-size:14px;font-weight:700;color:#0A2547">Challenge Match Day</td></tr></table><h2 style="margin:0 0 10px">${E(title)}</h2>${body}<p style="color:#6c6c72;font-size:13px;margin-top:22px">You can reply to this email if something is wrong.</p></div>`;

export function receivedEmail({ ev, e, differs, link }) {
  const pay = ev.payment_info ? `<p><b>How to pay</b><br>${E(ev.payment_info).replace(/\n/g, '<br>')}</p>` : '';
  const nm = e.p2_official_name ? `<p>Players on your entry (names exactly as printed on the IDs): <b>${E(e.official_name)}</b> and <b>${E(e.p2_official_name)}</b></p>`
    : differs ? `<p>We saved your name as <b>${E(e.official_name)}</b>, exactly as printed on your ID. Entries must match the ID.</p>` : `<p>Name on your entry: <b>${E(e.official_name)}</b></p>`;
  return { fromName: fromName(ev), subject: `We got your entry: ${ev.name} (${entryLabel(e.entry_no)})`, html: wrap('Thanks, we got your entry', `<p>Your entry for <b>${E(ev.name)}</b> is waiting for approval.</p>${nm}<p>Category: ${E((e.categories || []).join(', ') || 'to be confirmed')}</p>${feeLine(e, ev)}<p>Your entry number: <b style="font-size:20px">${entryLabel(e.entry_no)}</b></p><p>Keep it. You will use it with this email address to check your entry.</p>${link ? `<p><a href="${E(link)}" style="background:#007AFF;color:#fff;padding:10px 16px;border-radius:10px;text-decoration:none;display:inline-block">Check my entry</a></p>` : ''}<p>Please do not pay yet. We will email you the payment details once your entry is approved.</p>`) };
}
export function approvedEmail({ ev, e, link }) {
  const pay = ev.payment_info ? `<p><b>How to pay</b><br>${E(ev.payment_info).replace(/\n/g, '<br>')}</p>` : '';
  const ins = ev.instructions ? `<p><b>Good to know</b><br>${E(ev.instructions).replace(/\n/g, '<br>')}</p>` : '';
  return { fromName: fromName(ev), subject: `You're in: ${ev.name}`, html: wrap('Your entry is approved', `<p>Hi ${E(teamNames(e))}, your entry for <b>${E(ev.name)}</b> is approved.</p><p>Category: ${E((e.categories || []).join(', ') || '-')}</p>${ev.event_date ? `<p>Date: <b>${E(ev.event_date)}</b></p>` : ''}<p>Entry number: <b>${entryLabel(e.entry_no)}</b></p>${ins}${feeLine(e, ev)}${pay}${link ? `<p><a href="${E(link)}" style="background:#007AFF;color:#fff;padding:10px 16px;border-radius:10px;text-decoration:none;display:inline-block">See payment details &amp; send proof</a></p>` : ''}`) };
}
export function rejectedEmail({ ev, e, reason }) {
  return { fromName: fromName(ev), subject: `About your entry: ${ev.name}`, html: wrap('We could not accept your entry', `<p>Hi ${E(teamNames(e))}, we could not accept your entry for <b>${E(ev.name)}</b>.</p>${reason ? `<p>Reason: ${E(reason)}</p>` : ''}<p>You are welcome to register again with a clear photo of a valid government ID.</p>`) };
}
export function organizerEmail({ ev, e }) {
  return { subject: `New entry: ${teamNames(e)} (${ev.name})${(e.flags && e.flags.length) || (e.p2_flags && e.p2_flags.length) ? ' - needs a look' : ''}`, html: wrap('New entry', `<p><b>${E(teamNames(e))}</b> registered for ${E(ev.name)}${(e.categories || [])[0] ? ' (' + E(e.categories[0]) + ')' : ''}.</p><p>${[...(e.flags || []), ...(e.p2_flags || [])].length ? 'Check: ' + E([...(e.flags || []).map(f => 'player 1: ' + f), ...(e.p2_flags || []).map(f => 'player 2: ' + f)].join(', ')) : 'Nothing looks wrong.'}</p><p>Open the registrations page to review.</p>`) };
}
export function paymentEmail({ ev, e, ok, reason }) {
  return ok
    ? { fromName: fromName(ev), subject: `Payment received: ${ev.name} (${entryLabel(e.entry_no)})`, html: wrap('Payment confirmed', `<p>Hi ${E(teamNames(e))}, we confirmed your payment for <b>${E(ev.name)}</b>. Thank you!</p><p>Entry number: <b>${entryLabel(e.entry_no)}</b></p>`) }
    : { fromName: fromName(ev), subject: `Payment problem: ${ev.name} (${entryLabel(e.entry_no)})`, html: wrap('We could not confirm your payment', `<p>Hi ${E(teamNames(e))}, we could not confirm the payment for entry <b>${entryLabel(e.entry_no)}</b>.</p>${reason ? `<p>Reason: ${E(reason)}</p>` : ''}<p>Please open the entry page and send the proof again.</p>`) };
}
