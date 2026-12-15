// Tiny shared behaviour for the prototypes: mode switching, panels, keyboard keys.
(function () {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));

  function setMode(mode) {
    document.body.dataset.mode = mode;
    $$("[data-mode-btn]").forEach(b => b.classList.toggle("active", b.dataset.modeBtn === mode));
    $$("[data-show-mode]").forEach(el => el.classList.toggle("mode-off", !el.dataset.showMode.split(" ").includes(mode)));
    $$("[data-mode-label]").forEach(el => el.textContent = { diagram: "Diagram", wireframe: "Wireframe", drawing: "Drawing" }[mode] || mode);
  }
  $$("[data-mode-btn]").forEach(b => b.addEventListener("click", () => setMode(b.dataset.modeBtn)));

  function toggle(id, force) {
    const el = document.getElementById(id);
    if (!el) return;
    const show = force === undefined ? el.classList.contains("hidden") : force;
    el.classList.toggle("hidden", !show);
  }
  $$("[data-toggle]").forEach(b => b.addEventListener("click", e => { e.stopPropagation(); toggle(b.dataset.toggle); }));
  $$("[data-close]").forEach(b => b.addEventListener("click", () => toggle(b.dataset.close, false)));

  // Tool selection highlight inside a toolbar
  $$(".toolbar .tool[data-tool]").forEach(t => t.addEventListener("click", () => {
    $$(".toolbar .tool[data-tool]").forEach(x => x.classList.remove("active"));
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

  document.addEventListener("keydown", e => {
    if (e.target.matches("input, textarea")) { if (e.key === "Escape") e.target.blur(); return; }
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key.toLowerCase();
    const mode = document.body.dataset.mode;
    if (k === "w") setMode(mode === "wireframe" ? "diagram" : "wireframe");
    else if (k === "q") setMode("diagram");
    else if (k === "h" && !e.shiftKey) setMode("drawing");
    else if (k === "x") toggle("icon-picker");
    else if (e.key === "/") { e.preventDefault(); toggle("all-tools"); }
    else if (k === "escape") { ["icon-picker", "all-tools", "tool-options"].forEach(id => toggle(id, false)); }
  });

  setMode(document.body.dataset.mode || "diagram");
})();
