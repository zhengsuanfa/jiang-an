import { crop, photo, infer } from './media.mjs'
import { cell } from './lesson.mjs'
import { kind } from './logic.mjs'
import { places } from './records.mjs'

export const labels = ['行人', '车辆', '箱包']
export const colors = ['#45e9db', '#ffb75e', '#b39aff']
export function family(b) {
  if (b.label === 'person') return 0
  if (kind(b)) return 1
  if (['backpack', 'handbag', 'suitcase'].includes(b.label)) return 2
  return -1
}

// Same source, crop, JPEG encoding and detection endpoint as the workbench.
export async function replayImage(row) {
  if (row.source === 'coco') return photo('/api/replay/' + row.id + '.jpg')
  return row.cell == null ? photo(row.id) : cell(row.sheet, row.cell)
}
export async function measure(row, img) {
  const input = crop(img || (await replayImage(row)))
  const r = await infer(input, row.mode)
  if (!r.model || !Array.isArray(r.objects)) throw Error('未取得本机推理结果')
  const boxes = r.objects
    .filter((b) => family(b) >= 0)
    .map(({ label, rect, score }) => ({ label, rect, score }))
  return { model: r.model, ms: r.elapsed, total: r.total, boxes }
}

export function summarize(r) {
  const totals = [0, 0, 0]
  for (const b of r.boxes) {
    const i = family(b)
    if (i >= 0) totals[i]++
  }
  const top = totals.indexOf(Math.max(...totals))
  return { ...r, totals, top: totals[top] ? top : -1 }
}

// Fixed, interleaved inspection order, not a time series or real coordinates.
export function playlist(ai, coco) {
  const rows = []
  const size = ai.length + coco.length
  let a = 0,
    c = 0
  for (let i = 0; i < size; i++) {
    const r = a < Math.ceil(((i + 1) * ai.length) / size) ? ai[a++] : coco[c++]
    const slot = 1 + ((i * 5) % 9)
    rows.push({ ...summarize(r), slot, place: places[slot] })
  }
  return rows
}
