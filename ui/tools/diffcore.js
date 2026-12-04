(function (root) {
  'use strict';

  function diffLines(original, changed) {
    const split = value => value ? value.replace(/\r\n?/g, '\n').split('\n') : [];
    const left = split(original);
    const right = split(changed);
    if (left.length > 3000 || right.length > 3000 || (left.length + 1) * (right.length + 1) > 4000000) {
      throw new Error('文本过长：每侧最多 3000 行，且两侧行数乘积不能超过 400 万。');
    }
    const width = right.length + 1;
    const matrix = new Uint32Array((left.length + 1) * width);
    for (let leftIndex = left.length - 1; leftIndex >= 0; leftIndex--) {
      for (let rightIndex = right.length - 1; rightIndex >= 0; rightIndex--) {
        const index = leftIndex * width + rightIndex;
        matrix[index] = left[leftIndex] === right[rightIndex]
          ? matrix[index + width + 1] + 1
          : Math.max(matrix[index + width], matrix[index + 1]);
      }
    }
    const lines = [];
    let leftIndex = 0;
    let rightIndex = 0;
    while (leftIndex < left.length || rightIndex < right.length) {
      if (leftIndex < left.length && rightIndex < right.length && left[leftIndex] === right[rightIndex]) {
        lines.push({ type: 'same', text: left[leftIndex], left: ++leftIndex, right: ++rightIndex });
      } else if (leftIndex < left.length && (rightIndex === right.length || matrix[(leftIndex + 1) * width + rightIndex] >= matrix[leftIndex * width + rightIndex + 1])) {
        lines.push({ type: 'removed', text: left[leftIndex], left: ++leftIndex, right: null });
      } else {
        lines.push({ type: 'added', text: right[rightIndex], left: null, right: ++rightIndex });
      }
    }
    return lines;
  }

  function alignLines(lines) {
    const rows = [];
    for (let index = 0; index < lines.length;) {
      if (lines[index].type === 'same') {
        rows.push({ left: lines[index], right: lines[index] });
        index++;
        continue;
      }
      const removed = [];
      const added = [];
      while (index < lines.length && lines[index].type !== 'same') {
        (lines[index].type === 'removed' ? removed : added).push(lines[index]);
        index++;
      }
      for (let offset = 0; offset < Math.max(removed.length, added.length); offset++) {
        rows.push({ left: removed[offset] || null, right: added[offset] || null });
      }
    }
    return rows;
  }

  function diffCharacters(before, after) {
    const left = Array.from(before);
    const right = Array.from(after);
    let prefix = 0;
    while (prefix < left.length && prefix < right.length && left[prefix] === right[prefix]) prefix++;
    let suffix = 0;
    while (suffix < left.length - prefix && suffix < right.length - prefix && left[left.length - suffix - 1] === right[right.length - suffix - 1]) suffix++;
    const leftMiddle = left.slice(prefix, left.length - suffix);
    const rightMiddle = right.slice(prefix, right.length - suffix);
    const result = { left: [], right: [] };
    function append(side, text, changed) {
      if (!text) return;
      const last = result[side][result[side].length - 1];
      if (last && last.changed === changed) last.text += text;
      else result[side].push({ text, changed });
    }
    append('left', left.slice(0, prefix).join(''), false);
    append('right', right.slice(0, prefix).join(''), false);
    if ((leftMiddle.length + 1) * (rightMiddle.length + 1) > 100000) {
      append('left', leftMiddle.join(''), true);
      append('right', rightMiddle.join(''), true);
    } else {
      const width = rightMiddle.length + 1;
      const matrix = new Uint32Array((leftMiddle.length + 1) * width);
      for (let leftIndex = leftMiddle.length - 1; leftIndex >= 0; leftIndex--) {
        for (let rightIndex = rightMiddle.length - 1; rightIndex >= 0; rightIndex--) {
          const index = leftIndex * width + rightIndex;
          matrix[index] = leftMiddle[leftIndex] === rightMiddle[rightIndex] ? matrix[index + width + 1] + 1 : Math.max(matrix[index + width], matrix[index + 1]);
        }
      }
      let leftIndex = 0; let rightIndex = 0;
      while (leftIndex < leftMiddle.length || rightIndex < rightMiddle.length) {
        if (leftIndex < leftMiddle.length && rightIndex < rightMiddle.length && leftMiddle[leftIndex] === rightMiddle[rightIndex]) {
          append('left', leftMiddle[leftIndex++], false); append('right', rightMiddle[rightIndex++], false);
        } else if (leftIndex < leftMiddle.length && (rightIndex === rightMiddle.length || matrix[(leftIndex + 1) * width + rightIndex] >= matrix[leftIndex * width + rightIndex + 1])) {
          append('left', leftMiddle[leftIndex++], true);
        } else append('right', rightMiddle[rightIndex++], true);
      }
    }
    append('left', left.slice(left.length - suffix).join(''), false);
    append('right', right.slice(right.length - suffix).join(''), false);
    return result;
  }
  diffLines.align = alignLines;
  diffLines.characters = diffCharacters;
  if (typeof module !== 'undefined' && module.exports) module.exports = diffLines;
  else root.diffLines = diffLines;
})(typeof window !== 'undefined' ? window : globalThis);
