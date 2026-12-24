const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const handlers = {};
const pager = {
  addEventListener(name, handler) {
    handlers[name] = handler;
  },
};
const pages = [];
pages.push({ _checked: true });
pages.push({ _checked: false });
pages.forEach((page, index) => {
  Object.defineProperty(page, 'checked', {
    get() {
      return page._checked;
    },
    set(value) {
      if (value) pages.forEach((otherPage, otherIndex) => {
        otherPage._checked = otherIndex === index;
      });
      else page._checked = false;
    },
  });
});
const context = {
  document: {
    querySelector: () => pager,
    querySelectorAll: () => pages,
  },
};

vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../assets/js/review-pager.js'), 'utf8'), context);

handlers.pointerdown({ clientX: 180, clientY: 40, pointerType: 'touch' });
handlers.pointerup({ clientX: 120, clientY: 43 });
assert.deepEqual(pages.map(page => page.checked), [false, true], 'A left swipe advances to the next page');

handlers.pointerdown({ clientX: 120, clientY: 40, pointerType: 'touch' });
handlers.pointerup({ clientX: 180, clientY: 43 });
assert.deepEqual(pages.map(page => page.checked), [true, false], 'A right swipe returns to the previous page');

handlers.pointerdown({ clientX: 180, clientY: 40, pointerType: 'touch' });
handlers.pointerup({ clientX: 120, clientY: 110 });
assert.deepEqual(pages.map(page => page.checked), [true, false], 'A vertical gesture does not change pages');

handlers.pointerdown({ clientX: 180, clientY: 40, pointerType: 'touch' });
handlers.pointercancel();
handlers.pointerup({ clientX: 120, clientY: 40 });
assert.deepEqual(pages.map(page => page.checked), [true, false], 'A cancelled gesture does not change pages');
