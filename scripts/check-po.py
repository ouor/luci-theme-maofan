#!/usr/bin/env python3
"""Fail when a catalog is out of date, a placeholder differs, or non-English text is hardcoded."""
import re
import sys
import i18n

FORMAT = re.compile(r'%(?:%|[-+ 0#]*\d*(?:\.\d+)?[a-zA-Z])')
COMPLETE = {'ko'}
errors = []

for pkg, name in i18n.CATALOGS.items():
	messages = i18n.extract(pkg)
	po = i18n.ROOT / 'packages' / pkg / 'po'
	for path in [po / 'templates' / (name + '.pot')] + sorted(po.glob('*/' + name + '.po')):
		lang = path.parent.name
		_, entries = i18n.read_po(path)
		if list(entries) != list(messages):
			errors.append(f'{lang}/{path.name}: out of date, run scripts/update-po.py')
		if lang == 'templates':
			continue
		for key, strs in entries.items():
			if not strs or not all(strs):
				if lang in COMPLETE:
					errors.append(f'{lang}/{path.name}: untranslated: {key[1]}')
				continue
			for s in strs:
				if FORMAT.findall(s) != FORMAT.findall(key[1]):
					errors.append(f'{lang}/{path.name}: placeholders differ: {key[1]} -> {s}')

HARDCODED = re.compile('[\u3131-\u318e\uac00-\ud7a3\u4e00-\u9fff]')
# Guest SSID names people actually use; matched against data, never displayed.
ALLOWED = ('访客',)
for path in sorted((i18n.ROOT / 'packages').rglob('*')):
	if path.suffix not in ('.js', '.uc', '.ut', '.json', '.css', '.sh') and path.parent.name != 'libexec':
		continue
	if not path.is_file():
		continue
	for no, line in enumerate(path.read_text(encoding='utf-8').split('\n'), 1):
		for word in ALLOWED:
			line = line.replace(word, '')
		if HARDCODED.search(line):
			errors.append(f'{path.relative_to(i18n.ROOT).as_posix()}:{no}: hardcoded non-English text')

print('\n'.join(errors) or 'OK translations')
sys.exit(bool(errors))
