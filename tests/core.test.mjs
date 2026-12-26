import assert from 'node:assert/strict';
import fs from 'node:fs';
// Run with `node --test tests/core.test.mjs` after running `python3 scripts/check-js.py`.
import core from './core-runtime.mjs';

const wan = { up: true, ip: '8.8.8.8', device: 'pppoe-wan' };
// Uplink role labels: default WAN, LAN bypass router, LAN without gateway
assert.deepEqual(
	((u) => ({ role: u.role, bypass: u.bypass, status: u.status, rxNote: u.rxNote, ipLabel: u.ipLabel }))(core.uplink(wan)),
	{ role: 'wan', bypass: false, status: 'Network normal', rxNote: 'WAN actual receive rate', ipLabel: 'WAN IPv4' }
);
assert.equal(core.uplink({ up: false }).status, 'WAN not connected');
const bypass = core.uplink({ role: 'lan', bypass: true, up: true, ip: '192.168.1.2' });
assert.equal(bypass.status, 'Bypass router · online');
assert.equal(bypass.rxNote, 'LAN actual receive rate');
assert.equal(bypass.txNote, 'LAN actual transmit rate');
assert.equal(bypass.ipLabel, 'LAN IPv4');
assert.equal(bypass.proto, 'Bypass router');
assert.equal(core.uplink({ role: 'lan', up: true }).status, 'LAN connected');
assert.equal(core.uplink({ role: 'lan', up: false }).status, 'LAN not connected');

assert.equal(core.delta(10, 20, 3), null);
assert.equal(core.delta(20, 10, 0), null);
assert.equal(core.delta(40, 10, 3), 10);
assert.equal(core.delta(400, 100, 60), null);
assert.equal(core.delta(400, 100, 60, 120), 5);

assert.equal(core.cpu([200, 0, 0, 100, 0], [100, 0, 0, 100, 0]), 100);
assert.equal(core.cpu([100, 0, 0, 200, 0], [100, 0, 0, 100, 0]), 0);
assert.equal(core.cpu([1, 0, 0, 1, 0], [2, 0, 0, 2, 0]), null);

// History merging: dedupe by timestamp, sort ascending, trim older than maxAge
const merged = core.mergeHistory(
	[{ time: 50, rx: 1, tx: 2 }, { time: 900, rx: 10, tx: 20 }],
	[[900, 15, 25], [903, 30, 40], [897, 5, 6]],
	1000,
	900
);
assert.deepEqual(merged, [
	{ time: 897, rx: 5, tx: 6 },
	{ time: 900, rx: 15, tx: 25 },
	{ time: 903, rx: 30, tx: 40 }
]);

assert.deepEqual(core.rateParts(null), { num: '—', unit: '' });
assert.deepEqual(core.rateParts(12500000), { num: '100.0', unit: 'Mbps' });
assert.deepEqual(core.rateParts(25000), { num: '200', unit: 'Kbps' });

// Multi-WAN summarization & selection
const singleSummary = core.summarizeWans(null, { name: 'wan', up: true, ip: '1.2.3.4' });
assert.equal(singleSummary.total, 1);
assert.equal(singleSummary.online, 1);
assert.equal(singleSummary.state, 'ok');
assert.equal(singleSummary.primary.name, 'wan');

const dualAllUp = core.summarizeWans([
	{ name: 'wan1', label: 'WAN1', up: true },
	{ name: 'wan2', label: 'WAN2', up: true }
]);
assert.equal(dualAllUp.total, 2);
assert.equal(dualAllUp.online, 2);
assert.equal(dualAllUp.state, 'ok');
assert.deepEqual(dualAllUp.offlineNames, []);

const dualPartial = core.summarizeWans([
	{ name: 'wan1', label: 'WAN1', up: false },
	{ name: 'wan2', label: 'WAN2', up: true }
]);
assert.equal(dualPartial.total, 2);
assert.equal(dualPartial.online, 1);
assert.equal(dualPartial.state, 'partial');
assert.deepEqual(dualPartial.offlineNames, ['WAN1']);
assert.equal(dualPartial.primary.name, 'wan2');

const dualDown = core.summarizeWans([
	{ name: 'wan1', label: 'WAN1', up: false },
	{ name: 'wan2', label: 'WAN2', up: false }
]);
assert.equal(dualDown.state, 'down');
assert.equal(dualDown.online, 0);

assert.equal(core.pickActiveWan(dualPartial.list, 'wan1', null).name, 'wan1');
assert.equal(core.pickActiveWan(dualPartial.list, 'missing', null).name, 'wan2');
assert.equal(core.pickActiveWan(dualPartial.list, null, null).name, 'wan2');
assert.equal(core.pickActiveWan(null, null, { name: 'wan', up: true }).name, 'wan');

// Dashboard ingestSamples: prefer fresh collector latest_rate over raw counter delta,
// falling back to raw counter delta when collector is inactive/stale/partial/missing.
{
	const dashSrc = fs.readFileSync(new URL('../packages/luci-app-maofan/htdocs/luci-static/resources/maofan/dashboard.js', import.meta.url), 'utf8');
	const fnSrc = dashSrc.slice(dashSrc.indexOf('function ingestSamples'), dashSrc.indexOf('function resolveDeviceRates'));
	const runIngest = new Function('core', `
		let samples = [], lastWanDevice = null, needHistory = true;
		${fnSrc}
		return function(seq) {
			samples = []; lastWanDevice = null; needHistory = true;
			let out = null;
			for (const s of seq) out = ingestSamples(s);
			return { out, samples };
		};
	`)(core);
	for (const kind of ['missing', 'stale', 'old_tick', 'inactive', 'partial', 'valid', 'valid_zero', 'repeat']) {
		const s = {
			wan: { device: 'pppoe-wan' }, time: 104, uptime: 104,
			counters: { rx: 300, tx: 600 }, _previous: { uptime: 101, counters: { rx: 0, tx: 0 } },
			collector: { running: true, updated: 103, interval: 3 },
			latest_rate: { time: 103, rx: 1000, tx: 2000 }
		};
		if (kind === 'missing') s.latest_rate = null;
		if (kind === 'stale') s.latest_rate.time = s.collector.updated = 90;
		if (kind === 'old_tick') s.latest_rate.time = 100;
		if (kind === 'inactive') s.collector.running = false;
		if (kind === 'partial') s.latest_rate.tx = null;
		if (kind === 'valid_zero') s.latest_rate.rx = s.latest_rate.tx = 0;
		const res = runIngest(kind === 'repeat' ? [s, s] : [s]);
		const expRx = kind === 'valid_zero' ? 0 : ((kind === 'valid' || kind === 'repeat') ? 1000 : 100);
		assert.equal(res.out.rx, expRx, `ingestSamples ${kind} rx`);
		assert.equal(res.out.tx, expRx * 2, `ingestSamples ${kind} tx`);
		assert.equal(res.samples.length, 1, `ingestSamples ${kind} sample count`);
		assert.equal(res.samples[0].time, expRx === 100 ? 104 : 103, `ingestSamples ${kind} time`);
	}
}

console.log('Passed uplink role labels, counter reset, CPU, rateParts, multi-WAN, ingestSamples and history merge checks');
