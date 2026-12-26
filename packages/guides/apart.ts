// Numbers standing on pieces that touch would cover each other. Moved apart, just enough to read and tap each one.
// The same on the picture, on the live model and in the apps. Pure data, no React/DOM.

export interface Point {
  x: number
  y: number
}

/** The points, none closer to another than `gap` (as far as a crowd allows). One that has room stays where it is. */
export function apart<T extends Point>(points: T[], gap: number): T[] {
  const out = points.map((p) => ({ ...p }))
  for (let round = 0; round < 24; round++) {
    let moved = false
    for (let i = 0; i < out.length; i++)
      for (let j = i + 1; j < out.length; j++) {
        const a = out[i], b = out[j]
        let dx = b.x - a.x, dy = b.y - a.y
        const d = Math.hypot(dx, dy)
        if (d > gap - 0.25) continue
        // One on top of the other: side by side, always the same way.
        if (d < 0.01) { dx = 1; dy = 0 }
        const by = (gap - d) / 2 / (d < 0.01 ? 1 : d)
        a.x -= dx * by
        a.y -= dy * by
        b.x += dx * by
        b.y += dy * by
        moved = true
      }
    if (!moved) break
  }
  return out
}
