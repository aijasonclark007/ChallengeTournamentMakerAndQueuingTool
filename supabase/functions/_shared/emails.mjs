const pad = n => String(n).padStart(3, '0');
export const entryLabel = n => 'No. ' + pad(n);
const E = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const teamNames = e => e.p2_official_name ? `${e.official_name} & ${e.p2_official_name}` : e.official_name;
export const fromName = ev => String((ev && ev.name) || '').replace(/[<>"\r\n]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);
const SYM = { PHP: '\u20b1', USD: '$', SGD: 'S$', MYR: 'RM', THB: '\u0e3f', IDR: 'Rp', VND: '\u20ab', HKD: 'HK$', JPY: '\u00a5', KRW: '\u20a9', INR: '\u20b9', AUD: 'A$', NZD: 'NZ$', GBP: '\u00a3', EUR: '\u20ac', AED: 'AED ' };
export const currencyOf = ev => { const c = ev && ev.cat_fees && ev.cat_fees._cur; return SYM[c] ? c : 'PHP'; };
const feeLine = (e, ev) => e.fee_due ? `<p>${ev && ev.cat_fees && ev.cat_fees._mode === 'single' ? 'Your fee' : 'Fee for your team'}: <b>${E(SYM[currencyOf(ev)])}${E(Number(e.fee_due).toLocaleString('en-US'))}</b></p>` : '';
const players = e => [e.official_name, e.p2_official_name].filter(Boolean);
const catOf = e => (e.categories || []).join(', ');
const subjTag = e => `${players(e).join(' & ')}${catOf(e) ? ' · ' + catOf(e) : ''}`;   // names + category in the subject, so several entries from one player are easy to tell apart
// a boxed summary: who the entry is for (big, one player per line), then the details
const entryCard = ({ ev, e, fee = true, date = false, org = false }) => {
  const row = (k, v) => `<tr><td style="padding:3px 14px 3px 0;color:#6c6c72;font-size:14px;white-space:nowrap">${k}</td><td style="padding:3px 0;font-size:15px">${v}</td></tr>`;
  return `<div style="background:#F2F6FC;border:1px solid #D6E2F5;border-radius:14px;padding:14px 16px;margin:12px 0"><div style="font-size:12px;letter-spacing:.04em;text-transform:uppercase;color:#6c6c72;margin-bottom:4px">${players(e).length > 1 ? 'Team' : 'Player'}</div>${players(e).map(n => `<div style="font-size:19px;font-weight:700;color:#0A2547;line-height:1.35">${E(n)}</div>`).join('')}<table role="presentation" style="border-collapse:collapse;margin-top:10px">${catOf(e) ? row('Category', `<b>${E(catOf(e))}</b>`) : ''}${date && ev.event_date ? row('Date', `<b>${E(ev.event_date)}</b>`) : ''}${row('Entry number', `<b>${entryLabel(e.entry_no)}</b>`)}${fee && e.fee_due ? row(org ? 'Fee' : ev && ev.cat_fees && ev.cat_fees._mode === 'single' ? 'Your fee' : 'Fee for your team', `<b>${E(SYM[currencyOf(ev)])}${E(Number(e.fee_due).toLocaleString('en-US'))}</b>`) : ''}</table></div>`;
};
const LOGO = 'https://challengematchday.com/icons/icon-192.png';   // the website icon, served from the live site
const wrap = (title, body, foot = 'You can reply to this email if something is wrong.') => `<div style="font-family:-apple-system,Segoe UI,Arial,sans-serif;max-width:520px;margin:0 auto;padding:18px;color:#1c1c1e;line-height:1.5"><table role="presentation" style="border-collapse:collapse;margin:0 0 14px"><tr><td style="padding:0 12px 0 0"><img src="${LOGO}" width="48" height="48" alt="Challenge Match Day" style="display:block;border-radius:12px;border:0"></td><td style="font-size:14px;font-weight:700;color:#0A2547">Challenge Match Day</td></tr></table><h2 style="margin:0 0 10px">${E(title)}</h2>${body}<p style="color:#6c6c72;font-size:13px;margin-top:22px">${E(foot)}</p></div>`;

export function receivedEmail({ ev, e, differs, link }) {
  const pay = ev.payment_info ? `<p><b>How to pay</b><br>${E(ev.payment_info).replace(/\n/g, '<br>')}</p>` : '';
  const nm = `<p style="margin:0 0 4px;color:#6c6c72;font-size:13px">Names are saved exactly as printed on the IDs. Entries must match the ID.</p>`;
  return { fromName: fromName(ev), subject: `We got your entry: ${ev.name} (${entryLabel(e.entry_no)}) - ${subjTag(e)}`, html: wrap('Thanks, we got your entry', `<p>Your entry for <b>${E(ev.name)}</b> is waiting for approval.</p>${entryCard({ ev, e })}${nm}<p>Keep your entry number. You will use it with this email address to check your entry.</p>${link ? `<p><a href="${E(link)}" style="background:#007AFF;color:#fff;padding:10px 16px;border-radius:10px;text-decoration:none;display:inline-block">Check my entry</a></p>` : ''}<p>Please do not pay yet. We will email you the payment details once your entry is approved.</p>`) };
}
export function approvedEmail({ ev, e, link }) {
  const pay = ev.payment_info ? `<p><b>How to pay</b><br>${E(ev.payment_info).replace(/\n/g, '<br>')}</p>` : '';
  const ins = ev.instructions ? `<p><b>Good to know</b><br>${E(ev.instructions).replace(/\n/g, '<br>')}</p>` : '';
  return { fromName: fromName(ev), subject: `You're in: ${ev.name} - ${subjTag(e)}`, html: wrap('Your entry is approved', `<p>Your entry for <b>${E(ev.name)}</b> is approved.</p>${entryCard({ ev, e, date: true })}${ins}${pay}${link ? `<p><a href="${E(link)}" style="background:#007AFF;color:#fff;padding:10px 16px;border-radius:10px;text-decoration:none;display:inline-block">See payment details &amp; send proof</a></p>` : ''}`) };
}
export function rejectedEmail({ ev, e, reason }) {
  return { fromName: fromName(ev), subject: `About your entry: ${ev.name} - ${subjTag(e)}`, html: wrap('We could not accept your entry', `<p>We could not accept your entry for <b>${E(ev.name)}</b>.</p>${entryCard({ ev, e, fee: false })}${reason ? `<p>Reason: ${E(reason)}</p>` : ''}<p>You are welcome to register again with a clear photo of a valid government ID.</p>`) };
}
const FLAGTXT = { name_differs: 'name differs from the ID', duplicate_id: 'same ID as another entry', unreadable: 'ID photo not readable', expired: 'ID is expired', not_gov_id: 'not a valid ID', same_person: 'both IDs are the same person', manual: 'ID not checked automatically, please look at the photo', phone_unclear: 'the player\'s phone could not read this ID clearly (they chose to use it anyway)', phone_ok: "the player's phone found the typed name on the ID photo (please still look at the photo)" };
export function organizerEmail({ ev, e, link }) {
  const flags = [...(e.flags || []).map(f => ['Player 1', f]), ...(e.p2_flags || []).map(f => ['Player 2', f])];
  const duo = !!e.p2_official_name;
  const who = k => (duo ? k + ': ' : '');
  const typedLines = [[e.typed_name, e.official_name], [e.p2_typed_name, e.p2_official_name]].map(([t, o], i) => (t && o && String(t).trim().toLowerCase() !== String(o).trim().toLowerCase())
    ? `<li>${who('Player ' + (i + 1))}typed <b>${E(t)}</b>, ID says <b>${E(o)}</b></li>` : '').join('');
  const check = flags.length
    ? `<div style="background:#FFF6E5;border:1px solid #F3C77A;border-radius:12px;padding:12px 14px;margin:12px 0"><b>Needs a look</b><ul style="margin:6px 0 0;padding-left:18px">${flags.map(([w, f]) => `<li>${who(w)}${E(FLAGTXT[f] || f)}</li>`).join('')}${typedLines}</ul></div>`
    : '<p>Nothing looks wrong. The names match the IDs.</p>';
  const btn = link ? `<p><a href="${E(link)}" style="background:#007AFF;color:#fff;padding:10px 16px;border-radius:10px;text-decoration:none;display:inline-block">Review this entry</a></p>` : '';
  return { subject: `New entry: ${players(e).join(' & ')}${catOf(e) ? ' (' + catOf(e) + ')' : ''} - ${ev.name}${flags.length ? ' - needs a look' : ''}`,
    html: wrap('New entry', `<p>A new entry came in for <b>${E(ev.name)}</b>.</p>${entryCard({ ev, e, org: true })}${check}${btn}`, 'This message is only for you, the organizer. Players do not see it.') };
}
export function paymentEmail({ ev, e, ok, reason }) {
  return ok
    ? { fromName: fromName(ev), subject: `Payment received: ${ev.name} (${entryLabel(e.entry_no)}) - ${subjTag(e)}`, html: wrap('Payment confirmed', `<p>We confirmed your payment for <b>${E(ev.name)}</b>. Thank you!</p>${entryCard({ ev, e })}`) }
    : { fromName: fromName(ev), subject: `Payment problem: ${ev.name} (${entryLabel(e.entry_no)}) - ${subjTag(e)}`, html: wrap('We could not confirm your payment', `<p>We could not confirm the payment for this entry of <b>${E(ev.name)}</b>.</p>${entryCard({ ev, e })}${reason ? `<p>Reason: ${E(reason)}</p>` : ''}<p>Please open the entry page and send the proof again.</p>`) };
}
