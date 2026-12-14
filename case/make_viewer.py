"""Собирает страницу 3D-просмотра браслета из out/preview/<деталь>/<материал>.stl, out/meta.json и out/renders/*.jpg.

    .venv/Scripts/python make_viewer.py

Пишет:
  out/viewer.html                          — тело страницы для Claude Artifact (обёртку добавляет сервис)
  out/full.html                            — полный HTML для локального просмотра и фото-рендеров
  ../geoshag-server/public/band/index.html — страница на сайте ГеоШаг (/band/)
Модели вшиваются в страницу (плоский массив вершин float32 в base64): страница — один файл.
"""
import base64
import json
from pathlib import Path
import numpy as np
import trimesh

HERE = Path(__file__).parent
OUT = HERE / 'out'
SITE = HERE.parent / 'geoshag-server' / 'public' / 'band' / 'index.html'

parts = {}
for part_dir in sorted((OUT / 'preview').iterdir()):
    parts[part_dir.name] = {}
    for f in sorted(part_dir.glob('*.stl')):
        m = trimesh.load(f)
        parts[part_dir.name][f.stem] = base64.b64encode(m.vertices[m.faces].astype(np.float32).reshape(-1).tobytes()).decode('ascii')
renders = {f.stem: 'data:image/jpeg;base64,' + base64.b64encode(f.read_bytes()).decode('ascii') for f in sorted((OUT / 'renders').glob('*.jpg'))}

data = {'meta': json.loads((OUT / 'meta.json').read_text(encoding='utf-8')), 'parts': parts}
body = (HERE / 'viewer_template.html').read_text(encoding='utf-8')
body = body.replace('/*DATA*/', json.dumps(data)).replace('/*RENDERS*/', json.dumps(renders))
full = ('<!doctype html>\n<html lang="ru">\n<head>\n<meta charset="utf-8">\n'
        '<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">\n'
        '<style>body{margin:0}[hidden]{display:none!important}</style>\n</head>\n<body>\n' + body + '\n</body>\n</html>\n')
(OUT / 'viewer.html').write_text(body, encoding='utf-8')
(OUT / 'full.html').write_text(full, encoding='utf-8')
SITE.parent.mkdir(parents=True, exist_ok=True)
SITE.write_text(full, encoding='utf-8')
print(f'страница {len(full) / 1e6:.2f} МБ, фото: {", ".join(renders) or "нет"}')
