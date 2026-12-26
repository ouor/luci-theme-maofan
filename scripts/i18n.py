"""Shared translation helpers: source extraction, .po read/write and .lmo compilation."""
from pathlib import Path
import re
import struct

ROOT = Path(__file__).resolve().parents[1]
# package -> .po base name (must match LUCI_BASENAME-style names used by luci.mk)
CATALOGS = {
	'luci-app-maofan': 'maofan',
	'luci-theme-maofan': 'maofan-theme',
}

_STR = r"""(?:'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)")"""
_CTX = r'(?:\s*,\s*' + _STR + r')?\s*\)'
_SINGLE = re.compile(r'(?<![\w.$])_\(\s*' + _STR + _CTX)
_PLURAL = re.compile(r'(?<![\w.$])N_\([^\'"\n]*?,\s*' + _STR + r'\s*,\s*' + _STR + _CTX)
_TITLE = re.compile(r'"title"\s*:\s*"([^"]+)"')


def _unquote(a, b):
	s = a if a is not None else b
	if s is None:
		return None
	return re.sub(r'\\(.)', lambda m: {'n': '\n', 't': '\t'}.get(m[1], m[1]), s)


def extract(pkg):
	"""Return {(context, msgid, plural): [source files]} in source order."""
	out = {}
	base = ROOT / 'packages' / pkg
	for f in sorted(base.rglob('*'), key=lambda p: p.relative_to(base).as_posix()):
		if f.suffix not in ('.js', '.ut', '.json') or not f.is_file():
			continue
		text = f.read_text(encoding='utf-8')
		ref = f.relative_to(ROOT).as_posix()
		found = []
		if f.suffix == '.json':
			if '/menu.d/' in ref:
				found = [(None, t, None) for t in _TITLE.findall(text)]
		else:
			for m in _SINGLE.finditer(text):
				found.append((_unquote(m[3], m[4]), _unquote(m[1], m[2]), None))
			for m in _PLURAL.finditer(text):
				found.append((_unquote(m[5], m[6]), _unquote(m[1], m[2]), _unquote(m[3], m[4])))
		for key in found:
			refs = out.setdefault(key, [])
			if ref not in refs:
				refs.append(ref)
	return out


def _esc(s):
	return s.replace('\\', '\\\\').replace('"', '\\"').replace('\n', '\\n').replace('\t', '\\t')


def read_po(path):
	"""Return (header, {(context, msgid, plural): [msgstr, ...]})."""
	header, entries = '', {}
	for block in re.split(r'\n\s*\n', path.read_text(encoding='utf-8')):
		cur, e = None, {}
		for line in block.split('\n'):
			m = re.match(r'(msgctxt|msgid_plural|msgid|msgstr(?:\[\d+\])?)\s+"(.*)"\s*$', line)
			if m:
				cur = m[1]
				e[cur] = m[2]
			elif line.startswith('"') and cur:
				e[cur] += line.rstrip()[1:-1]
		if 'msgid' not in e:
			continue
		val = {k: _unquote(v, None) for k, v in e.items()}
		strs = [val[k] for k in sorted(val) if k.startswith('msgstr')]
		if val['msgid'] == '':
			header = strs[0]
		else:
			entries[(val.get('msgctxt'), val['msgid'], val.get('msgid_plural'))] = strs
	return header, entries


def write_po(path, header, messages, entries, nplurals):
	out = ['msgid ""', 'msgstr ""']
	out += ['"%s\\n"' % _esc(line) for line in header.rstrip('\n').split('\n')]
	for key, refs in messages.items():
		ctx, msgid, plural = key
		strs = entries.get(key) or []
		out.append('')
		out += ['#: ' + r for r in refs]
		if ctx:
			out.append('msgctxt "%s"' % _esc(ctx))
		out.append('msgid "%s"' % _esc(msgid))
		if plural:
			out.append('msgid_plural "%s"' % _esc(plural))
			strs = (strs + [strs[-1] if strs else ''] * nplurals)[:nplurals]
			out += ['msgstr[%d] "%s"' % (i, _esc(s)) for i, s in enumerate(strs)]
		else:
			out.append('msgstr "%s"' % _esc(strs[0] if strs else ''))
	path.parent.mkdir(parents=True, exist_ok=True)
	path.write_text('\n'.join(out) + '\n', encoding='utf-8', newline='\n')


def _sfh(data):
	"""Port of sfh_hash() from luci-base/src/lib/lmo.c."""
	M = 0xffffffff
	n = len(data)
	if not n:
		return 0
	h, i = n, 0
	u16 = lambda p: data[p] | (data[p + 1] << 8)
	s8 = lambda p: data[p] - 256 if data[p] > 127 else data[p]
	for _ in range(n >> 2):
		h = (h + u16(i)) & M
		t = ((u16(i + 2) << 11) ^ h) & M
		h = ((h << 16) ^ t) & M
		i += 4
		h = (h + (h >> 11)) & M
	rem = n & 3
	if rem == 3:
		h = (h + u16(i)) & M
		h ^= (h << 16) & M
		h ^= (s8(i + 2) << 18) & M
		h = (h + (h >> 11)) & M
	elif rem == 2:
		h = (h + u16(i)) & M
		h ^= (h << 11) & M
		h = (h + (h >> 17)) & M
	elif rem == 1:
		h = (h + s8(i)) & M
		h ^= (h << 10) & M
		h = (h + (h >> 1)) & M
	h ^= (h << 3) & M
	h = (h + (h >> 5)) & M
	h ^= (h << 4) & M
	h = (h + (h >> 17)) & M
	h ^= (h << 25) & M
	h = (h + (h >> 6)) & M
	return h


def compile_lmo(path):
	"""Compile a .po file like po2lmo. Untranslated entries are left out, so they stay English."""
	header, entries = read_po(path)
	blob, index = b'', []

	def store(key_id, val_id, text):
		nonlocal blob
		raw = text.encode('utf-8')
		index.append((key_id, val_id, len(blob), len(raw)))
		blob += raw + b'\0' * (-len(raw) % 4)

	for line in header.split('\n'):
		if line.lower().startswith('plural-forms: '):
			store(0, 0, line[14:])
	for (ctx, msgid, plural), strs in entries.items():
		for i, s in enumerate(strs):
			if not s:
				continue
			key = (ctx + '\1' if ctx else '') + msgid + ('\2%d' % i if plural else '')
			key_id = _sfh(key.encode('utf-8'))
			if key_id != _sfh(s.encode('utf-8')):
				store(key_id, len(strs), s)
	index.sort(key=lambda e: e[0])
	return blob + b''.join(struct.pack('>4I', *e) for e in index) + struct.pack('>I', len(blob))
