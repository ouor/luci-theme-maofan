'use strict';
'require baseclass';

// A bypass router (bypass router) has no WAN link; the LAN interface carries the
// uplink instead. Keep every WAN-labelled string in one place so the
// dashboard can follow the effective uplink role.
function uplink(wan) {
	var w = wan || {};
	var role = w.role === 'lan' ? 'lan' : 'wan';
	var bypass = role === 'lan' && !!w.bypass;
	var name = role === 'lan' ? 'LAN' : 'WAN';
	var up = !!w.up;
	return {
		role: role,
		bypass: bypass,
		up: up,
		name: name,
		status: up
			? (bypass ? _('Bypass router · online') : (role === 'lan' ? _('LAN connected') : _('Network normal')))
			: (role === 'lan' ? _('LAN not connected') : _('WAN not connected')),
		rxNote: _('%s actual receive rate').format(name),
		txNote: _('%s actual transmit rate').format(name),
		ipLabel: name + ' IPv4',
		proto: bypass ? _('Bypass router') : (role === 'lan' ? _('LAN access') : null)
	};
}

function delta(now, before, seconds, maxWindow) {
	var limit = maxWindow == null ? 35 : maxWindow;
	if (!Number.isFinite(now) || !Number.isFinite(before) || seconds <= 0 || seconds > limit || now < before)
		return null;
	return (now - before) / seconds;
}

function cpu(now, before) {
	if (!now || !before || now.length !== before.length)
		return null;
	var d = now.map(function(v, i) { return v - before[i]; });
	if (d.some(function(v) { return v < 0; }))
		return null;
	var total = d.slice(0, 8).reduce(function(a, b) { return a + b; }, 0);
	return total > 0 ? 100 * (1 - (d[3] + (d[4] || 0)) / total) : null;
}

function normalizeSample(pt) {
	if (Array.isArray(pt) && pt.length >= 3) {
		var t = Number(pt[0]);
		var rx = pt[1] == null ? null : Number(pt[1]);
		var tx = pt[2] == null ? null : Number(pt[2]);
		if (!Number.isFinite(t))
			return null;
		return {
			time: t,
			rx: Number.isFinite(rx) ? rx : null,
			tx: Number.isFinite(tx) ? tx : null
		};
	}
	if (pt && typeof pt === 'object' && Number.isFinite(Number(pt.time))) {
		return {
			time: Number(pt.time),
			rx: pt.rx == null || !Number.isFinite(Number(pt.rx)) ? null : Number(pt.rx),
			tx: pt.tx == null || !Number.isFinite(Number(pt.tx)) ? null : Number(pt.tx)
		};
	}
	return null;
}

function mergeHistory(existing, incoming, now, maxAge) {
	var age = maxAge == null ? 900 : maxAge;
	var cutoff = now - age;
	var byTime = Object.create(null);

	(existing || []).forEach(function(item) {
		var s = normalizeSample(item);
		if (s && s.time >= cutoff && s.time <= now + 10)
			byTime[s.time] = s;
	});

	(incoming || []).forEach(function(item) {
		var s = normalizeSample(item);
		if (s && s.time >= cutoff && s.time <= now + 10)
			byTime[s.time] = s;
	});

	return Object.keys(byTime)
		.map(Number)
		.sort(function(a, b) { return a - b; })
		.map(function(k) { return byTime[k]; });
}

function rateParts(v) {
	if (v == null || !Number.isFinite(v))
		return { num: '—', unit: '' };
	var n = v * 8;
	if (n >= 1e9)
		return { num: (n / 1e9).toFixed(2), unit: 'Gbps' };
	if (n >= 1e6)
		return { num: (n / 1e6).toFixed(1), unit: 'Mbps' };
	if (n >= 1e3)
		return { num: (n / 1e3).toFixed(0), unit: 'Kbps' };
	return { num: n.toFixed(0), unit: 'bps' };
}

function rate(v) {
	var p = rateParts(v);
	return p.unit ? (p.num + ' ' + p.unit) : p.num;
}

