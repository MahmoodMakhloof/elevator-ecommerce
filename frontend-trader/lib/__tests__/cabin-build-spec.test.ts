import { test } from 'node:test'
import assert from 'node:assert/strict'
import { handrailOnGlass, LIGHT_KELVIN, mainWallFinish, optionName, wallSpecs } from '../cabin-build-spec'
import type { CabinBuildLayout } from '../types'

const oak = { id: 'oak', name: 'Oak', nameAr: 'بلوط' }
const steel = { id: 'steel', name: 'Steel', nameAr: null }

const layout: CabinBuildLayout = {
  handrail: { walls: ['BACK', 'LEFT'], heightMm: 900 },
  mirror: null,
  featurePanel: null,
  skirtingMm: 100,
  skirtingFinish: null,
  doorFinish: steel,
  walls: {
    BACK: { finish: oak, split: { heightMm: 1000, lowerFinish: steel }, glass: false },
    LEFT: { finish: oak, split: null, glass: true },
  },
  lighting: { temperature: 'WARM', brightness: 80, cove: true },
  cop: null,
}

test('names an option in the reader language, falling back to the other', () => {
  assert.equal(optionName(oak, 'ar'), 'بلوط')
  assert.equal(optionName(oak, 'en'), 'Oak')
  assert.equal(optionName(steel, 'ar'), 'Steel')
  assert.equal(optionName({ name: null, nameAr: null }, 'en'), null)
  assert.equal(optionName(null, 'en'), null)
})

test('lists all four walls in order: glass, treated, or the main finish', () => {
  assert.deepEqual(wallSpecs(layout), [
    { wall: 'FRONT', kind: 'finish', finish: null, split: null },
    { wall: 'BACK', kind: 'finish', finish: oak, split: { heightMm: 1000, lowerFinish: steel } },
    { wall: 'LEFT', kind: 'glass' },
    { wall: 'RIGHT', kind: 'finish', finish: null, split: null },
  ])
  assert.equal(wallSpecs(null).every((w) => w.kind === 'finish' && w.finish === null), true)
})

test('flags a handrail mounted on a glass wall', () => {
  assert.deepEqual(handrailOnGlass(layout), ['LEFT'])
  assert.deepEqual(handrailOnGlass({ ...layout, walls: {} }), [])
  assert.deepEqual(handrailOnGlass(null), [])
})

test('reads the main wall finish from the WALL_MATERIAL line', () => {
  const lines = [
    { groupCode: 'FLOOR', groupName: 'Floor', groupNameAr: null, optionName: 'Marble', optionNameAr: 'رخام' },
    { groupCode: 'WALL_MATERIAL', groupName: 'Walls', groupNameAr: null, optionName: 'Oak Panel', optionNameAr: 'خشب بلوط' },
  ]
  assert.equal(mainWallFinish(lines, 'ar'), 'خشب بلوط')
  assert.equal(mainWallFinish(lines, 'en'), 'Oak Panel')
  assert.equal(mainWallFinish([], 'en'), null)
})

test('maps the lighting moods to kelvin', () => {
  assert.deepEqual(LIGHT_KELVIN, { WARM: 3000, NEUTRAL: 4000, COOL: 6000 })
})
