import {
  WebGLRenderer,
  OrthographicCamera,
  Scene,
  RingGeometry,
  MeshBasicMaterial,
  DoubleSide,
  Mesh,
  CylinderGeometry,
  AdditiveBlending,
  Group,
} from 'three'
// Lightweight, non-geographic 3D beacon. The selectable controls remain accessible HTML.
export function attach(el, color) {
  const canvas = document.createElement('canvas'),
    gl = canvas.getContext('webgl2', { alpha: true, antialias: true })
  if (!gl) return () => {}
  const renderer = new WebGLRenderer({ canvas, context: gl, alpha: true, antialias: true })
  renderer.setSize(320, 200, false)
  el.append(canvas)
  const scene = new Scene(),
    cam = new OrthographicCamera(-1.6, 1.6, 1, -1, 0.1, 30)
  cam.position.set(0, 5, 9)
  cam.lookAt(0, 0, 0)
  const group = new Group()
  scene.add(group)
  function add(geo, opacity) {
    const o = new Mesh(
      geo,
      new MeshBasicMaterial({
        color,
        opacity,
        transparent: true,
        side: DoubleSide,
        blending: AdditiveBlending,
        depthWrite: false,
      }),
    )
    group.add(o)
    return o
  }
  const waves = [0, 1].map(() => {
    const r = add(new RingGeometry(0.983, 1, 100), 1)
    r.rotation.x = -Math.PI / 2
    return r
  })
  const band = add(new CylinderGeometry(0.75, 0.75, 0.11, 90, 1, true), 0.34)
  band.position.y = 0.055
  const arc = add(new RingGeometry(0.8, 0.84, 90, 1, 0, 2.2), 1)
  arc.rotation.x = -Math.PI / 2
  let frame
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches
  function draw(now) {
    if (!still) frame = requestAnimationFrame(draw)
    if (document.hidden) return
    group.rotation.y = now * 0.001
    waves.forEach((r, i) => {
      let t = (now / 2400 + i * 0.5) % 1
      r.scale.setScalar(0.57 + t * 0.86)
      r.material.opacity = (1 - t) * 0.98
    })
    renderer.render(scene, cam)
  }
  draw(800)
  return () => {
    cancelAnimationFrame(frame)
    group.children.forEach((m) => {
      m.material.dispose()
      m.geometry.dispose()
    })
    renderer.dispose()
    renderer.forceContextLoss()
    canvas.remove()
  }
}