function bytes(v) {
	if (v == null || !Number.isFinite(v))
		return '—';
	if (v >= 1073741824)
		return (v / 1073741824).toFixed(1) + ' GB';
	if (v >= 1048576)
		return (v / 1048576).toFixed(1) + ' MB';
	return (v / 1024).toFixed(0) + ' KB';
}

function summarizeWans(wans, fallbackWan) {
	var list = Array.isArray(wans) && wans.length
		? wans
		: (fallbackWan ? [fallbackWan] : []);
	var online = 0;
	var offlineNames = [];
	var primary = null;
	list.forEach(function(w) {
		if (!w)
			return;
		if (w.up) {
			online++;
			if (!primary)
				primary = w;
		} else {
			offlineNames.push(w.label || w.name || 'WAN');
		}
	});
	if (!primary && list.length)
		primary = list[0];
	var total = list.length;
	var state = 'down';
	if (online > 0)
		state = (total > 1 && online < total) ? 'partial' : 'ok';
	return {
		list: list,
		total: total,
		online: online,
		offlineNames: offlineNames,
		state: state,
		primary: primary
	};
}

function pickActiveWan(wans, selectedName, fallbackWan) {
	var list = Array.isArray(wans) && wans.length
		? wans
		: (fallbackWan ? [fallbackWan] : []);
	if (!list.length)
		return fallbackWan || null;
	if (selectedName) {
		for (var i = 0; i < list.length; i++) {
			if (list[i] && list[i].name === selectedName)
				return list[i];
		}
	}
	for (var j = 0; j < list.length; j++) {
		if (list[j] && list[j].up)
			return list[j];
	}
	return list[0];
}


