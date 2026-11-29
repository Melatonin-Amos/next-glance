/* Motion only follows actions. Reduced motion applies before any element is animated. */
(function () {
  "use strict";
  const media = matchMedia("(prefers-reduced-motion: reduce)");
  let travelling;
  let activeFlight;
  const allowed = () => document.documentElement.dataset.motion !== "reduce" && !media.matches;
  const rectVisible = (rect) => rect && rect.width > 0 && rect.bottom > 0 && rect.top < innerHeight;

  function cancel() {
    activeFlight?.cancel();
    travelling?.remove();
    activeFlight = null;
    travelling = null;
  }

  function reveal(element) {
    if (!allowed() || !element?.animate) return;
    element.animate([
      { opacity: .56, transform: "translateY(9px)" },
      { opacity: 1, transform: "none" }
    ], { duration: 330, easing: "cubic-bezier(.18,.81,.21,1)" });
  }

  function settle(field, delay = 0) {
    if (!allowed() || !field?.animate) return;
    field.animate([
      { offset: 0, transform: "translateY(9px) scale(.982)", backgroundColor: "#e1e3ff", boxShadow: "0 0 0 0 #bebefa" },
      { offset: .54, transform: "translateY(-2px) scale(1.013)", boxShadow: "0 0 0 5px #a5a7f351" },
      { offset: .78, transform: "translateY(1px) scale(.997)" },
      { offset: 1, transform: "none", backgroundColor: "#eeefff", boxShadow: "0 0 0 0 #a5a7f300" }
    ], { duration: 670, delay, easing: "cubic-bezier(.16,.73,.24,1)" });
  }

  function transfer(origin, field, copy) {
    if (!allowed() || !field?.animate) return;
    const target = field.querySelector("textarea").getBoundingClientRect();
    if (!rectVisible(origin) || !rectVisible(target)) {
      settle(field);
      return;
    }
    const item = document.createElement("div");
    const width = Math.min(origin.width + 18, 370);
    item.className = "flight-copy";
    item.setAttribute("aria-hidden", "true");
    item.textContent = copy;
    Object.assign(item.style, {
      left: origin.left - 8 + "px", top: origin.top - 8 + "px",
      width: width + "px", maxHeight: Math.min(innerHeight / 4, 125) + "px",
    });
    document.body.append(item);
    travelling = item;
    const dx = target.left - origin.left + 10;
    const dy = target.top - origin.top + 13;
    const endScale = Math.max(.72, Math.min(1.13, target.width / width));
    const arch = Math.abs(dy) > 130 ? 40 : 21;
    const frames = Array.from({ length: 19 }, (_, index) => {
      const f = index / 18;
      const out = 1 - (1 - f) ** 3.1;
      const bend = Math.sin(out * Math.PI);
      return {
        transform: "translate(" + (dx * out + arch * bend) + "px," + (dy * out - 17 * bend) +
          "px) scale(" + (1 + (endScale - 1) * out + .04 * bend) + ")",
        transformOrigin: "top left",
        opacity: f < .12 ? .45 + 4.5 * f : f > .54 ? Math.max(0, (1 - f) / .46) : 1
      };
    });
    const flight = item.animate(frames, { duration: 530, easing: "linear", fill: "both" });
    activeFlight = flight;
    settle(field, 110);
    void flight.finished.catch(() => {}).then(() => {
      item.remove();
      if (activeFlight === flight) {
        activeFlight = null;
        travelling = null;
      }
    });
  }

  window.RethinkMotion = { allowed, cancel, reveal, transfer, settle };
})();
