/**
 * Team: members, assignments, pay & payouts, the website's "My team" (run with `npm test`).
 * Runs against the file store in a temporary folder. Money fixtures use 2019 so other test files never change them.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import site from '../api/site.js';
import teamApi from '../api/team.js';
import { putDoc, getDoc } from '../api/_lib/store.js';
import { addPayment, issueDoc, saveClient, saveDoc } from '../api/_lib/billing.js';
import { reportsData } from '../api/_lib/reports.js';
import { BACKUP_PREFIXES } from '../api/_lib/backup.js';
import { listAudit } from '../api/_lib/audit.js';
import {
  assignmentsFor, createAssignment, deleteMember, deletePayout, listPayouts, logHours, payData, payoutSlip, publicTeam, recordPayout,
  saveCommission, saveMember, setAssignmentStatus, teamNoteItems, teamOverview, updateAssignment,
} from '../api/_lib/team.js';
import {
  blankAgreement, cleanTeamSettings, commissionAmount, hoursAmount, isOverdue, monthlyPayable, netOf, nextPayoutNumber, publicMembers,
  type Assignment, type Commission, type HoursEntry, type InvoicePaid, type Member, type Payout,
} from '../shared/team.js';

const rejects = async (p: Promise<unknown>, code: string) => {
  await assert.rejects(p, (e: any) => { assert.equal(e?.code, code, `expected ${code}, got ${e?.code}: ${e?.message}`); return true; });
};

/* ---------- a minimal Vercel-style request / response ---------- */
type Out = { status: number; headers: Record<string, string>; body: string };
const call = async (handler: (req: any, res: any) => Promise<void>, query: Record<string, string>, method = 'GET'): Promise<Out> => {
  const out: Out = { status: 200, headers: {}, body: '' };
  const req: any = { method, query, headers: { host: 'localhost' }, socket: { remoteAddress: '10.0.0.9' } };
  const res: any = {
    statusCode: 200,
    status(c: number) { out.status = c; this.statusCode = c; return this; },
    setHeader(k: string, v: string) { out.headers[k.toLowerCase()] = String(v); },
    getHeader(k: string) { return out.headers[k.toLowerCase()]; },
    send(b: unknown) { out.body = b === undefined ? '' : String(b); return this; },
    json(b: unknown) { out.body = JSON.stringify(b); return this; },
    end(b?: unknown) { if (b !== undefined) out.body = String(b); return this; },
  };
  await handler(req, res);
  return out;
};
/** Site settings with the Modules Store's switches (features.off) and the team settings. */
const setSite = async (off: string[], extra: Record<string, unknown> = {}) => {
  await putDoc('config/site.json', { version: 1, projects: [], settings: { features: { off }, ...extra } });
};

/* ------------------------------------------------------------------ pure sums */

const member = (patch: Partial<Member> = {}): Member => ({
  id: 'tm_aaaaaaaaaaaa', name: 'Karim', photo: '', phone: '01711111111', email: 'k@example.com', role: 'designer', skills: [], status: 'active', notes: 'private',
  startDate: '2019-01-01', bio: { en: 'Designer' }, showOnWebsite: false, order: 0, lang: 'bn', pay: blankAgreement('BDT'), createdAt: '', updatedAt: '', ...patch,
});
const task = (patch: Partial<Assignment>): Assignment => ({
  id: 'as_1', memberId: 'tm_aaaaaaaaaaaa', title: 'Logo', details: '', due: '', status: 'done', source: { kind: 'other', label: '' }, amount: 0, currency: 'BDT',
  doneAt: '2019-03-10', createdBy: 'owner', createdAt: '', updatedAt: '', ...patch,
});

