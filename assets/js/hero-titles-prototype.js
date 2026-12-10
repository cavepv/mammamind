// PROTOTYPE, throwaway. Hero title layouts on index.html via ?variant=A..E.
(() => {
  const variants = {
    A: "All 3 over video",
    B: "All 3 beneath video",
    C: "Split: framed video + titles",
    D: "Lower-third over video",
    E: "Three columns beneath video",
  };
  const keys = Object.keys(variants);
  const param = new URLSearchParams(location.search).get("variant");
  const current = keys.includes(param) ? param : "A";
  document.body.dataset.heroVariant = current;

  // Variants B, C, E place the title outside the video frame.
  const media = document.querySelector(".hero-video-media");
  const h1 = media.querySelector("h1");
  if ("BCE".includes(current)) {
    if (current === "C") media.parentElement.classList.add("proto-split");
    media.after(h1);
  }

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
