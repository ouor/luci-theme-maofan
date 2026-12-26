from pathlib import Path, PurePosixPath as P
import tarfile
import json
import re

UC_IMPORT_RE = re.compile(r'''from\s+['"](\./[^'"]+\.uc)['"]''')

root = Path(__file__).resolve().parents[1]
for pkg in sorted((root / 'dist').glob('*.ipk')):
	with tarfile.open(pkg) as t:
		with tarfile.open(fileobj=t.extractfile('./data.tar.gz')) as d:
			members = {str(P(m.name)): m for m in d.getmembers()}
			for name, m in members.items():
				assert '..' not in P(name).parts and not P(name).is_absolute()
				if not m.isfile():
					continue
				assert all(str(parent) in members for parent in P(name).parents if str(parent) != '.'), (pkg, name)
				if m.mode & 0o111 or name.endswith(('.js', '.uc', '.ut')) or name.startswith('etc/'):
					assert b'\r' not in d.extractfile(m).read(), f'{pkg.name}: {name} has CRLF line endings'
				if name.endswith('.json'):
					json.loads(d.extractfile(m).read())
				if name.endswith('.uc'):
					src = d.extractfile(m).read().decode('utf-8', errors='replace')
					base_dir = P(name).parent
					for rel in UC_IMPORT_RE.findall(src):
						dep = str(base_dir / rel[2:])
						assert dep in members, f'{pkg.name}: {name} imports missing local module {dep}'
				if (
					'libexec/rpcd/' in name
					or name.endswith('maofan-run')
					or '/uci-defaults/' in name
					or 'etc/init.d/' in name
				):
					assert m.mode == 0o755, (name, oct(m.mode))
	print('OK', pkg.name)
