import fs from 'node:fs'
import { build } from 'esbuild'
export const root = '提交-密集版/01-大客流风险识别与预警'
const prog = root + '/01-离线程序/'
const read = (p) => fs.readFileSync(p, 'utf8'),
  cut = (p, a, b) => {
    const t = read(p)
    if (t.indexOf(a) < 0 || t.indexOf(b, t.indexOf(a)) < 0) throw Error(a)
    return t.slice(t.indexOf(a), t.indexOf(b, t.indexOf(a)))
  }
const parts = [
  read('web/dense.mjs'),
  cut('native/fuse.mjs', 'export function overlap', '// Sparse frames').replace(
    "const category = (b) => (['car', 'truck', 'bus'].includes(b.label) ? 'auto' : b.label)",
    'const category = (b) => b.label',
  ),
  cut('web/logic.mjs', 'export function inside', 'export function mergePeople'),
  cut('web/logic.mjs', 'export const foot', 'export const kind'),
  cut('web/logic.mjs', 'export const level', 'export const inWindow'),
  cut('web/logic.mjs', 'export function forecast', 'export const normalConfig'),
  cut('web/media.mjs', 'export function canvas', 'export async function infer'),
  cut('web/media.mjs', 'export function download', 'export async function exportImages'),
  cut('web/media.mjs', 'export function heat', 'export function render'),
]
fs.writeFileSync('submission01/src/core.mjs', 'const cache=new Map()\n' + parts.join('\n'))
for (const f of ['ui.jsx', 'ui.css', 'counter.mjs', 'core.mjs', 'Crowd.mm', 'build.sh'])
  fs.copyFileSync('submission01/src/' + f, prog + 'src/' + f)
fs.copyFileSync('submission01/src/index.html', prog + 'app/index.html')
await build({
  entryPoints: ['submission01/src/ui.jsx'],
  outfile: prog + 'app/ui.js',
  bundle: true,
  jsx: 'automatic',
  target: ['chrome110', 'safari17'],
  minify: true,
  legalComments: 'external',
  define: { 'process.env.NODE_ENV': '"production"' },
})
