import { existsSync, readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'

// Local precomputed inspection results only. Never consult events, user uploads or annotations.
const sources = new Map()
export function replayData() {
  const ai = JSON.parse(readFileSync('public/replay-ai.json'))
  const file = '.runtime/replay/coco.json'
  const batch = existsSync(file) ? JSON.parse(readFileSync(file)) : null
  const coco = []
  for (const item of batch?.rows || []) {
    if (!/^\d{12}$/.test(item.id) || item.license !== 'CC BY 2.0' || !existsSync(path(item.id))) continue
    sources.set(item.id, item.digest)
    coco.push(item)
  }
  return { ai: ai.rows, coco, dates: { ai: ai.start, coco: batch?.start } }
}
const path = (id) => '.runtime/bench/images/' + id + '.jpg'
export function replaySample(id) {
  if (!sources.has(id)) return null
  const bytes = readFileSync(path(id))
  if (createHash('sha256').update(bytes).digest('hex') !== sources.get(id)) return null
  return bytes
}
