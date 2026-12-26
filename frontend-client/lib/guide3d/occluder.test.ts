import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { Occluder } from './occluder'

let seed = 11
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1
const point = (r: number) => new THREE.Vector3(rnd(), rnd(), rnd()).multiplyScalar(r)

describe('what stands between the reader and a number', () => {
  const shapes: Record<string, THREE.BufferGeometry> = {
    knot: new THREE.TorusKnotGeometry(1, 0.3, 160, 14),
    box: new THREE.BoxGeometry(1, 1.4, 0.6),
    // Without an index, and flat: every centre on one plane.
    sheet: new THREE.PlaneGeometry(2, 2, 20, 20).toNonIndexed(),
  }
  for (const [name, geometry] of Object.entries(shapes))
    for (const side of [THREE.FrontSide, THREE.DoubleSide] as const)
      it(`says what three's own raycast says: ${name}, ${side === THREE.FrontSide ? 'one side' : 'both sides'}`, () => {
        const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ side }))
        const tree = new Occluder(geometry), ray = new THREE.Raycaster()
        let hits = 0
        for (let i = 0; i < 400; i++) {
          const eye = point(3), to = point(1.2), way = to.clone().sub(eye)
          ray.set(eye, way.clone().normalize())
          ray.far = way.length()
          const real = ray.intersectObject(mesh).length > 0
          if (real) hits++
          expect([i, tree.blocks(eye, way, side === THREE.FrontSide)]).toEqual([i, real])
        }
        expect(hits).toBeGreaterThan(20)
        expect(hits).toBeLessThan(400)
      })

  it('takes an empty mesh and many triangles in one place', () => {
    const none = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([], 3))
    expect(new Occluder(none).blocks(new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 0, -2), false)).toBe(false)
    const same = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(Array.from({ length: 500 }, () => [-1, -1, 0, 1, -1, 0, 0, 1, 0]).flat(), 3))
    const tree = new Occluder(same)
    expect(tree.blocks(new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 0, -2), true)).toBe(true)
    expect(tree.blocks(new THREE.Vector3(0, 0, -1), new THREE.Vector3(0, 0, 2), true)).toBe(false)
    expect(tree.blocks(new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 0, -0.5), true)).toBe(false)
  })
})
