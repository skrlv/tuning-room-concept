(() => {
  const cover = document.querySelector(".cover");
  const dial = document.querySelector(".dial-art");
  const workshop = document.querySelector(".work-photo");
  if (!cover || !dial || !workshop) return;

  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const clamp = (value) => Math.min(1, Math.max(0, value));
  let scheduled = false;

  function paint() {
    scheduled = false;
    if (reduced.matches) {
      cover.style.removeProperty("--cover-y");
      dial.style.removeProperty("--needle");
      workshop.style.removeProperty("--photo-y");
      workshop.style.removeProperty("--shutter");
      return;
    }
    const top = cover.getBoundingClientRect();
    if (top.bottom >= -window.innerHeight * 0.35) {
      const progress = clamp(-top.top / top.height);
      cover.style.setProperty("--cover-y", (progress * 5).toFixed(2) + "%");
      dial.style.setProperty("--needle", (28 + progress * 32).toFixed(2) + "%");
    }
    const photo = workshop.getBoundingClientRect();
    if (photo.top < window.innerHeight && photo.bottom > 0) {
      const progress = clamp(
        (window.innerHeight - photo.top) / (window.innerHeight + photo.height),
      );
      workshop.style.setProperty(
        "--photo-y",
        ((progress - 0.5) * 9).toFixed(2) + "%",
      );
      const reveal = clamp(
        (window.innerHeight - photo.top) /
          Math.min(photo.height, window.innerHeight * 0.55),
      );
      workshop.style.setProperty(
        "--shutter",
        ((1 - reveal) * 23).toFixed(2) + "%",
      );
    }
  }

  function schedule() {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(paint);
  }

  window.addEventListener("scroll", schedule, { passive: true });
  window.addEventListener("resize", schedule, { passive: true });
  reduced.addEventListener("change", schedule);
  paint();
})();
