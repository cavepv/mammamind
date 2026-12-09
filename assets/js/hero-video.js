// Home hero video: play unless reduced motion is preferred or the visitor paused it.
(() => {
  const hero = document.querySelector(".hero-video");
  const video = hero.querySelector("video");
  const toggle = hero.querySelector(".hero-video-toggle");
  const motion = matchMedia("(prefers-reduced-motion: reduce)");

  function sync() {
    if (motion.matches || hero.classList.contains("is-paused")) {
      video.pause();
    } else {
      video.play().catch((error) => console.error("Hero video could not start:", error));
    }
  }

  toggle.addEventListener("click", () => {
    toggle.textContent = hero.classList.toggle("is-paused") ? "Spela" : "Pausa";
    sync();
  });
  motion.addEventListener("change", sync);
  sync();
})();
