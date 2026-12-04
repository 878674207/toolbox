'use strict';
const assert = require('assert');
const diffLines = require('../ui/tools/diffcore.js');

assert.deepStrictEqual(diffLines('', ''), []);
assert.deepStrictEqual(diffLines('a\r\nb', 'a\nb').map(line => line.type), ['same', 'same']);
assert.deepStrictEqual(diffLines('a\nb\nc', 'a\nx\nc').map(line => [line.type, line.text, line.left, line.right]), [
  ['same', 'a', 1, 1], ['removed', 'b', 2, null], ['added', 'x', null, 2], ['same', 'c', 3, 3]
]);
assert.deepStrictEqual(diffLines('', '第一行\n第二行').map(line => line.type), ['added', 'added']);
assert.deepStrictEqual(diffLines('a\n', 'a').map(line => line.type), ['same', 'removed']);
assert.deepStrictEqual(diffLines('x\nx\ny', 'x\ny\nx').map(line => line.type), ['same', 'removed', 'same', 'added']);
const aligned = diffLines.align(diffLines('same\nold one\nold two\nend', 'same\nnew one\nend'));
assert.deepStrictEqual(aligned.map(row => [row.left && row.left.text, row.right && row.right.text]), [
  ['same', 'same'], ['old one', 'new one'], ['old two', null], ['end', 'end']
]);
assert.deepStrictEqual(diffLines.characters('编号 A12 和 B34', '编号 A13 和 B35'), {
  left: [{ text: '编号 A1', changed: false }, { text: '2', changed: true }, { text: ' 和 B3', changed: false }, { text: '4', changed: true }],
  right: [{ text: '编号 A1', changed: false }, { text: '3', changed: true }, { text: ' 和 B3', changed: false }, { text: '5', changed: true }]
});
assert.deepStrictEqual(diffLines.characters('你好😀', '你好😃'), {
  left: [{ text: '你好', changed: false }, { text: '😀', changed: true }],
  right: [{ text: '你好', changed: false }, { text: '😃', changed: true }]
});
const largeChars = diffLines.characters('a'.repeat(500), 'b'.repeat(500));
assert.strictEqual(largeChars.left[0].text.length, 500);
assert.strictEqual(largeChars.right[0].changed, true);
assert.throws(() => diffLines('x\n'.repeat(3000), ''), /文本过长/);
assert.throws(() => diffLines('a\n'.repeat(2000), 'b\n'.repeat(2000)), /文本过长/);
console.log('文本对比：一致、换行、修改、新增、末尾空行、重复行和大小限制检查通过');
