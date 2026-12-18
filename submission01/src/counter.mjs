import { fuse, foot, loadFile, jpeg, crop, photo, smallPeople, denseMerge } from './core.mjs'

async function detect(image, tile = false) {
  const headers = { 'X-JA01': '1' }
  if (tile) headers['X-JA01-Tile'] = '1'
  const response = await fetch('/count', { method: 'POST', headers, body: await jpeg(image) })
  if (!response.ok) throw Error('推理失败，请检查图片或重启离线程序')
  return response.json()
}

// Locate high-occupancy neighborhoods from the detector's unfiltered proposals.
// Those proposals guide the scan; they are NOT used directly as the final count.
function windows(image, proposals) {
  const W = image.width,
    H = image.height,
    people = smallPeople(proposals, W / H)
  // Repeated low-score proposals on distant background texture alone are
  // insufficient. Require both spatial support and a high-confidence core.
  if (people.length < 36 || people.filter((b) => b.score >= 0.35).length < 16 || Math.min(W, H) < 260)
    return []
  const side = Math.min(W, H, Math.max(160, Math.round(Math.max(W, H) * 0.24)))
  const cols = Math.ceil((W - side) / (0.8 * side)) + 1,
    rows = Math.ceil((H - side) / (0.8 * side)) + 1
  const tiles = []
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      const left = Math.round(((W - side) * i) / Math.max(1, cols - 1)),
        top = Math.round(((H - side) * j) / Math.max(1, rows - 1))
      const hits = people.filter(({ rect: [x, y, w, h] }) => {
        const x0 = (x + w * 0.5) * W - left,
          y0 = (y + h * 0.5) * H - top
        return x0 > -0.3 * side && x0 < 1.3 * side && y0 > -0.3 * side && y0 < 1.3 * side
      }).length
      if (hits) tiles.push({ left, top, side, hits })
    }
  return tiles.sort((a, b) => b.hits - a.hits).slice(0, 18)
}

export async function count(input, progress = () => {}) {
  const start = performance.now()
  const image = typeof input === 'string' ? crop(await photo(input)) : await loadFile(input)
  const model = await detect(image)
  return scanDense(image, model, detect, progress, start)
}

// Shared by the portable ten-topic kit when the optional Apple model isn't present.
export async function scanDense(image, model, detect, progress = () => {}, start = performance.now()) {
  const { width: W, height: H } = image
  const base = fuse(model, 0.36)
  const tiles = windows(image, model.objects.concat(model.other))
  const extras = []
  let elapsed = model.elapsed
  for (const [i, { left, top, side }] of tiles.entries()) {
    progress(i + 1, tiles.length)
    const result = await detect(crop(image, [left / W, top / H, side / W, side / H]), true)
    elapsed += result.elapsed
    const threshold = result.objects.filter((b) => b.score >= 0.26).length >= 5 ? 0.22 : 0.35
    for (const {
      score,
      rect: [x, y, w, h],
    } of result.objects) {
      if (
        score < threshold ||
        (x < 0.015 && left > 0) ||
        (y < 0.015 && top > 0) ||
        (x + w > 0.985 && left + side < W) ||
        (y + h > 0.985 && top + side < H)
      )
        continue
      extras.push({
        label: 'person',
        score,
        rect: [(left + x * side) / W, (top + y * side) / H, (w * side) / W, (h * side) / H],
      })
    }
  }
  const boxes = tiles.length ? denseMerge(base, extras, W / H, 0.22) : base
  const points = boxes.map(foot)
  return {
    boxes,
    points,
    image,
    elapsed,
    denseTiles: tiles.length,
    total: Math.ceil(performance.now() - start),
  }
}
