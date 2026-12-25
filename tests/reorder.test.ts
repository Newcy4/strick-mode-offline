import { deepEqual, equal } from 'node:assert/strict'
import { test } from 'node:test'
import { reorder } from '../src/components/reorder'

const a = { id: 'a' }
const b = { id: 'b' }
const c = { id: 'c' }
const rows = Object.freeze([a, b, c])

test('拖动与键盘得到相同顺序，目标索引按移除源项后的列表计算', () => {
  for (const [id, before, index, result] of [
    ['a', 'c', 1, [b, a, c]],
    ['c', 'b', 1, [a, c, b]],
    ['c', 'a', 0, [c, a, b]],
    ['a', undefined, 2, [b, c, a]],
  ] as const) {
    deepEqual(reorder(rows, id, before), result)
    deepEqual(reorder(rows, id, index), result)
  }
})

test('原位、缺失项和越界不产生可提交的重排', () => {
  for (const target of [-1, 3, 0, 'a', 'b', 'unknown']) {
    equal(reorder(rows, 'a', target), undefined)
  }
  equal(reorder(rows, 'c', undefined), undefined)
  equal(reorder(rows, 'unknown', 0), undefined)
  equal(reorder([], 'a', 0), undefined)
})
