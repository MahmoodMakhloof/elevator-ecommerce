import { test } from 'node:test'
import assert from 'node:assert/strict'
import { isDoorFrameFinish } from '../cabin-finish'

test('the door group is the door frame finish on every non-HOME car', () => {
  for (const t of ['PASSENGER', 'BED', 'FREIGHT', undefined]) assert.equal(isDoorFrameFinish(t, 'DOOR_STYLE'), true)
})

test('HOME and every other group keep the catalog name', () => {
  assert.equal(isDoorFrameFinish('HOME', 'DOOR_STYLE'), false)
  assert.equal(isDoorFrameFinish('PASSENGER', 'WALL_MATERIAL'), false)
  assert.equal(isDoorFrameFinish('PASSENGER', undefined), false)
})