test('payable: salary + done tasks + hours × rate + commissions, per currency, minus payouts', () => {
  const m = member({ pay: { ...blankAgreement('BDT'), types: ['salary', 'task', 'hourly', 'commission'], salary: 10_000_00, hourlyRate: 300_00, commissionPct: 10 } });
  const assignments = [
    task({ id: 'a', amount: 1_500_00 }),
    task({ id: 'b', amount: 20_00, currency: 'USD' }),
    task({ id: 'c', amount: 999_00, doneAt: '2019-02-28' }), // other month
    task({ id: 'd', amount: 999_00, status: 'in_progress', doneAt: '' }), // not done
    task({ id: 'e', amount: 999_00, memberId: 'tm_other000000' }), // someone else
  ];
  const hours: HoursEntry[] = [
    { id: 'h1', memberId: m.id, date: '2019-03-02', minutes: 90, note: '', createdAt: '' },
    { id: 'h2', memberId: m.id, date: '2019-03-20', minutes: 60, note: '', createdAt: '' },
    { id: 'h3', memberId: m.id, date: '2019-04-01', minutes: 600, note: '', createdAt: '' },
  ];
  const commissions: Commission[] = [
    { id: 'c1', memberId: m.id, month: '2019-03', invoiceId: 'inv1', invoiceRef: 'INV-1', pct: 10, base: 0, currency: 'BDT', note: '', createdAt: '' },
    { id: 'c2', memberId: m.id, month: '2019-03', invoiceId: '', invoiceRef: '', pct: 12.5, base: 1_000_00, currency: 'QAR', note: '', createdAt: '' },
  ];
  const invoices: InvoicePaid = new Map([['inv1', { paid: 5_000_00, currency: 'BDT', number: 'INV-2019-0001' }]]);
  const payouts = [{ memberId: m.id, period: '2019-03', currency: 'BDT', amount: 4_000_00 }] as Payout[];
  const p = monthlyPayable(m, '2019-03', { assignments, hours, commissions, payouts, invoices });
  assert.deepEqual(p.salary, { BDT: 10_000_00 });
  assert.deepEqual(p.tasks, { count: 2, amounts: { BDT: 1_500_00, USD: 20_00 } });
  assert.equal(p.hours.minutes, 150);
  assert.deepEqual(p.hours.amounts, { BDT: 750_00 }, '2.5 h × 300');
  assert.equal(p.commissions[0].amount, 500_00, '10% of what was paid on the invoice');
  assert.equal(p.commissions[0].invoiceRef, 'INV-2019-0001');
  assert.ok(p.commissions[0].fromInvoice);
  assert.equal(p.commissions[1].amount, 125_00, '12.5% of the typed base, in its own currency');
  assert.deepEqual(p.total, { BDT: 10_000_00 + 1_500_00 + 750_00 + 500_00, USD: 20_00, QAR: 125_00 });
  assert.deepEqual(p.paid, { BDT: 4_000_00 });
  assert.deepEqual(p.due, { BDT: 8_750_00, USD: 20_00, QAR: 125_00 });

  // Kinds that are not in the agreement do not count; a contract that ended pays no salary
  const only = monthlyPayable({ ...m, pay: { ...m.pay, types: ['salary'], contractEnd: '2019-02-28' } }, '2019-03', { assignments, hours, commissions, payouts: [], invoices });
  assert.deepEqual(only.total, {});
  const notYet = monthlyPayable({ ...m, startDate: '2019-04-02', pay: { ...m.pay, types: ['salary'] } }, '2019-03', { assignments, hours, commissions, payouts: [] });
  assert.deepEqual(notYet.salary, {}, 'salary starts with the contract (or the start date)');
  assert.equal(hoursAmount(20, 100_00), 3333, 'rounded to the minor unit');
  assert.equal(commissionAmount(333, 50), 167, 'half up');
  assert.deepEqual(netOf({ BDT: 100 }, { BDT: 30, USD: 5 }), { BDT: 70, USD: -5 });
});

test('payout numbers: per year, one more than the highest used', () => {
  assert.equal(nextPayoutNumber([], 2019), 'PAY-2019-0001');
  assert.equal(nextPayoutNumber([{ number: 'PAY-2019-0001' }, { number: 'PAY-2019-0007' }, { number: 'PAY-2018-0042' }], 2019), 'PAY-2019-0008');
  assert.equal(nextPayoutNumber([{ number: 'PAY-2019-0007' }], 2020), 'PAY-2020-0001');
  assert.ok(isOverdue({ status: 'assigned', due: '2019-03-01' }, '2019-03-02'));
  assert.ok(!isOverdue({ status: 'done', due: '2019-03-01' }, '2019-03-02'));
  assert.ok(!isOverdue({ status: 'in_progress', due: '2019-03-02' }, '2019-03-02'), 'due today is not overdue');
});

