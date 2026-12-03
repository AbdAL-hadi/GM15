import * as THREE from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true })
renderer.transmissionResolutionScale = .5
renderer.toneMapping = THREE.ACESFilmicToneMapping
renderer.toneMappingExposure = 1.35
globalThis.document.body.append(renderer.domElement)

const scene = new THREE.Scene()
scene.background = new THREE.Color(0xffffff)
const room = new RoomEnvironment()
const pmrem = new THREE.PMREMGenerator(renderer)
scene.environment = pmrem.fromScene(room).texture
room.dispose()
pmrem.dispose()

const camera = new THREE.OrthographicCamera(-2.35, 2.35, 2.35, -2.35, .1, 30)

function light(color, strength, x, y, z) {
  const source = new THREE.DirectionalLight(color, strength)
  source.position.set(x, y, z)
  scene.add(source)
}
light(0xffffff, 2.15, -3, 5, 4)
light(0xe3eaf3, .75, 3, 4, -4)

const surface = (color, roughness = .4, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness })
function mesh(parent, geometry, material, x = 0, y = 0, z = 0) {
  const object = new THREE.Mesh(geometry, material)
  object.position.set(x, y, z)
  parent.add(object)
  return object
}
function lathe(profile, segments = 80) {
  return new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x, y)), segments)
}
function canvasTexture(width, height, draw) {
  const canvas = globalThis.document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  draw(canvas.getContext('2d'))
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  return texture
}

const shadowTexture = canvasTexture(256, 256, ctx => {
  const gradient = ctx.createRadialGradient(128, 128, 10, 128, 128, 124)
  gradient.addColorStop(0, 'rgba(40,43,50,.27)')
  gradient.addColorStop(.45, 'rgba(60,63,70,.16)')
  gradient.addColorStop(1, 'rgba(90,93,103,0)')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, 256, 256)
})
const shadow = mesh(scene, new THREE.PlaneGeometry(3.4, 2), new THREE.MeshBasicMaterial({
  map: shadowTexture, transparent: true, depthWrite: false,
}), .17, -.012, -.1)
shadow.rotation.x = -Math.PI / 2

const bottle = new THREE.Group()
scene.add(bottle)
const glass = new THREE.MeshPhysicalMaterial({
  color: 0xffffff, transmission: 1, roughness: .035,
  thickness: .1, ior: 1.46, clearcoat: 1, envMapIntensity: 2,
})
mesh(bottle, lathe([
  [0, .012], [.675, .012], [.724, .024], [.758, .054], [.775, .105], [.779, .15],
  [.779, 1.047], [.774, 1.09], [.754, 1.12], [.707, 1.151], [.49, 1.164],
  [.394, 1.171], [.367, 1.198], [.367, 1.252], [.324, 1.252], [.324, 1.177],
  [.379, 1.133], [.678, 1.098], [.707, 1.066], [.712, .188], [.694, .136], [0, .136],
]), glass)
mesh(bottle, lathe([
  [0, .143], [.679, .143], [.704, .178], [.708, .773], [.706, .81], [.693, .799], [0, .799],
]), new THREE.MeshPhysicalMaterial({ color: 0xf6f3ea, transmission: 1, roughness: .09, ior: 1.26, thickness: .06 }))
const glassEdge = new THREE.MeshPhysicalMaterial({
  color: 0xcad3dd, transmission: .65, roughness: .09, metalness: .21, clearcoat: .9, envMapIntensity: 1.5,
})
mesh(bottle, lathe([
  [.673, .029], [.724, .036], [.755, .066], [.775, .107], [.778, .129], [.761, .133], [.727, .095], [.673, .087],
]), glassEdge)
mesh(bottle, lathe([
  [.746, .931], [.778, .957], [.78, .981], [.774, .998], [.75, 1.018],
  [.778, 1.046], [.775, 1.074], [.759, 1.105], [.728, 1.129], [.672, 1.143],
]), glassEdge)
const tube = mesh(bottle, new THREE.CylinderGeometry(.012, .012, .88, 12), new THREE.MeshStandardMaterial({
  color: 0xaab8c4, roughness: .38, transparent: true, opacity: .32, depthWrite: false, depthTest: false,
}), .035, .59, .59)
tube.rotation.z = .043
tube.renderOrder = 1
const glassReflections = canvasTexture(512, 128, ctx => {
  const streaks = ctx.createLinearGradient(0, 0, 512, 0)
  for (const [stop, tint] of [
    [0, 'rgba(103,117,132,0)'], [.115, 'rgba(103,117,132,.24)'],
    [.21, 'rgba(255,255,255,.82)'], [.285, 'rgba(255,255,255,.16)'],
    [.43, 'rgba(255,255,255,0)'], [.66, 'rgba(255,255,255,0)'],
    [.76, 'rgba(255,255,255,.32)'], [.91, 'rgba(106,117,132,.21)'], [1, 'rgba(106,117,132,0)'],
  ]) streaks.addColorStop(stop, tint)
  ctx.fillStyle = streaks
  ctx.fillRect(0, 0, 512, 128)
  ctx.globalCompositeOperation = 'destination-in'
  const taper = ctx.createLinearGradient(0, 0, 0, 128)
  taper.addColorStop(0, 'transparent')
  taper.addColorStop(.11, 'black')
  taper.addColorStop(.88, 'black')
  taper.addColorStop(1, 'transparent')
  ctx.fillStyle = taper
  ctx.fillRect(0, 0, 512, 128)
})
mesh(bottle, new THREE.CylinderGeometry(.7805, .7805, .941, 64, 1, true, -Math.PI / 2, Math.PI),
  new THREE.MeshBasicMaterial({ map: glassReflections, transparent: true, depthWrite: false, toneMapped: false }), 0, .593).renderOrder = 1
