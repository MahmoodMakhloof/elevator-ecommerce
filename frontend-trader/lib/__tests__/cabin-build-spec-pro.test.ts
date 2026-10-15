import { test } from 'node:test'
import assert from 'node:assert/strict'
import { featurePanelsOf, hasProDetails, ledEdgeKeys, mirrorsOf, wallProSpecs } from '../cabin-build-spec'
import type { CabinBuildLayout } from '../types'

const gold = { id: 'gold', name: 'Gold PVD', nameAr: 'ذهبي' }
const oak = { id: 'oak', name: 'Oak', nameAr: 'بلوط' }

const v1: CabinBuildLayout = {
  handrail: { walls: ['BACK'], heightMm: 900 },
  mirror: { wall: 'BACK', offsetMm: 200, widthMm: 700, bottomMm: 960, heightMm: 1000 },
  featurePanel: { wall: 'LEFT', offsetMm: 300, widthMm: 600, led: true, finish: oak },
  skirtingMm: 100,
  skirtingFinish: null,
  doorFinish: null,
  walls: {},
  lighting: null,
  cop: null,
}

const v2: CabinBuildLayout = {
  ...v1,
  walls: {
    BACK: { finish: null, split: null, glass: false, panels: { count: 4, widthMm: null, joint: 'V_GROOVE', jointFinish: null }, rail: null },
    LEFT: { finish: null, split: null, glass: true, panels: { count: 3, widthMm: null, joint: 'FLUSH', jointFinish: null }, rail: { heightMm: 1000, sizeMm: 80, finish: gold } },
  },
  featurePanels: [
    { wall: 'LEFT', offsetMm: 300, widthMm: 600, bottomMm: null, heightMm: null, led: true, ledEdges: { top: false, bottom: false, sides: true }, finish: oak },
    { wall: 'RIGHT', offsetMm: 900, widthMm: 300, bottomMm: 900, heightMm: 1000, led: true, ledEdges: { top: true, bottom: true, sides: false }, finish: null },
  ],
  mirrors: [v1.mirror!, { wall: 'LEFT', offsetMm: 500, widthMm: 500, bottomMm: 1000, heightMm: 1100 }],
  mirrorStyle: { shape: 'ARCH', radiusMm: 0, frame: 'BRONZE', tint: 'GREY' },
  handrailStyle: null,
  ceiling: null,
  floor: null,
  carDoor: null,
  corners: null,
  landing: { frame: 'PORTAL', frameFinish: gold, lop: { style: 'TOUCH', side: 'LEFT', heightMm: 1000 }, indicator: 'DISPLAY', wallFinish: oak },
}

test('reads the v2 lists, or the single panel / mirror an older backend sends', () => {
  assert.equal(featurePanelsOf(v2).length, 2)
  assert.deepEqual(featurePanelsOf(v1), [
    { wall: 'LEFT', offsetMm: 300, widthMm: 600, led: true, finish: oak, bottomMm: null, heightMm: null, ledEdges: { top: false, bottom: false, sides: true } },
  ])
  assert.deepEqual(featurePanelsOf({ ...v1, featurePanel: null }), [])
  assert.equal(mirrorsOf(v2).length, 2)
  assert.deepEqual(mirrorsOf(v1), [v1.mirror])
  assert.deepEqual(mirrorsOf(null), [])
})

test('lists the lit edges in a fixed order', () => {
  assert.deepEqual(ledEdgeKeys(featurePanelsOf(v2)[1]), ['top', 'bottom'])
  assert.deepEqual(ledEdgeKeys(featurePanelsOf(v2)[0]), ['sides'])
})

test('lists the walls with joints or a rail, dropping the joints of a glass wall', () => {
  assert.deepEqual(wallProSpecs(v2), [
    { wall: 'BACK', panels: { count: 4, widthMm: null, joint: 'V_GROOVE', jointFinish: null }, rail: null },
    { wall: 'LEFT', panels: null, rail: { heightMm: 1000, sizeMm: 80, finish: gold } },
  ])
  assert.deepEqual(wallProSpecs(v1), [])
})

test('says whether an order carries Pro details (an older order never does)', () => {
  assert.equal(hasProDetails(v1), false)
  assert.equal(hasProDetails(null), false)
  assert.equal(hasProDetails(v2), true)
  assert.equal(hasProDetails({ ...v1, corners: { profile: 'SQUARE', finish: null } }), false)
  assert.equal(hasProDetails({ ...v1, corners: { profile: 'STEEL_ANGLE', finish: gold } }), true)
  assert.equal(hasProDetails({ ...v1, floor: { borderMm: 100, borderFinish: null, pattern: 'PLAIN', sillFinish: null } }), true)
})
