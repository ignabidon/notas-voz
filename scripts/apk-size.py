"""Informa el peso exacto de cada APK como anotación de GitHub Actions. Solo lee el archivo."""
import collections
import os
import sys
import zipfile

for path in sys.argv[1:]:
    groups = collections.Counter()
    for info in zipfile.ZipFile(path).infolist():
        name = info.filename
        if name.startswith('lib/'):
            key = 'lib/' + name.split('/')[1]
        elif '/models/' in name:
            key = 'modelos'
        elif '/vendor/' in name:
            key = 'motor-wasm'
        elif name.endswith('.dex'):
            key = 'dex'
        else:
            key = 'resto'
        groups[key] += info.compress_size
    total = os.path.getsize(path)
    detail = ' · '.join(f'{k}={v}' for k, v in sorted(groups.items()))
    print(f'::notice title=Peso {os.path.basename(path)}::total={total} bytes ({total / 1e6:.1f} MB, {total / 1048576:.1f} MiB) · {detail}')
