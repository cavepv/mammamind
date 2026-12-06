const giftContents = document.querySelectorAll('.gift-card-content');

function alignGiftButtons() {
  const heights = Array.from(giftContents, content => {
    const clone = content.cloneNode(true);
    clone.querySelectorAll('[id]').forEach(element => element.removeAttribute('id'));
    clone.querySelectorAll('details').forEach(details => { details.open = false; });
    clone.inert = true;
    clone.style.cssText = `position: fixed; visibility: hidden; min-height: 0; width: ${content.offsetWidth}px;`;
    content.parentElement.append(clone);
    const height = clone.getBoundingClientRect().height;
    clone.remove();
    return height;
  });
  document.querySelector('.gift-grid').style.setProperty('--gift-content-height', `${Math.max(...heights)}px`);
}

alignGiftButtons();
window.addEventListener('resize', alignGiftButtons);
document.fonts.ready.then(alignGiftButtons);
