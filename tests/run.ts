import { readdirSync } from 'node:fs'

// Discover source files so a deleted test left in the output cache cannot run.
const tests = readdirSync('tests').filter(file => file.endsWith('.test.ts')).sort()
if (!tests.length) throw new Error('没有找到测试文件。')
for (const file of tests) require('./' + file.slice(0, -3) + '.js')
