// Home hero video: play unless reduced motion is preferred.
(() => {
  const video = document.querySelector(".hero-video video");
  const motion = matchMedia("(prefers-reduced-motion: reduce)");

  function sync() {
    if (motion.matches) {
      video.pause();
    } else {
      video.play().catch((error) => console.error("Hero video could not start:", error));
    }
  }

  motion.addEventListener("change", sync);
  sync();
})();
