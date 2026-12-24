(function () {
  var pager = document.querySelector('.quotes-pager');
  var pages = Array.from(document.querySelectorAll('.review-page-radio'));
  if (!pager || pages.length < 2) return;

  var start = null;

  pager.addEventListener('pointerdown', function (event) {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    start = { x: event.clientX, y: event.clientY };
  });

  pager.addEventListener('pointerup', function (event) {
    if (!start) return;

    var deltaX = event.clientX - start.x;
    var deltaY = event.clientY - start.y;
    start = null;

    if (Math.abs(deltaX) < 40 || Math.abs(deltaX) <= Math.abs(deltaY)) return;

    var currentPage = pages.findIndex(function (page) { return page.checked; });
    var direction = deltaX < 0 ? 1 : -1;
    pages[(currentPage + direction + pages.length) % pages.length].checked = true;
  });

  pager.addEventListener('pointercancel', function () {
    start = null;
  });
})();