const chrome = surface(0xc6cbd0, .24, .81)
mesh(bottle, lathe([
  [0, 1.158], [.398, 1.158], [.406, 1.17], [.406, 1.259], [.39, 1.274], [0, 1.274],
]), chrome)
mesh(bottle, new THREE.CylinderGeometry(.225, .225, .12, 64), surface(0xe0e0df, .32, .25), 0, 1.325)
mesh(bottle, new THREE.CylinderGeometry(.116, .116, .055, 64), chrome, 0, 1.396)

const cap = new THREE.Group()
bottle.add(cap)
mesh(cap, lathe([
  [0, 0], [.697, 0], [.735, .009], [.762, .032], [.77, .067],
  [.77, 1.13], [.765, 1.153], [.75, 1.175], [.715, 1.181], [0, 1.181],
]), new THREE.MeshPhysicalMaterial({ color: 0xe7e9eb, roughness: .42, clearcoat: .28, envMapIntensity: 1.25 }))

const lettering = canvasTexture(1024, 192, ctx => {
  ctx.fillStyle = '#0b0b0b'
  ctx.translate(512, 0)
  ctx.scale(1.17, 1)
  ctx.font = '950 152px Arial, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText('THETIA', -18, 104)
  ctx.font = 'bold 45px Arial, sans-serif'
  ctx.fillText('®', 278, 68)
})
const mark = mesh(bottle, new THREE.CylinderGeometry(.781, .781, .235, 64, 1, true, -1.08, 2.16),
  new THREE.MeshBasicMaterial({ map: lettering, transparent: true, depthWrite: false, toneMapped: false }), 0, .276)
mark.renderOrder = 2

function curve(points, width, material, parent) {
  const path = new THREE.CatmullRomCurve3(points.map(point => new THREE.Vector3(...point)))
  return mesh(parent, new THREE.TubeGeometry(path, 24, width, 8, false), material)
}

const vanilla = new THREE.Group()
const pod = surface(0x523427, .65)
const seam = surface(0x90715a, .65)
for (const [offset, angle] of [[-.072, -.12], [.075, .16]]) {
  const group = new THREE.Group()
  vanilla.add(group)
  group.position.y = offset
  group.rotation.z = angle
  const points = [[-.42, -.175, 0], [-.34, -.096, .01], [-.12, -.022, .015], [.15, .013, 0], [.34, .083, .014], [.39, .175, 0]]
  curve(points, .035, pod, group)
  curve(points.map(([x, y, z]) => [x, y + .009, z + .03]), .005, seam, group)
}

const powder = new THREE.Group()
for (let i = 0; i < 43; i++) {
  const angle = i * 2.39996
  const distance = .04 + .3 * Math.sqrt(i / 43)
  const material = surface([0xf2eee9, 0xdcd5d1, 0xe8e0da][i % 3], .88)
  const size = .012 + ((i * 13) % 17) / 700
  mesh(powder, new THREE.IcosahedronGeometry(size), material,
    Math.cos(angle) * distance, Math.sin(angle) * distance * .57, Math.sin(i) * .08)
}

