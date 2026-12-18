// Staging scenarios (test-api.montralift.com) — real HTTP + live chat socket, test money only.
// Usage: see scripts/staging/README.md. Never point it at production.
import fs from 'node:fs';
const API = 'https://test-api.montralift.com/api/v1', ids = JSON.parse(fs.readFileSync(process.argv[2])), PW = process.env.STAGING_PW, D = 'staging.montralift.test';
const tok = {}; let pass = 0, fail = 0; const sleep = ms => new Promise(r => setTimeout(r, ms));
const ok = (n, c, x) => { c ? pass++ : fail++; console.log(`${c ? 'PASS' : 'FAIL'}  ${n}${c ? '' : '  -> ' + JSON.stringify(x)?.slice(0, 400)}`); return c; };
async function call(who, method, path, body, form) {
  for (let i = 0; i < 4; i++) {
    const h = {}; if (who) h.authorization = `Bearer ${tok[who]}`; if (body && !form) h['content-type'] = 'application/json';
    const r = await fetch(API + path, { method, headers: h, body: form || (body ? JSON.stringify(body) : undefined) });
    const t = await r.text(); let b; try { b = JSON.parse(t); } catch { b = t.slice(0, 200); }
    if (r.status === 429 && i < 3) { await sleep(21000); continue; }
    return { s: r.status, b };
  }
}
const receipt = async who => { const f = new FormData(); f.append('file', new Blob([Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64')], { type: 'image/png' }), 'receipt.png'); return (await call(who, 'POST', '/upload/receipt', null, f)).b.url; };
class Sock { // socket.io v4 over plain WebSocket
  constructor(t) { this.n = 0; this.acks = {}; this.ev = []; this.ready = new Promise((res, rej) => { const w = this.w = new WebSocket('wss://test-api.montralift.com/api/v1/market-chat/ws/?EIO=4&transport=websocket'); setTimeout(() => rej(new Error('ws timeout')), 15000);
    w.onerror = () => rej(new Error('ws error')); w.onmessage = ({ data: d }) => { if (d[0] === '0') w.send('40' + JSON.stringify(t ? { token: t } : {})); else if (d === '2') w.send('3'); else if (d.startsWith('40')) res(); else if (d.startsWith('44')) rej(new Error(d)); else if (d.startsWith('43')) { const m = d.match(/^43(\d+)(.*)$/s); this.acks[m[1]]?.(JSON.parse(m[2])[0]); } else if (d.startsWith('42')) this.ev.push(JSON.parse(d.slice(2))); }; }); }
  emit(e, p) { const i = this.n++; return new Promise((r, j) => { this.acks[i] = r; setTimeout(() => j(new Error('ack timeout ' + e)), 10000); this.w.send(`42${i}${JSON.stringify([e, p])}`); }); }
  async wait(e, pred = () => true) { for (let i = 0; i < 50; i++) { const x = this.ev.find(v => v[0] === e && pred(v[1])); if (x) return x[1]; await sleep(200); } }
}
const leak = b => /شركة النور|01012345678|platformDues|commissionPercent|traderUserId/.test(JSON.stringify(b)) || JSON.stringify(b).includes(ids.traderProfile);
const M = '/admin/monetization/channels', find = (b, c) => b.channels.find(x => x.channel === c);
async function section(n, f) { console.log(`\n== ${n}`); try { await f(); } catch (e) { ok(n + ' crashed', false, e.message); } }

for (const k of ['admin', 'finance', 'customer', 'stranger', 'trader', 'trader2', 'tech1', 'tech2', 'tech3']) { const r = await call(null, 'POST', '/auth/login', { email: `${k}@${D}`, password: PW, client: 'app' }); tok[k] = r.b.token; ok(`login ${k}`, !!r.b.token, r); await sleep(6500); }

await section('channels panel', async () => {
  const p = await call('admin', 'GET', M); ok('panel lists 6 channels', p.b.channels?.length === 6, p);
  console.log('   states:', p.b.channels?.map(c => `${c.channel}=${c.state}`).join(' '));
  ok('everything ships OPEN', p.b.channels.every(c => c.state === 'OPEN'), p.b.channels.map(c => [c.channel, c.state]));
  ok('customer refused', (await call('customer', 'GET', M)).s === 403); ok('anonymous refused', (await call(null, 'GET', M)).s === 401);
  for (const c of p.b.channels) { const d = await call('admin', 'POST', `${M}/${c.channel}/close`, { dryRun: true }); ok(`dry-run close ${c.channel}`, d.s === 200 && d.b.dryRun, d); console.log('     ready:', d.b.ready, 'problems:', d.b.problems?.map(x => x.code + ':' + x.severity).join(',') || '-'); }
});
const ADDR = '12 شارع النصر، مدينة نصر، القاهرة';
await section('managed market: close → chat → invoice → pay → deliver → settle', async () => {
  for (const t of ['trader', 'trader2']) ok(`${t} categories`, (await call(t, 'PUT', '/trader/market/categories', { categoryIds: [ids.categoryId] })).s === 200);
  const set = await call('admin', 'PATCH', '/admin/market/settings', { mode: { EG: 'MANAGED' } }); ok('EG → MANAGED', set.s === 200, set);
  const rq = await call('customer', 'POST', '/market/requests', { title: 'ماكينة مونتناري 10 حصان', description: 'مطلوب ماكينة جديدة', countryCode: 'EG', categoryId: ids.categoryId }); if (!ok('customer posts request', rq.s === 201, rq)) return;
  const of = await call('trader', 'PUT', `/trader/market/requests/${rq.b.id}/offer`, { options: [{ label: '', price: 1000 }], deliveryDays: 2, note: 'متوفر' }); if (!ok('trader offers', of.s === 200, of)) return;
  const v = await call('customer', 'GET', `/market/requests/${rq.b.id}`); ok('customer view hides the trader', v.s === 200 && !leak(v.b), v);
  ok('direct contact refused', (await call('customer', 'POST', `/market/offers/${of.b.id}/contact`)).s === 409);
  const th = await call('customer', 'POST', `/market/chat/offers/${of.b.id}/thread`); if (!ok('chat thread opens', th.s === 200 && !leak(th.b), th)) return; const T = th.b.id;
  ok('stranger cannot read chat', (await call('stranger', 'GET', `/market/chat/threads/${T}/messages`)).s === 404);
  ok('other trader cannot read chat', (await call('trader2', 'GET', `/market/chat/threads/${T}/messages`)).s === 404);
  const c = new Sock(tok.customer), t = new Sock(tok.trader); await Promise.all([c.ready, t.ready]); ok('live chat sockets connect', true);
  ok('both join', (await c.emit('thread:join', { threadId: T })).ok && (await t.emit('thread:join', { threadId: T })).ok);
  const s0 = Date.now(); const sent = await t.emit('message:send', { threadId: T, text: 'كلمني على 01012345678', clientId: 'x1' }); ok('phone number masked for sender', sent.ok && sent.masked, sent);
  const got = await c.wait('message:new'); ok(`customer receives live, masked (${Date.now() - s0} ms)`, got?.message.body.includes('[محجوب]') && !leak(got), got);
  const bad = new Sock('garbage'); ok('bad token socket refused', await bad.ready.then(() => false, e => /unauthorized/.test(e.message)));
  ok('mask attempt counted for admin', (await call('admin', 'GET', '/admin/market-chat/summary?countryCode=EG')).b.maskAttempts > 0); // a trader is flagged only after 3 attempts in 30 days
  const inv = async price => { const r = await call('trader', 'POST', `/market/chat/threads/${T}/invoices`, { lines: [{ name: 'ماكينة', qty: 1, unitPrice: price }], deliveryFee: 100, deliveryDays: 3 }); ok(`trader sends invoice ${price}`, r.s === 201, r); return r.b.id; };
  const act = (w, i, a, b = {}) => call(w, 'POST', `/market/chat/invoices/${i}/${a}`, b), bal = async () => Number((await call('customer', 'GET', '/wallet')).b.balance);
  const i1 = await inv(1000), b0 = await bal(); const [a, b] = await Promise.all([act('customer', i1, 'pay-wallet', { deliveryAddress: ADDR }), act('customer', i1, 'pay-wallet', { deliveryAddress: ADDR })]);
  ok('double-click pays once', [a.s, b.s].filter(x => x === 200).length === 1, [a, b]); const b1 = await bal(); ok('wallet debited exactly 1100', Number.isNaN(b0) ? false : b0 - b1 === 1100, [b0, b1]);
  ok('trader ships', (await act('trader', i1, 'ship', { note: 'مع المندوب' })).s === 200); ok('customer confirms receipt', (await act('customer', i1, 'confirm-receipt')).s === 200);
  const l = (await call('trader', 'GET', `/market/chat/threads/${T}/invoices`)).b.items.find(x => x.id === i1); ok('released, trader net 1100', l.status === 'RELEASED' && l.netToTrader === 1100, l);
  const i2 = await inv(2000), url = await receipt('customer'); ok('receipt uploaded', !!url);
  ok('bank receipt → awaiting Montra', (await act('customer', i2, 'receipt', { proofImageUrl: url, deliveryAddress: ADDR })).b.status === 'AWAITING_CONFIRMATION');
  ok('trader cannot ship before Montra confirms', (await act('trader', i2, 'ship')).s === 409);
  const q = await call('finance', 'GET', '/admin/market-payments/invoices?group=QUEUE'); ok('finance queue has it', q.b.items?.some(x => x.id === i2), q);
  ok('customer cannot confirm own payment', (await call('customer', 'POST', `/admin/market-payments/invoices/${i2}/confirm`, {})).s === 403);
  const cf = await call('finance', 'POST', `/admin/market-payments/invoices/${i2}/confirm`, {}); ok('Montra confirms', cf.s === 200, cf);
  ok('trader ships #2', (await act('trader', i2, 'ship')).s === 200); ok('customer disputes', (await act('customer', i2, 'dispute', { reason: 'القطعة غير مطابقة للوصف' })).s === 200);
  const rf = await call('admin', 'POST', `/admin/market-payments/invoices/${i2}/resolve`, { resolution: 'REFUND', note: 'تجربة: غير مطابقة' }); ok('admin refunds', rf.s === 200, rf); ok('customer wallet +2100', await bal() === b1 + 2100, [b1, await bal()]);
  ok('nothing leaks in customer history', !leak((await call('customer', 'GET', `/market/chat/threads/${T}/messages?limit=100`)).b));
  c.w.close(); t.w.close();
  ok('EG back to OPEN', (await call('admin', 'PATCH', '/admin/market/settings', { mode: {} })).s === 200);
});
await section('technicians: one-button close → instant job → pay Montra → settle → reopen', async () => {
  const S = '/admin/services/settings'; const base = await call('admin', 'PUT', S, { instant: { jobCommissionPercent: 5, disputeWindowHours: 0, waveSize: 3, acceptWindowSeconds: 120 } }); ok('config saved', base.s === 200, base);
  let cl = await call('admin', 'POST', `${M}/technicians/close`, {}); console.log('   close without phrase:', cl.s, cl.b.code ?? cl.b.state);
  if (cl.s !== 200) cl = await call('admin', 'POST', `${M}/technicians/close`, { confirmOpen: ['services.jobCommissionEnabled', 'services.jobPayment'] }); if (!ok('technicians CLOSED with one call', cl.b.state === 'CLOSED', cl)) return;
  const j = await call('customer', 'POST', '/service-jobs', { categoryId: ids.serviceCategoryId, title: 'المصعد متوقف', countryCode: 'EG', regionId: ids.regionId, addressLine: 'عمارة 5، الدور 3', latitude: 30, longitude: 31 }); if (!ok('job goes INSTANT', j.s === 201 && j.b.mode === 'INSTANT' && j.b.instant.state === 'DISPATCHING', j)) return; const J = j.b.id;
  const pv = await call('tech1', 'GET', `/provider/instant/${J}`); ok('address hidden before accept', pv.s === 200 && !pv.b.address, pv);
  const r = await Promise.all(['tech1', 'tech2', 'tech3'].map(k => call(k, 'POST', `/provider/instant/${J}/accept`, { etaMinutes: 20 }))); ok('3 technicians race: exactly one wins', r.map(x => x.s).sort().join() === '200,409,409', r); const w = ['tech1', 'tech2', 'tech3'][r.findIndex(x => x.s === 200)];
  for (const a of ['en-route', 'arrived']) ok(a, (await call(w, 'POST', `/provider/instant/${J}/${a}`)).s === 200);
  ok('customer confirms arrival', (await call('customer', 'POST', `/service-jobs/${J}/instant/confirm-arrival`)).s === 200);
  const rp = await call(w, 'PUT', `/provider/instant/${J}/report`, { findings: 'عطل في الكونتاكتور', parts: [{ name: 'كونتاكتور', qty: 2, unitPrice: 75.5 }], labour: 200, visitFee: 50 }); ok('report total 401', rp.b.report?.total === 401, rp);
  ok('cash refused', (await call('customer', 'POST', `/service-jobs/${J}/instant/confirm-payment`, { amountPaid: 401, method: 'CASH' })).b.code === 'PAYMENT_THROUGH_MONTRA');
  const py = await call('customer', 'POST', `/service-jobs/${J}/instant/pay`, { method: 'WALLET' }); ok('customer pays Montra from wallet', py.s === 200 && py.b.state === 'PAID', py);
  let mv; for (let i = 0; i < 14; i++) { mv = (await call(w, 'GET', `/provider/instant/${J}`)).b; if (mv.money?.paidToWallet) break; await sleep(30000); } ok('scheduler settles, technician wallet credited', mv.money?.paidToWallet, mv.money); console.log('   money:', JSON.stringify(mv.money));
  const op = await call('admin', 'POST', `${M}/technicians/open`, {}); ok('reopen restores OPEN', op.b.state === 'OPEN', op);
  const j2 = await call('customer', 'POST', '/service-jobs', { categoryId: ids.serviceCategoryId, title: 'صوت في الماكينة', countryCode: 'EG', regionId: ids.regionId, addressLine: 'عمارة 5' }); ok('new job is OFFERS again', j2.b.mode === 'OFFERS', j2); await call('customer', 'POST', `/service-jobs/${j2.b.id}/cancel`, {});
});
await section('founding traders', async () => { const f = await call('admin', 'GET', '/admin/founding'); ok('overview', f.s === 200, f); console.log('   ', JSON.stringify(f.b.config)); ok('trader refused', (await call('trader', 'GET', '/admin/founding')).s === 403); });
console.log(`\n${pass} passed, ${fail} failed`);