var BACKEND_TEXT = {
	'Wired': _('Wired'),
	'Wi-Fi': _('Wi-Fi'),
	'Wired / unidentified': _('Wired / unidentified'),
	'History': _('History'),
	'No encryption': _('No encryption'),
	'Encrypted': _('Encrypted'),
	'Hardware acceleration': _('Hardware acceleration'),
	'NSS hardware acceleration': _('NSS hardware acceleration'),
	'Acceleration disabled': _('Acceleration disabled'),
	'ECM acceleration': _('ECM acceleration'),
	'SFE acceleration': _('SFE acceleration'),
	'Software flow offloading': _('Software flow offloading'),
	'LAN network': _('LAN network'),
	'Fake-IP network': _('Fake-IP network'),
	'External network': _('External network'),
	'LAN host': _('LAN host'),
	'Router itself': _('Router itself'),
	'Invalid import request': _('Invalid import request'),
	'Invalid backup JSON; missing the devices or settings field': _('Invalid backup JSON; missing the devices or settings field'),
	'Failed to write configuration': _('Failed to write configuration'),
	'Unknown action': _('Unknown action'),
	'Missing a valid MAC address': _('Missing a valid MAC address'),
	'Invalid MAC address format': _('Invalid MAC address format'),
	'Failed to save configuration': _('Failed to save configuration'),
	'Invalid request format': _('Invalid request format'),
	'Invalid request parameters': _('Invalid request parameters'),
	'At most 8 interfaces can be monitored': _('At most 8 interfaces can be monitored'),
	'Failed to save configuration; check for a read-only filesystem or permission problem': _('Failed to save configuration; check for a read-only filesystem or permission problem'),
	'Unable to start the system command': _('Unable to start the system command'),
	'Failed to write Device Gateway configuration': _('Failed to write Device Gateway configuration'),
	'Failed to write DHCP configuration': _('Failed to write DHCP configuration'),
	'Failed to synchronize Device Gateway rules; the original configuration was restored': _('Failed to synchronize Device Gateway rules; the original configuration was restored'),
	'Static IP binding removed; the device will use dynamic assignment again': _('Static IP binding removed; the device will use dynamic assignment again'),
	'Enter a valid IPv4 address (for example 192.168.1.100)': _('Enter a valid IPv4 address (for example 192.168.1.100)'),
	'The Device Gateway plugin is currently disabled. Enable it on the Device Gateway page before saving.': _('The Device Gateway plugin is currently disabled. Enable it on the Device Gateway page before saving.'),
	'The selected gateway preset does not exist; refresh and try again': _('The selected gateway preset does not exist; refresh and try again'),
	'Invalid DNS mode': _('Invalid DNS mode'),
	'Custom DNS cannot be empty; enter at least one IPv4 address': _('Custom DNS cannot be empty; enter at least one IPv4 address'),
	'This MAC belongs to a multi-MAC static lease; adjust it separately on the DHCP/DNS page': _('This MAC belongs to a multi-MAC static lease; adjust it separately on the DHCP/DNS page'),
	'Hostname must be a string': _('Hostname must be a string'),
	'Hostnames may only contain letters, digits and hyphens; Chinese characters, spaces and special characters are not allowed (may be left empty)': _('Hostnames may only contain letters, digits and hyphens; Chinese characters, spaces and special characters are not allowed (may be left empty)'),
	'Failed to reload dnsmasq; the original configuration has been restored': _('Failed to reload dnsmasq; the original configuration has been restored'),
	'Failed to update the existing system static lease': _('Failed to update the existing system static lease'),
	'Unable to create the Device Gateway rule': _('Unable to create the Device Gateway rule'),
	'Failed to save Device Gateway configuration': _('Failed to save Device Gateway configuration'),
	'Failed to synchronize rules; the original configuration was preserved': _('Failed to synchronize rules; the original configuration was preserved'),
	'Static IP configuration applied; it will take effect after the device reconnects or renews its lease': _('Static IP configuration applied; it will take effect after the device reconnects or renews its lease'),
	'This MAC belongs to a multi-MAC static lease; edit it on the DHCP/DNS page': _('This MAC belongs to a multi-MAC static lease; edit it on the DHCP/DNS page'),
	'Unable to create the DHCP static lease': _('Unable to create the DHCP static lease'),
	'Failed to reload dnsmasq; the original configuration was restored': _('Failed to reload dnsmasq; the original configuration was restored'),
	'Static IP saved and applied; it will take effect after the device reconnects or renews its lease': _('Static IP saved and applied; it will take effect after the device reconnects or renews its lease'),
	'Current period': _('Current period'),
	'This month': _('This month'),
	'Today': _('Today'),
	'Last 7 days': _('Last 7 days')
};

var BACKEND_PATTERNS = [
	{ re: /^Invalid interface name: (.+)$/, fmt: _('Invalid interface name: %s') },
	{ re: /^Invalid custom DNS address: (.+)$/, fmt: _('Invalid custom DNS address: %s') },
	{ re: /^IP (\S+) is already used by static lease "([^"]+)"$/, fmt: _('IP %s is already used by static lease "%s"') },
	{ re: /^IP (\S+) is already used by Device Gateway rule "([^"]+)"$/, fmt: _('IP %s is already used by Device Gateway rule "%s"') },
	{ re: /^Wi-Fi · (.+)$/, fmt: _('Wi-Fi · %s') },
	{ re: /^USB device (\S+)$/, fmt: _('USB device %s') }
];


function backendText(s) {
	if (typeof s !== 'string')
		return s;
	if (BACKEND_TEXT[s])
		return BACKEND_TEXT[s];
	for (var i = 0; i < BACKEND_PATTERNS.length; i++) {
		var m = s.match(BACKEND_PATTERNS[i].re);
		if (m)
			return BACKEND_PATTERNS[i].fmt.format.apply(BACKEND_PATTERNS[i].fmt, m.slice(1));
	}
	return s;
}

return baseclass.extend({
	uplink: uplink,
	delta: delta,
	cpu: cpu,
	mergeHistory: mergeHistory,
	rateParts: rateParts,
	rate: rate,
	bytes: bytes,
	summarizeWans: summarizeWans,
	pickActiveWan: pickActiveWan,
	backendText: backendText
});
