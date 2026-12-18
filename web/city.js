import {
  WebGLRenderer,
  OrthographicCamera,
  Scene,
  Color,
  FogExp2,
  Vector3,
  BoxGeometry,
  Mesh,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  ShaderMaterial,
  PlaneGeometry,
  DoubleSide,
} from 'three'
import { markers } from './records.mjs'
// Architectural illustration only. Never generate events, people or traffic from this scene.
export function mount(host) {
  const canvas = document.createElement('canvas')
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: false })
  if (!gl) throw Error('WebGL unavailable')
  const renderer = new WebGLRenderer({ canvas, context: gl, antialias: true })
  renderer.setPixelRatio(Math.min(1.5, devicePixelRatio))
  host.prepend(canvas)
  const scene = new Scene(),
    camera = new OrthographicCamera(-12, 12, 12, -12, 0.1, 200)
  scene.background = new Color(0x061526)
  scene.fog = new FogExp2(0x071933, 0.018)
  const cube = new BoxGeometry(),
    base = new MeshBasicMaterial({ vertexColors: false })
  const lights = [],
    buildings = []
  function block(x, y, z, w, h, d, color, angle = 0, building = false) {
    const mat = new Matrix4()
      .makeRotationY(angle)
      .scale(new Vector3(w, h, d))
      .setPosition(x, y + h / 2, z)
    ;(building ? buildings : lights).push([mat, new Color(color)])
  }
  function line(x, z, X, Z, y, width, color, h = 0.018) {
    block(
      (x + X) / 2,
      y,
      (z + Z) / 2,
      Math.hypot(X - x, Z - z) + 0.009,
      h,
      width,
      color,
      Math.atan2(z - Z, X - x),
    )
  }
  let seed = 57
  const rng = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const bank = (z) => 6 + Math.sin(z * 0.19) * 1.72 + z * 0.25
  const clock = { value: 0 }
  const water = new Mesh(
    new PlaneGeometry(140, 140),
    new ShaderMaterial({
      uniforms: { t: clock },
      side: DoubleSide,
      vertexShader:
        'varying vec2 v;void main(){v=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `varying vec2 v;uniform float t;
 void main(){
 float z=-v.y, d=v.x-6.-sin(z*.19)*1.72-z*.25;
 float shade=exp(-abs(d)*.67)+exp(-abs(d-5.8)*.73);
 float wave=sin(z*45.+t*1.3+sin(v.x*5.+t*.42)+sin(z*11.2+v.x));
 float line=pow(max(0.,wave),13.)*(.5+.5*sin(v.x*7.-z*2.3-t));
 vec3 c=vec3(.015,.122,.204)+vec3(.01,.18,.23)*shade+line*vec3(.018,.18,.225);
 gl_FragColor=vec4(c,1.);}`,
    }),
  )
  water.rotation.x = -Math.PI / 2
  water.position.y = -0.13
  scene.add(water)
  for (let z = -50; z < 50; z += 0.35) {
    const x = bank(z)
    block(x - 35, -0.11, z, 70, 0.1, 0.36, 0x0f2c44)
    block(x + 40.8, -0.11, z, 70, 0.1, 0.36, 0x0c263e)
    for (const k of [-0.06, -0.45, 5.82, 6.13])
      line(x + k, z, bank(z + 0.35) + k, z + 0.35, 0.016, 0.046, k > 0 ? 0x3d96b8 : 0x51d6ec)
  }
  for (let z = -36; z < 36; z += 2.5) {
    const x = bank(z)
    line(-45, z, x - 0.55, z, 0.013, 0.18, 0x174466)
    line(-45, z, x - 0.55, z, 0.032, 0.022, 0x54a6bc)
    for (let j = -17; j < 14; ++j) {
      const a = j * 2.25
      if (a + 2.35 > Math.min(x, bank(z + 2.5)) - 0.55 && a < Math.max(x, bank(z + 2.5)) + 6.5) continue
      line(a, z, a, z + 2.5, 0.03, 0.036, 0x4186a8)
      for (let i = 0; i < 4; i++) {
        const bx = a + 0.6 + (i % 2) * 1.03,
          bz = z + 0.68 + Math.floor(i / 2) * 1.13
        if (rng() < 0.09) continue
        const tall = bx > 9 || Math.hypot(bx + 2, bz + 2) < 5 || bz < -9
        const h = 0.22 + rng() * 0.35 + Math.pow(rng(), 4) * (tall ? 4.2 : 1.1)
        const w = 0.46 + rng() * 0.49,
          d = 0.52 + rng() * 0.49
        block(bx, 0, bz, w, h, d, 0, 0, true)
        block(bx, h, bz, w + 0.01, 0.025, d + 0.01, h > 2.5 ? 0x58e3f0 : 0x306789)
        if (h > 1.85) {
          block(bx, h + 0.03, bz, w * 0.63, 0.16, d * 0.66, 0x197091)
          block(bx, h + 0.19, bz, w * 0.55, 0.027, d * 0.55, 0x56cbe0)
        }
      }
      if (rng() < 0.34) line(a + 0.2, z, a + 1.72, z, 0.057, 0.053, 0xf9bb71)
    }
  }
  // Elevated suspension bridges.
  for (const z of [-5, 7]) {
    const a = bank(z) - 0.7
    block(a + 3.6, 0.35, z, 8.4, 0.14, 0.83, 0x578796)
    for (const side of [-0.38, 0.38]) {
      const k = z + side
      line(a - 0.6, k, a + 7.8, k, 0.51, 0.06, 0xffcb81)
      for (const x of [a + 1.35, a + 5.85]) {
        block(x, 0, k, 0.13, 2.2, 0.13, 0x90ecff)
        for (let j = -5; j <= 5; j++) {
          if (!j) continue
          const w = j * 0.37
          const cable = new Matrix4()
            .makeRotationZ(Math.atan2(-1.63, w))
            .scale(new Vector3(Math.hypot(w, 1.63), 0.028, 0.03))
            .setPosition(x + w / 2, 1.34, k)
          lights.push([cable, new Color(0x8addeb)])
        }
      }
    }
  }
  const towerMaterial = new ShaderMaterial({
    uniforms: { t: clock },
    vertexShader: `varying vec3 p;varying vec3 n;varying vec3 id;
 void main(){p=(instanceMatrix*vec4(position,1.)).xyz;n=normal;id=instanceMatrix[3].xyz;
 gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
    fragmentShader: `varying vec3 p;varying vec3 n;varying vec3 id;uniform float t;
 void main(){
 float hash=fract(sin(dot(floor(p*vec3(7.,6.,7.)),vec3(42.3,91.7,53.1)))*3793.1);
 float u=abs(n.x)>.5?p.z:p.x;
 float wnd=step(.34,fract(u*7.))*step(.5,fract(p.y*6.))*step(.57,hash);
 vec3 lamp=hash>.94?vec3(1.,.69,.33):vec3(.20,.69,.9);
 vec3 c=mix(vec3(.025,.112,.207),vec3(.031,.25,.4),p.y*.25+.3+.2*n.z);
 c+=wnd*lamp*(.34+.3*hash);
 c+=vec3(.04,.18,.22)*pow(clamp(p.y/(2.*id.y),0.,1.),4.);
 gl_FragColor=vec4(mix(c,vec3(.03,.09,.16),smoothstep(11.,33.,length(p.xz))),1.);}`,
  })
  for (const [list, material] of [
    [buildings, towerMaterial],
    [lights, base],
  ]) {
    const mesh = new InstancedMesh(cube, material, list.length)
    list.forEach(([mat, c], i) => {
      mesh.setMatrixAt(i, mat)
      if (material === base) mesh.setColorAt(i, c)
    })
    mesh.frustumCulled = false
    scene.add(mesh)
  }
  let manual = false,
    sweep = 0
  let angle = 0.39,
    pitch = 0.79,
    zoom = 1,
    start,
    raf,
    prev = -1000,
    width,
    height
  const resize = new ResizeObserver(() => {
    width = host.clientWidth
    height = host.clientHeight
    if (width && height) renderer.setSize(width, height, false)
  })
  resize.observe(host)
  const reset = () => {
    manual = false
    sweep = 0
    angle = 0.39
    pitch = 0.79
    zoom = 1
  }
  function scale(v) {
    manual = true
    zoom = Math.min(2.5, Math.max(0.75, v))
  }
  canvas.onpointerdown = (e) => {
    manual = true
    canvas.setPointerCapture(e.pointerId)
    start = [e.clientX, e.clientY, angle, pitch]
  }
  canvas.onpointermove = (e) => {
    if (!start) return
    angle = start[2] - (e.clientX - start[0]) * 0.006
    pitch = Math.max(0.39, Math.min(1.37, start[3] + (e.clientY - start[1]) * 0.005))
  }
  canvas.onlostpointercapture = () => (start = null)
  canvas.onwheel = (e) => {
    e.preventDefault()
    scale(zoom * Math.exp(-e.deltaY * 0.001))
  }
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  const projected = new Vector3()
  function draw(t) {
    raf = requestAnimationFrame(draw)
    if (!height || !width || document.hidden || t - prev < (start ? 16 : reduced ? 150 : 50)) return
    if (!reduced && !manual && host.dataset.sweep === 'on') {
      sweep += Math.min(t - prev, 80) * 0.00015
      angle = 0.39 + 0.3 * Math.sin(sweep)
    }
    prev = t
    const w = Math.max(12, (10 * width) / height) / zoom,
      h = (w * height) / width
    camera.left = -w
    camera.right = w
    camera.top = h
    camera.bottom = -h
    camera.updateProjectionMatrix()
    camera.position.set(
      36 * Math.cos(pitch) * Math.sin(angle),
      36 * Math.sin(pitch),
      36 * Math.cos(pitch) * Math.cos(angle),
    )
    camera.lookAt(0, 0, 0)
    clock.value = reduced ? 0 : t * 0.001
    renderer.render(scene, camera)
    for (const btn of host.querySelectorAll('[data-slot]')) {
      const [x, y] = markers[+btn.dataset.slot]
      projected.set((x - 50) * 0.21, 1, (y - 51) * 0.22).project(camera)
      btn.style.left = (1 + projected.x) * 50 + '%'
      btn.style.top = (1 - projected.y) * 50 + '%'
    }
  }
  draw(0)
  return {
    reset,
    zoom: (d) => scale(zoom + d),
    dispose() {
      cancelAnimationFrame(raf)
      resize.disconnect()
      scene.traverse((o) => {
        if (o.isInstancedMesh) o.dispose()
        o.geometry?.dispose()
        o.material?.dispose()
      })
      renderer.dispose()
      canvas.remove()
    },
  }
}
