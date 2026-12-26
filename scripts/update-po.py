#!/usr/bin/env python3
"""Sync the .pot templates and every po/<lang>/*.po with the strings used in the sources.

Existing translations are kept, new strings are added empty, unused ones are dropped.
"""
import re
import i18n

for pkg, name in i18n.CATALOGS.items():
	messages = i18n.extract(pkg)
	po = i18n.ROOT / 'packages' / pkg / 'po'
	i18n.write_po(po / 'templates' / (name + '.pot'), 'Content-Type: text/plain; charset=UTF-8', messages, {}, 2)
	for path in sorted(po.glob('*/' + name + '.po')):
		header, entries = i18n.read_po(path)
		by_id = {k[1]: v for k, v in entries.items()}
		merged = {k: entries.get(k) or by_id.get(k[1], []) for k in messages}
		n = int(re.search(r'nplurals=(\d+)', header)[1])
		i18n.write_po(path, header, messages, merged, n)
		print(path.parent.name, name, sum(1 for v in merged.values() if v and all(v)), '/', len(messages))
