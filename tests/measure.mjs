import { chromium } from 'playwright-core'
import { mergePeople, inside, area, foot } from '../web/logic.mjs'
const b = await chromium.launch({ channel: 'chrome' })
try {
  const p = await b.newPage()
  await p.goto('http://127.0.0.1:4610')
  for (const [src, m] of [
    ['crowd', 1],
    ['crowd', 1],
    ['street0', 2],
    ['street1', 3],
    ['street2', 4],
    ['street3', 5],
    ['props0', 6],
    ['props1', 6],
    ['props2', 8],
    ['props3', 8],
    ['archive0', 7],
    ['archive4', 9],
  ]) {
    const r = await p.evaluate(
      async ({ src, m }) => {
        const t = performance.now(),
          img = new Image(),
          match = src.match(/^([a-z]+)(\d)$/),
          n = !match ? 1 : match[1] === 'archive' ? 3 : 2,
          i = +match?.[2] || 0
        img.src = '/art/' + (match?.[1] || src) + '.png'
        await img.decode()
        const c = document.createElement('canvas'),
          w = img.width / n,
          h = img.height / n,
          k = Math.min(1, 1600 / w)
        c.width = Math.round(w * k)
        c.height = Math.round(h * k)
        c.getContext('2d').drawImage(
          img,
          w * (i % n),
          h * Math.floor(i / n),
          w,
          h,
          0,
          0,
          c.width,
          c.height,
        )
        const res = await fetch('/api/analyze?mode=' + m, {
          method: 'POST',
          headers: { 'X-Jiang-An': '1' },
          body: await new Promise((resolve) => c.toBlob(resolve, 'image/jpeg', 0.92)),
        })
        return { ...(await res.json()), total: Math.round(performance.now() - t) }
      },
      { src, m },
    )
    if (r.error) {
      console.log(r.error)
      continue
    }
    const ps = mergePeople(r)
    console.log(src, {
      ms: [r.elapsed, r.total],
      people: ps.length,
      roi: ps.filter((b) => inside(foot(b), area)).length,
      poses: r.poses.map((x) => x.label),
      objects: r.objects.map((o) => o.label).filter((o) => o !== 'person'),
      classes: r.labels,
    })
  }
} finally {
  await b.close()
}
