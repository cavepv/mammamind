// PROTOTYPE, throwaway. Hero video variants on index.html via ?variant=0|A|B|C.
(() => {
  const variants = { 0: "Current (no video)", A: "Full-bleed background", B: "Split, framed video", C: "Video-first band" };
  const keys = Object.keys(variants);
  const param = new URLSearchParams(location.search).get("variant");
  const current = keys.includes(param) ? param : "0";
  document.body.dataset.heroVariant = current;

  const video = document.querySelector(".hero-video-media video");
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const play = () => video.play().catch((e) => console.error("Hero video failed:", e));
  if (current !== "0") {
    motion.addEventListener("change", () => (motion.matches || document.body.classList.contains("hero-paused") ? video.pause() : play()));
    if (!motion.matches) play();
  }

  const toggle = document.querySelector(".hero-video-toggle");
  toggle.addEventListener("click", () => {
    const paused = document.body.classList.toggle("hero-paused");
    toggle.setAttribute("aria-pressed", paused);
    toggle.textContent = paused ? "Spela" : "Pausa";
    paused ? video.pause() : play();
  });

  // Switcher only on local dev hosts, never in production.
  if (!["localhost", "127.0.0.1"].includes(location.hostname)) return;
  const go = (step) => {
    const next = keys[(keys.indexOf(current) + step + keys.length) % keys.length];
    const url = new URL(location.href);
    url.searchParams.set("variant", next);
    location.replace(url);
  };
  const bar = document.createElement("div");
  bar.className = "proto-switcher";
  bar.innerHTML = `<button aria-label="Previous variant">←</button><span>${current} (${variants[current]})</span><button aria-label="Next variant">→</button>`;
  const [prev, next] = bar.querySelectorAll("button");
  prev.onclick = () => go(-1);
  next.onclick = () => go(1);
  document.addEventListener("keydown", (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.defaultPrevented) return;
    if (e.target.closest("input, textarea, [contenteditable]")) return;
    if (e.key === "ArrowLeft") go(-1);
    if (e.key === "ArrowRight") go(1);
  });
  document.body.append(bar);
})();
