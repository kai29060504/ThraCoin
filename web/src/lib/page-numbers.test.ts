import assert from "node:assert/strict";
import { test } from "node:test";
import { pageFrom, pageNumbers } from "./page-numbers.ts";

test("page buttons always include the first, the last and the open page", () => {
  assert.deepEqual(pageNumbers(1, 1), [1]);
  assert.deepEqual(pageNumbers(4, 7), [1, 2, 3, 4, 5, 6, 7]);
  assert.deepEqual(pageNumbers(1, 20), [1, 2, 3, 4, 5, null, 20]);
  assert.deepEqual(pageNumbers(10, 20), [1, null, 9, 10, 11, null, 20]);
  assert.deepEqual(pageNumbers(20, 20), [1, null, 16, 17, 18, 19, 20]);
  for (let last = 1; last < 30; last++) {
    for (let page = 1; page <= last; page++) {
      const shown = pageNumbers(page, last);
      const numbers = shown.filter((n) => n !== null);
      assert.ok(numbers.includes(page) && numbers.includes(1) && numbers.includes(last));
      assert.deepEqual(numbers, [...new Set(numbers)].sort((a, b) => a - b));
      assert.ok(shown.length <= 7);
    }
  }
});

test("a page in the address stays within the list", () => {
  assert.equal(pageFrom("3", 45, 10), 3);
  assert.equal(pageFrom("99", 45, 10), 5);
  for (const bad of [undefined, "0", "-1", "x", "1.5", ["2"]]) assert.equal(pageFrom(bad, 45, 10), 1);
  assert.equal(pageFrom("2", 0, 10), 1);
});
