import type { BufferGeometry, Vector3 } from 'three'

/** Triangles in a last box: fewer boxes to walk against fewer triangles to try. */
const LEAF = 6

/**
 * The triangles of one mesh in a tree of boxes. It answers one question, fast: does anything stand between two points?
 * three's own raycast tries every triangle, and for a dozen numbers that took a phone longer than drawing the frame.
 */
export class Occluder {
  /** Six per box: its low corner, then its high one. */
  private boxes: Float32Array
  /** Two per box: its first child and 0, or its first triangle and how many. */
  private links: Uint32Array
  /** Nine per triangle: a corner, then the two sides from it. */
  private tris: Float32Array
  private stack = new Uint32Array(96)

  constructor(geometry: BufferGeometry) {
    const at = geometry.attributes.position, index = geometry.index
    const n = Math.floor((index ? index.count : at.count) / 3)
    const pos = new Float32Array(at.count * 3)
    for (let i = 0; i < at.count; i++) { pos[i * 3] = at.getX(i); pos[i * 3 + 1] = at.getY(i); pos[i * 3 + 2] = at.getZ(i) }
    // Each triangle's own box, low and high.
    const low = new Float32Array(n * 3), high = new Float32Array(n * 3), order = new Uint32Array(n)
    const corner = (t: number, k: number) => (index ? index.getX(t * 3 + k) : t * 3 + k) * 3
    for (let t = 0; t < n; t++) {
      order[t] = t
      const a = corner(t, 0), b = corner(t, 1), c = corner(t, 2)
      for (let k = 0; k < 3; k++) { low[t * 3 + k] = Math.min(pos[a + k], pos[b + k], pos[c + k]); high[t * 3 + k] = Math.max(pos[a + k], pos[b + k], pos[c + k]) }
    }
    const boxes = new Float32Array(Math.max(1, 2 * n) * 6), links = new Uint32Array(Math.max(1, 2 * n) * 2)
    let used = 1
    const todo = n ? [0, 0, n] : []
    while (todo.length) {
      const to = todo.pop()!, from = todo.pop()!, node = todo.pop()!, at6 = node * 6
      const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity], mlo = [Infinity, Infinity, Infinity], mhi = [-Infinity, -Infinity, -Infinity]
      for (let i = from; i < to; i++) {
        const t = order[i] * 3
        for (let k = 0; k < 3; k++) {
          const l = low[t + k], h = high[t + k], m = l + h
          if (l < lo[k]) lo[k] = l
          if (h > hi[k]) hi[k] = h
          if (m < mlo[k]) mlo[k] = m
          if (m > mhi[k]) mhi[k] = m
        }
      }
      for (let k = 0; k < 3; k++) { boxes[at6 + k] = lo[k]; boxes[at6 + 3 + k] = hi[k] }
      if (to - from <= LEAF) { links[node * 2] = from; links[node * 2 + 1] = to - from; continue }
      const wide = [mhi[0] - mlo[0], mhi[1] - mlo[1], mhi[2] - mlo[2]]
      const axis = wide[0] >= wide[1] && wide[0] >= wide[2] ? 0 : wide[1] >= wide[2] ? 1 : 2, cut = (mlo[axis] + mhi[axis]) / 2
      let i = from, j = to - 1
      while (i <= j) {
        const t = order[i]
        if (low[t * 3 + axis] + high[t * 3 + axis] < cut) i++
        else { order[i] = order[j]; order[j--] = t }
      }
      // All on one side (or one on top of the other): halve them as they come.
      if (i === from || i === to || todo.length > 180) i = (from + to) >> 1
      links[node * 2] = used
      todo.push(used, from, i, used + 1, i, to)
      used += 2
    }
    this.boxes = boxes.slice(0, used * 6)
    this.links = links.slice(0, used * 2)
    this.tris = new Float32Array(n * 9)
    for (let i = 0; i < n; i++) {
      const a = corner(order[i], 0), b = corner(order[i], 1), c = corner(order[i], 2)
      for (let k = 0; k < 3; k++) { this.tris[i * 9 + k] = pos[a + k]; this.tris[i * 9 + 3 + k] = pos[b + k] - pos[a + k]; this.tris[i * 9 + 6 + k] = pos[c + k] - pos[a + k] }
    }
  }

  /** Is there a triangle on the way from `eye` to `eye + way` (the mesh's own space)? `front`: only faces turned to the eye count. */
  blocks(eye: Vector3, way: Vector3, front: boolean): boolean {
    const { boxes, links, tris, stack } = this
    if (!tris.length) return false
    const ox = eye.x, oy = eye.y, oz = eye.z, dx = way.x, dy = way.y, dz = way.z, ix = 1 / dx, iy = 1 / dy, iz = 1 / dz
    let top = 0
    stack[top++] = 0
    while (top) {
      const node = stack[--top], b = node * 6
      const x0 = (boxes[b] - ox) * ix, x1 = (boxes[b + 3] - ox) * ix, y0 = (boxes[b + 1] - oy) * iy, y1 = (boxes[b + 4] - oy) * iy, z0 = (boxes[b + 2] - oz) * iz, z1 = (boxes[b + 5] - oz) * iz
      if (Math.max(Math.min(x0, x1), Math.min(y0, y1), Math.min(z0, z1), 0) > Math.min(Math.max(x0, x1), Math.max(y0, y1), Math.max(z0, z1), 1)) continue
      const first = links[node * 2], count = links[node * 2 + 1]
      if (!count) { stack[top++] = first; stack[top++] = first + 1; continue }
      for (let t = first * 9, end = t + count * 9; t < end; t += 9) {
        const ax = tris[t + 3], ay = tris[t + 4], az = tris[t + 5], bx = tris[t + 6], by = tris[t + 7], bz = tris[t + 8]
        const px = dy * bz - dz * by, py = dz * bx - dx * bz, pz = dx * by - dy * bx
        const det = ax * px + ay * py + az * pz
        if (front ? det <= 0 : det === 0) continue
        const sx = ox - tris[t], sy = oy - tris[t + 1], sz = oz - tris[t + 2], u = (sx * px + sy * py + sz * pz) / det
        if (u < 0 || u > 1) continue
        const qx = sy * az - sz * ay, qy = sz * ax - sx * az, qz = sx * ay - sy * ax, v = (dx * qx + dy * qy + dz * qz) / det
        if (v < 0 || u + v > 1) continue
        const far = (bx * qx + by * qy + bz * qz) / det
        if (far > 0 && far < 1) return true
      }
    }
    return false
  }
}
