// Собирает модели в public/models/*.bin. Каждая модель — в своём процессе, поэтому всё готово за время самой долгой.
//   node models/build.mjs            — все
//   node models/build.mjs heart 0.03 — одна, с другим шагом сетки (меньше — подробнее)
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { save } from './sdf.mjs';

const self = fileURLToPath(import.meta.url), here = path.dirname(self), STEP = { heart: 0.025, lungs: 0.03, cell: 0.025, plantcell: 0.025 };
const only = process.argv[2];
if (!only) for (const name of Object.keys(STEP)) spawn(process.execPath, [self, name], { stdio: 'inherit' });
else {
  const t = Date.now(), { pieces, meta } = (await import(`./${only}.mjs`)).default(Number(process.argv[3]) || STEP[only]);
  save(path.join(here, '..', 'public', 'models', `${only}.bin`), pieces, meta);
  console.log(`  ${only}: ${((Date.now() - t) / 1000).toFixed(1)} с`);
}