test('settings: known values only, defaults for the rest', () => {
  const s = cleanTeamSettings({ roles: [{ id: 'X Y', name: { en: 'Camera <b>man</b>', bn: '' } }, { name: { en: '' } }], payTypes: ['task', 'bogus'], payoutDay: 99, notifyOnAssign: 'yes' });
  assert.deepEqual(s.roles, [{ id: 'x-y', name: { en: 'Camera <b>man</b>' } }]);
  assert.deepEqual(s.payTypes, ['task']);
  assert.equal(s.payoutDay, 28);
  assert.equal(s.notifyOnAssign, false);
  assert.equal(cleanTeamSettings(null).roles.length, 6, 'the six roles to start with');
});

/* ------------------------------------------------------------------ server */

test('members, tasks and payouts: validation, slip numbers, slip figures, audit and the reports hook', async () => {
  await setSite([]);
  await rejects(saveMember(null, { name: 'K' }), 'bad_name');
  await rejects(saveMember(null, { name: 'Karim', email: 'nope' }), 'bad_email');
  await rejects(saveMember(null, { name: 'Karim', pay: { contractStart: '2019-05-01', contractEnd: '2019-01-01' } }), 'bad_dates');
  const k = await saveMember(null, {
    name: '  Karim  Uddin ', phone: '01711111111', email: 'K@Example.com', role: 'designer', skills: 'Logo, Canva, Logo', photo: 'javascript:alert(1)',
    pay: { types: ['salary', 'task', 'bogus'], currency: 'BDT', salary: 8_000_00, commissionPct: 150 }, startDate: '2019-01-01',
  });
  assert.equal(k.name, 'Karim Uddin');
  assert.equal(k.email, 'k@example.com');
  assert.deepEqual(k.skills, ['Logo', 'Canva']);
  assert.equal(k.photo, '', 'only uploaded photos or https links');
  assert.deepEqual(k.pay.types, ['salary', 'task']);
  assert.equal(k.pay.commissionPct, 100);

  // A task from another area (e.g. jobs), linked by kind + id + label
  await rejects(createAssignment(null, { memberId: 'tm_000000000000', title: 'x' }), 'bad_member');
  const { assignment: a, whatsapp } = await createAssignment(null, { memberId: k.id, title: 'Install the IP-PBX', due: '2019-03-05', amount: 1_200_00, source: { kind: 'job', id: 'job_42', label: 'JOB-42 · Acme' } }, { by: 'jobs' });
  assert.equal(whatsapp, 'off', 'no WhatsApp keys in tests: nothing is sent');
  assert.equal(a.createdBy, 'jobs');
  assert.equal(a.currency, 'BDT', 'the member’s pay currency');
  assert.deepEqual((await assignmentsFor('job', 'job_42')).map(x => x.id), [a.id]);
  const notes = await teamNoteItems('2019-03-10', '2019-02-01');
  assert.ok(notes.some(n => n.key === `ta:${a.id}:2019-03-05` && n.page === 'assignments' && n.name === 'Karim Uddin'), 'overdue task in the bell');
  const done = await setAssignmentStatus(null, a.id, 'done');
  assert.equal(done.status, 'done');
  assert.ok(done.doneAt, 'done today');
  const fixed = await updateAssignment(null, { ...done, doneAt: '2019-03-12' });
  assert.equal(fixed.doneAt, '2019-03-12');

  // Pay for March 2019: salary 8,000 + task 1,200
  let pay = await payData({ month: '2019-03', today: '2019-03-31' });
  let row = pay.rows.find(r => r.member.id === k.id)!;
  assert.deepEqual(row.pay.total, { BDT: 9_200_00 });
  assert.equal(row.payoutDay, 1, 'the default day from Settings → Team');

  await rejects(recordPayout(null, { memberId: k.id, date: '2019-03-31', amount: 0 }), 'bad_amount');
  const p1 = await recordPayout(null, { memberId: k.id, date: '2019-03-31', period: '2019-03', amount: 5_000_00, method: 'bKash', reference: 'TX1' });
  const p2 = await recordPayout(null, { memberId: k.id, date: '2019-04-02', period: '2019-03', amount: 4_000_00 });
  const p3 = await recordPayout(null, { memberId: k.id, date: '2020-01-05', period: '2019-12', amount: 1_00 });
  assert.deepEqual([p1.number, p2.number, p3.number], ['PAY-2019-0001', 'PAY-2019-0002', 'PAY-2020-0001']);
  assert.equal(p2.method, 'Cash');

  // The second slip: owed 9,200, paid before 5,000, this payment 4,000, 200 still due
  const slip = await payoutSlip(p2.id);
  assert.equal(slip.pay!.total.BDT, 9_200_00);
  assert.equal(slip.paidBefore, 5_000_00);
  assert.equal(slip.payout.amount, 4_000_00);
  assert.deepEqual(slip.tasks.map(x => x.title), ['Install the IP-PBX']);
  assert.equal(slip.pay!.total.BDT - slip.paidBefore - slip.payout.amount, 200_00);
  pay = await payData({ month: '2019-03', today: '2019-03-31' });
  row = pay.rows.find(r => r.member.id === k.id)!;
  assert.deepEqual(row.pay.due, { BDT: 200_00 });

  // Hours and commissions from a client invoice (its paid amount)
  await saveMember(null, { ...k, pay: { ...k.pay, types: ['hourly', 'commission'], hourlyRate: 400_00, commissionPct: 5 } });
  await rejects(logHours(null, { memberId: k.id, date: '2019-04-03', hours: 30 }), 'bad_hours');
  await logHours(null, { memberId: k.id, date: '2019-04-03', hours: 1.5 });
  const client = await saveClient({ name: 'Team Co' });
  const inv = await issueDoc((await saveDoc({ kind: 'invoice', clientId: client.id, currency: 'BDT', issueDate: '2019-04-01', lines: [{ title: 'Site', qty: 1, price: 20_000_00 }] })).id);
  await addPayment(inv.id, { amount: 10_000_00, method: 'Cash', paidAt: '2019-04-02T10:00:00Z' });
  await rejects(saveCommission(null, { memberId: k.id, month: '2019-04', invoice: 'INV-NOPE' }), 'no_invoice');
  const c = await saveCommission(null, { memberId: k.id, month: '2019-04', invoice: inv.number });
  assert.equal(c.pct, 5, 'the agreement’s percent');
  pay = await payData({ month: '2019-04', today: '2019-04-30' });
  row = pay.rows.find(r => r.member.id === k.id)!;
  assert.deepEqual(row.pay.hours.amounts, { BDT: 600_00 });
  assert.equal(row.pay.commissions[0].amount, 500_00, '5% of the 10,000 paid so far');
  await addPayment(inv.id, { amount: 10_000_00, method: 'Cash', paidAt: '2019-04-20T10:00:00Z' });
  row = (await payData({ month: '2019-04', today: '2019-04-30' })).rows.find(r => r.member.id === k.id)!;
  assert.equal(row.pay.commissions[0].amount, 1_000_00, 'follows the invoice as the client pays');

  // Reports: team costs per month and Net = income − team costs, per currency
  const r = await reportsData({ from: '2019-03-01', to: '2019-04-30', today: '2019-04-30' });
  assert.deepEqual(r.teamCosts.byMonth.map(x => [x.month, x.amounts.BDT || 0]), [['2019-03', 5_000_00], ['2019-04', 4_000_00]]);
  assert.deepEqual(r.teamCosts.total, { BDT: 9_000_00 });
  assert.equal(r.teamCosts.count, 2);
  assert.equal(r.teamCosts.net.BDT, (r.received.BDT || 0) - 9_000_00);
  // Test files share one store: other files may add their own 2019 receipts, so this one is at least ours.
  assert.ok((r.received.BDT || 0) >= 20_000_00);

  // History stays: a member with tasks or payouts is not deleted
  await rejects(deleteMember(null, k.id), 'has_history');
  await deletePayout(null, p3.id);
  assert.ok(!(await listPayouts()).some(p => p.id === p3.id));
  const audit = await listAudit({ action: 'team', from: '2019-01-01' });
  for (const name of ['team.member_create', 'team.assignment_create', 'team.payout_add', 'team.commission_add', 'team.payout_delete']) assert.ok(audit.rows.some(e => e.action === name), name);
  assert.ok(!JSON.stringify(audit.rows.filter(e => e.action.startsWith('team.member'))).includes('800000'), 'pay terms stay out of the log');
  assert.ok(BACKUP_PREFIXES.includes('team/'), 'the full backup carries the team');
  const ov = await teamOverview({ today: '2019-03-31' });
  assert.equal(ov.members.find(m => m.id === k.id)!.done, 1);
});

