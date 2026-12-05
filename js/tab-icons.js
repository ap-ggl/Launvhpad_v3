// Icon art (js/tab-icons-svg.js, generated from icons-animation.html and assets/icons/anim-src/).
// Each <span class="static-ico" data-icon="…"> (State 1 strip, State 2 banner, Floating summaries)
// gets the inline SVG; colours come from --ico-* custom properties (css/lobby.css).
// The animated tab bar icons were removed with the Tabs full view; see git history (main) for them.
(function staticIcons() {
  const ART = window.TAB_ICON_SVG;
  if (!ART) return;
  let uid = 0;
  document.querySelectorAll('.static-ico[data-icon]').forEach(host => {
    const art = ART[host.dataset.icon];
    if (art) host.innerHTML = `<svg viewBox="0 0 100 100" aria-hidden="true">${art.replace(/UID/g, `staticico${++uid}`)}</svg>`;
  });
})();
