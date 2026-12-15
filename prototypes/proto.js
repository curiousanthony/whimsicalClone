// Tiny shared behaviour for the prototypes: mode switching, panels, keyboard keys.
// Decisions (Anthony, 15 Dec 2026): drawing is its own mode (H enters, Q/Esc exit, toolbar swaps);
// shortcuts match the character typed (so we read e.key, never e.code).
(function () {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));

  function setMode(mode) {
    document.body.dataset.mode = mode;
    $$("[data-mode-btn]").forEach(b => {
      const on = b.dataset.modeBtn === mode;
      b.classList.toggle("active", on);
      if (b.classList.contains("tbtn") || b.classList.contains("tool")) {
        // In diagram/wireframe mode the pencil is a plain tool; in drawing mode it marks the active mode.
        if (b.dataset.modeBtn === "drawing") b.classList.toggle("active", mode === "drawing");
      }
    });
    $$("[data-show-mode]").forEach(el => el.classList.toggle("mode-off", !el.dataset.showMode.split(" ").includes(mode)));
    $$("[data-mode-label]").forEach(el => el.textContent = { diagram: "Diagram", wireframe: "Wireframe", drawing: "Drawing" }[mode] || mode);
    document.dispatchEvent(new CustomEvent("modechange", { detail: mode }));
  }
  $$("[data-mode-btn]").forEach(b => b.addEventListener("click", () => setMode(b.dataset.modeBtn)));

  function toggle(id, force) {
    const el = document.getElementById(id);
    if (!el) return false;
    const show = force === undefined ? el.classList.contains("hidden") : force;
    el.classList.toggle("hidden", !show);
    return show;
  }
  $$("[data-toggle]").forEach(b => b.addEventListener("click", e => { e.stopPropagation(); toggle(b.dataset.toggle); }));
  $$("[data-close]").forEach(b => b.addEventListener("click", () => toggle(b.dataset.close, false)));

  // Tool selection highlight inside a toolbar
  $$(".toolbar .tool[data-tool], .toolbar .tbtn[data-tool]").forEach(t => t.addEventListener("click", () => {
    $$(".toolbar .tool[data-tool], .toolbar .tbtn[data-tool]").forEach(x => x.classList.remove("active"));
    t.classList.add("active");
    if (t.dataset.opens) toggle(t.dataset.opens, true);
  }));

  // Icon picker search filter
  const search = $("#icon-search");
  if (search) search.addEventListener("input", () => {
    const q = search.value.trim().toLowerCase();
    $$("[data-icon-name]").forEach(i => i.classList.toggle("hidden", q && !i.dataset.iconName.includes(q)));
  });
  $$(".style-toggle button").forEach(b => b.addEventListener("click", () => {
    $$(".style-toggle button").forEach(x => x.classList.remove("active")); b.classList.add("active");
    const p = b.closest(".icon-picker"); if (p) p.dataset.style = b.dataset.style;
  }));

  window.proto = { setMode, toggle };

  document.addEventListener("keydown", e => {
    if (e.target.matches && e.target.matches("input, textarea")) { if (e.key === "Escape") e.target.blur(); return; }
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key.toLowerCase();
    const mode = document.body.dataset.mode;
    if (e.key === "Escape") {
      // A page can claim Esc first (e.g. cancel icon placement).
      const ev = new CustomEvent("protoescape", { cancelable: true });
      document.dispatchEvent(ev);
      if (ev.defaultPrevented) return;
      const open = ["icon-picker", "all-tools", "tool-options"].filter(id => { const el = document.getElementById(id); return el && !el.classList.contains("hidden"); });
      if (open.length) { open.forEach(id => toggle(id, false)); return; }
      if (mode === "drawing" || mode === "wireframe") setMode("diagram");
      return;
    }
    if (k === "w") setMode(mode === "wireframe" ? "diagram" : "wireframe");
    else if (k === "q") setMode("diagram");
    else if (k === "h" && !e.shiftKey) { if (mode !== "drawing") setMode("drawing"); }
    else if (k === "x" && mode !== "drawing") toggle("icon-picker");
    else if (e.key === "/") { e.preventDefault(); toggle("all-tools"); }
    else if (mode === "drawing" && ["s", "e"].includes(k)) {
      const btn = $(".toolbar [data-draw-tool='" + k + "']");
      if (btn) btn.click();
    }
  });

  setMode(document.body.dataset.mode || "diagram");
})();