test('website: only public fields, only members marked for the website, nothing while the part is off', async () => {
  const shown = await saveMember(null, { name: 'Amina Akter', phone: '01800000000', email: 'amina@example.com', notes: 'secret note', role: 'assistant-teacher', status: 'active', showOnWebsite: true, order: 1, bio: { en: 'Helps with Tajweed', bn: 'তাজবীদে সাহায্য করেন' }, pay: { types: ['salary'], salary: 5_000_00 } });
  await saveMember(null, { name: 'Hidden Helper', showOnWebsite: false });
  await saveMember(null, { name: 'Former Driver', showOnWebsite: true, status: 'left' });

  // Pure: only id, name, photo, role, bio
  const pub = publicMembers([member({ showOnWebsite: true, notes: 'x' })], cleanTeamSettings(null).roles);
  assert.deepEqual(Object.keys(pub[0]).sort(), ['bio', 'id', 'name', 'photo', 'role']);
  assert.equal(pub[0].role.bn, 'ডিজাইনার');

  // "My team on the website" starts switched off (DEFAULT_OFF) on a site that never saved its modules
  await putDoc('config/site.json', { version: 1, projects: [], settings: {} });
  assert.deepEqual(await publicTeam({}), []);
  let out = await call(site, {});
  let body = JSON.parse(out.body);
  assert.equal(body.site.team, undefined, 'no team in the site data while the part is off');
  assert.equal((await call(teamApi, { action: 'list' })).status, 404);
  assert.equal((await call(teamApi, { action: 'md' })).status, 404);

  // Switched on: the members marked for the website, public fields only; the team settings stay private
  await setSite([], { team: { roles: [{ id: 'assistant-teacher', name: { en: 'Assistant teacher', ar: 'معلّم مساعد' } }], payoutDay: 5 } });
  out = await call(site, {});
  body = JSON.parse(out.body);
  assert.deepEqual(body.site.team.map((m: any) => m.name), ['Amina Akter']);
  assert.equal(body.site.team[0].role.ar, 'معلّم مساعد');
  assert.equal(body.site.settings.team, undefined, 'roles, pay kinds and payout day are not sent to visitors');
  for (const secret of ['01800000000', 'amina@example.com', 'secret note', '500000', 'salary']) assert.ok(!out.body.includes(secret), `no ${secret} on the website`);
  const list = await call(teamApi, { action: 'list' });
  assert.equal(list.status, 200);
  assert.deepEqual(JSON.parse(list.body).members.map((m: any) => m.id), [shown.id]);
  assert.ok(!list.body.includes('01800000000'));
  const head = await call(teamApi, { action: 'md' }, 'HEAD');
  assert.equal(head.status, 200, 'read-only routes answer HEAD');
  assert.equal(head.body, '', 'HEAD: headers only');
  const md = await call(teamApi, { action: 'md' });
  assert.match(md.body, /^# My team/);
  assert.match(md.body, /## Amina Akter/);
  await setSite([], { identity: 'organization' });
  assert.match((await call(teamApi, { action: 'md' })).body, /^# Our team/);

  // Switched off again (or the whole Team module): gone
  await setSite(['team.website']);
  assert.equal(JSON.parse((await call(site, {})).body).site.team, undefined);
  await setSite(['team']);
  assert.deepEqual(await publicTeam((await getDoc<any>('config/site.json'))!.data.settings), []);
});
