import { build } from 'esbuild'
import { mkdirSync, cpSync, existsSync, readdirSync, unlinkSync, readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
const dir = process.env.BUILD_DIR || 'dist'
mkdirSync(dir, { recursive: true })
cpSync('public', dir, { recursive: true })
for (const f of readdirSync(dir))
  if (/^(analyze|archive|chunk|radar|city|replay)-[A-Z0-9]{8}\.js(\.LEGAL\.txt)?$/.test(f))
    unlinkSync(dir + '/' + f)
// Embed only measured aggregates in the UI; no photos or per-image metadata.
const latestPath = process.env.KIT_REPORT || 'docs/界面联测/recheck-holdout.json'
let latestRun = null
if (existsSync(latestPath)) {
  const { date, totals, rank } = JSON.parse(readFileSync(latestPath))
  latestRun = {
    name: process.env.KIT_REPORT ? 'portable' : 'ui-recheck',
    date,
    ...totals,
    searchMS: Math.max(...rank.map((q) => q.ms)),
  }
}
await build({
  entryPoints: ['web/main.jsx', 'web/admin.jsx'],
  outdir: dir,
  external: ['/art/*'],
  minify: true,
  bundle: true,
  splitting: true,
  format: 'esm',
  target: 'es2022',
  jsx: 'automatic',
  legalComments: 'external',
  define: { 'process.env.NODE_ENV': '"production"', __LATEST_RUN__: JSON.stringify(latestRun) },
})
if (process.platform === 'darwin' && process.env.WEB_ONLY !== '1') {
  execFileSync('shasum', ['-a', '256', '-c', 'models/v2.sha256'], { stdio: 'inherit' })
  execFileSync('sh', ['native/build-plus.sh'], { stdio: 'inherit' })
  mkdirSync('.runtime/cache', { recursive: true })
  execFileSync(
    'swiftc',
    ['-O', '-module-cache-path', '.runtime/cache', 'native/Vision.swift', '-o', '.runtime/vision'],
    { stdio: 'inherit' },
  )
}
if (
  process.platform === 'darwin' &&
  existsSync('models/YOLOv3FP16.mlmodel') &&
  !existsSync('.runtime/Detector.mlmodelc')
) {
  execFileSync('shasum', ['-a', '256', '-c', 'models/SHA256SUMS'], { stdio: 'inherit' })
  execFileSync('.runtime/vision', ['--compile'], { stdio: 'inherit' })
}