const sugar = new THREE.Group()
const sugars = [0xb48151, 0xd1a276, 0xa46f46, 0xe2bb8a].map(color => surface(color, .47, .08))
for (let i = 0; i < 12; i++) {
  const crystal = mesh(sugar, new THREE.IcosahedronGeometry(.057 + (i % 4) * .017), sugars[i % 4],
    Math.cos(i * 2.4) * i * .026, Math.sin(i * 2.4) * i * .016, Math.sin(i) * .075)
  crystal.rotation.set(i * .8, i * 1.7, .3 + i)
  crystal.scale.set(1, .84, 1)
}

const honey = new THREE.Group()
mesh(honey, lathe([
  [0, -.265], [.065, -.253], [.108, -.224], [.145, -.181], [.159, -.128],
  [.16, -.079], [.144, -.025], [.115, .039], [.079, .102], [.04, .168], [.015, .224], [0, .264],
]), new THREE.MeshPhysicalMaterial({
  color: 0xbb721a, roughness: .16, metalness: .12, clearcoat: 1, envMapIntensity: 1.5,
}))

const patchouli = new THREE.Group()
const green = surface(0x5f7348, .65)
green.side = THREE.DoubleSide
const vein = surface(0x9aab75, .68)
for (const [x, y, z, turn, scale] of [[-.18, -.12, 0, .7, 1], [.12, -.07, .045, -.7, .87], [0, .02, .08, .03, .79]]) {
  const leaf = new THREE.Group()
  patchouli.add(leaf)
  leaf.position.set(x, y, z)
  leaf.rotation.z = turn
  leaf.scale.setScalar(scale)
  const outline = new THREE.Shape()
  outline.moveTo(0, 0)
  for (const side of [1, -1]) {
    const edge = [[.12, .075], [.16, .122], [.145, .14], [.165, .177], [.139, .199], [.149, .23], [.112, .25], [.108, .286], [.07, .31], [0, .365]]
    for (const [px, py] of side === 1 ? edge : edge.slice(0, -1).reverse()) outline.lineTo(px * side, py)
  }
  outline.closePath()
  mesh(leaf, new THREE.ShapeGeometry(outline), green)
  curve([[0, -.045, .008], [0, .08, .008], [.006, .19, .008], [0, .332, .008]], .006, vein, leaf)
  for (const side of [-1, 1]) {
    for (const joint of [.095, .16, .218]) {
      curve([[0, joint, .008], [side * .057, joint + .028, .008], [side * .1, joint + .055, .008]], .0035, vein, leaf)
    }
  }
}

const notes = [
  { object: vanilla, x: -1.57, y: 2.45, start: 1.9, end: 6.08, tilt: .21 },
  { object: powder, x: -1.22, y: 3.14, start: 2.17, end: 5.9, tilt: -.09 },
  { object: sugar, x: 1.52, y: 2.57, start: 2.29, end: 6.23, tilt: -.13 },
  { object: honey, x: .99, y: 2.1, start: 2.44, end: 5.99, tilt: .19 },
  { object: patchouli, x: 1.63, y: 3.24, start: 2.01, end: 6.15, tilt: -.32 },
]
for (const { object } of notes) scene.add(object)

function smooth(time, start, end) {
  return THREE.MathUtils.smoothstep(time, start, end)
}
function renderFrame(time, size) {
  if (renderer.domElement.width !== size) renderer.setSize(size, size, false)
  const lift = smooth(time, .72, 2.53) - smooth(time, 7.46, 8.91)
  const aim = 1.37 + .53 * lift
  camera.position.set(0, aim + .45, 10)
  camera.lookAt(0, aim, 0)
  cap.position.y = 1.164 + 1.31 * lift
  for (const [index, { object, x, y, start, end, tilt }] of notes.entries()) {
    const spread = smooth(time, start, start + 1.28) - smooth(time, end, end + 1.16)
    object.visible = spread > 0
    object.position.set(x * spread, 1.44 + (y - 1.44) * spread + .043 * spread * Math.sin(time * 1.9 + index), .14 + .43 * spread)
    object.scale.setScalar(spread)
    object.rotation.z = spread * (tilt + .083 * Math.sin(time * 1.25 + index))
  }
  renderer.render(scene, camera)
}

globalThis.renderShamsFrame = (time, size) => {
  renderFrame(time, size)
  return renderer.domElement.toDataURL('image/jpeg', .97).split(',')[1]
}
renderFrame(0, 432)
