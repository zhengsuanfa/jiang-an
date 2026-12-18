// Coarse shape proposals only. No classifier score, automatic decision or identity.
export function proposals(pixels, w, h, mode) {
  const mask = new Uint8Array(w * h),
    gray = new Uint8Array(w * h)
  for (let i = 0; i < mask.length; i++) {
    const j = i * 4,
      r = pixels[j],
      g = pixels[j + 1],
      b = pixels[j + 2],
      hi = Math.max(r, g, b),
      lo = Math.min(r, g, b)
    gray[i] = (r * 3 + g * 6 + b) / 10
    mask[i] =
      mode === 6
        ? Number(gray[i] > 105 && hi - lo < 37)
        : Number(
            r > 90 &&
              r > g * 1.05 &&
              r < g * 1.32 &&
              g > b * 1.045 &&
              g > 60 &&
              r - b > 23 &&
              r - b < 155,
          )
  }
  const todo = new Int32Array(w * h),
    out = []
  for (let root = 0; root < mask.length; root++) {
    if (!mask[root]) continue
    let n = 1,
      x0 = w,
      y0 = h,
      x1 = 0,
      y1 = 0,
      sx = 0,
      sy = 0,
      sxy = 0,
      sxx = 0,
      syy = 0,
      lum = 0
    todo[0] = root
    mask[root] = 0
    for (let k = 0; k < n; k++) {
      const i = todo[k],
        x = i % w,
        y = Math.floor(i / w)
      sx += x
      sy += y
      sxy += x * y
      sxx += x * x
      syy += y * y
      lum += gray[i]
      x0 = Math.min(x0, x)
      x1 = Math.max(x1, x)
      y0 = Math.min(y0, y)
      y1 = Math.max(y1, y)
      for (let j of [i + 1, i - 1, i + w, i - w]) {
        if (
          !mask[j] ||
          Math.abs((j % w) - x) > 1 ||
          Math.abs(gray[i] - gray[j]) > (mode === 6 ? 26 : 30)
        )
          continue
        mask[j] = 0
        todo[n++] = j
      }
    }
    const W = x1 - x0 + 1,
      H = y1 - y0 + 1,
      fill = n / (W * H)
    if (n < 0.001 * w * h || x0 === 0 || x1 === w - 1 || (mode === 6 && y0 === 0) || y1 === h - 1)
      continue
    if (mode === 8) {
      if (n < 0.072 * w * h || W / H < 0.5 || W / H > 2.4 || fill < 0.53 || H < h * 0.25) continue
    } else {
      const a = sxx / n - (sx / n) ** 2,
        b = syy / n - (sy / n) ** 2,
        c = sxy / n - (sx / n) * (sy / n),
        d = Math.hypot(a - b, 2 * c)
      const L = Math.sqrt(6 * (a + b + d)),
        D = Math.sqrt(6 * Math.max(0.01, a + b - d))
      if (
        L < Math.min(w, h) * 0.18 ||
        D < 2.3 ||
        L / D < 3.35 ||
        L / D > 19 ||
        n / (L * D) < 0.57 ||
        n > 0.065 * w * h
      )
        continue
      // Compare both long sides against the object, independent of orientation.
      const theta = 0.5 * Math.atan2(2 * c, a - b),
        u = Math.cos(theta),
        v = Math.sin(theta)
      let edges = 0
      for (const side of [-1, 1])
        for (let k = -6; k <= 6; k++) {
          let l = (L * k) / 16,
            o = side * D * 0.73
          const x = Math.round(sx / n + u * l - v * o),
            y = Math.round(sy / n + v * l + u * o)
          if (x >= 0 && x < w && y >= 0 && y < h && Math.abs(gray[y * w + x] - lum / n) > 22) edges++
        }
      if (edges < 12) continue
    }
    out.push({
      rect: [x0 / w, y0 / h, W / w, H / h],
      label: mode === 6 ? 'elongated' : 'parcelShape',
      area: n,
    })
  }
  return out.sort((a, b) => b.area - a.area).slice(0, 3)
}
export function inspectShape(img, mode) {
  const c = document.createElement('canvas'),
    k = Math.min(1, 400 / Math.max(img.width, img.height))
  c.width = Math.round(img.width * k)
  c.height = Math.round(img.height * k)
  const ctx = c.getContext('2d')
  ctx.drawImage(img, 0, 0, c.width, c.height)
  return proposals(ctx.getImageData(0, 0, c.width, c.height).data, c.width, c.height, mode)
}
