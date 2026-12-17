// Promo card accordion (every card with sections): panels are [Main, section 1..4]; handle i
// sits between panel i and panel i+1 and controls panel i+1. Exactly one panel is open;
// closing a section reopens Main. Deep link the Raffles card with ?open=swap|prizes|games|rules.
document.querySelectorAll('.promo-card').forEach(function promoAccordion(card) {
  if (!card.querySelector('.promo-main')) return;
  const panels = [card.querySelector('.promo-main'), ...card.querySelectorAll('.promo-section')];
  const handles = [...card.querySelectorAll('.info-handle')];
  const CHEVRON_UP = 'assets/icons/chevron-up.svg';
  const CHEVRON_DOWN = 'assets/icons/chevron-down.svg';

  // Short-card fallback (cards with .promo-card__body[data-flow-below]): when the card is shorter
  // than that, the body gets .is-flow — panels open to their full content height and the whole
  // body (Main, handles, sections) scrolls. Panels animate their height in JS since auto heights
  // can't be transitioned; the body scrolls so the opened section starts at the top.
  const body = card.querySelector('.promo-card__body[data-flow-below]');
  const isFlow = () => !!body?.classList.contains('is-flow');
  const frame = p => {
    const cs = getComputedStyle(p);
    return { height: cs.height, paddingTop: cs.paddingTop, paddingBottom: cs.paddingBottom };
  };

  function open(index, instant = false) {
    const changed = isFlow() ? panels.filter((p, i) => p.classList.contains('is-open') !== (i === index)) : [];
    const from = changed.map(frame);
    changed.forEach(p => p.getAnimations().forEach(a => a.cancel()));
    panels.forEach((panel, i) => {
      const isOpen = i === index;
      panel.classList.toggle('is-open', isOpen);
      panel.inert = !isOpen;
    });
    handles.forEach((handle, i) => {
      const isOpen = i + 1 === index;     // handle directly above the open panel: BottomOpen
      handle.classList.toggle('is-open', isOpen);
      handle.classList.toggle('is-top-open', i === index);   // directly below it: TopOpen; the rest Closed
      handle.setAttribute('aria-expanded', String(isOpen));
      handle.querySelectorAll('img').forEach(img => { img.src = isOpen ? CHEVRON_DOWN : CHEVRON_UP; });
    });
    if (!changed.length) return;

    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    // Opened section's handle to the top: sum of the final heights above it (offsetTop would
    // report the sticky handle's stuck position instead)
    let top = 0;
    for (let el = index === 0 ? null : handles[index - 1].previousElementSibling; el; el = el.previousElementSibling) top += el.offsetHeight;
    if (!instant && !reduce && card.closest('.screen.is-ready')) {
      const duration = parseFloat(getComputedStyle(card).getPropertyValue('--acc-dur')) * 1000 || 180;
      const easing = getComputedStyle(card).getPropertyValue('--acc-ease').trim() || 'ease-out';
      changed.forEach((p, k) => {
        p.animate([from[k], frame(p)], { duration, easing }).finished.then(updateFades, () => {});
      });
    }
    body.scrollTo({ top, behavior: instant ? 'instant' : reduce ? 'auto' : 'smooth' });
  }

  // Top/bottom fades on the flow body: each shows only while content is hidden past that edge
  function updateFades() {
    if (!body) return;
    const flow = isFlow();
    body.classList.toggle('is-scrolled', flow && body.scrollTop > 0);
    body.classList.toggle('has-more', flow && body.scrollTop + body.clientHeight < body.scrollHeight - 1);
  }
  if (body) {
    body.addEventListener('scroll', updateFades, { passive: true });
    new ResizeObserver(() => {
      const flow = card.clientHeight < +body.dataset.flowBelow;
      if (flow !== isFlow()) {
        panels.forEach(p => p.getAnimations().forEach(a => a.cancel()));
        body.classList.toggle('is-flow', flow);
        body.scrollTop = 0;
      }
      updateFades();
    }).observe(card);
  }

  handles.forEach((handle, i) => {
    handle.addEventListener('click', () => {
      open(panels[i + 1].classList.contains('is-open') ? 0 : i + 1);
    });
  });

  // "Swap Tickets for Prizes" button on Main opens the Swap Tickets section (one naming its section: below)
  card.querySelector('.promo-main .btn--attention:not([data-opens], [data-preview])')?.addEventListener('click', () => open(1));
  // Any [data-opens="<section id>"] in the card opens that section (e.g. Prize Drops "Not Active" → Games)
  card.querySelectorAll('[data-opens]').forEach(btn => {
    const i = panels.findIndex(p => p.id === btn.dataset.opens);
    if (i > 0) btn.addEventListener('click', () => open(i));
  });
  // Card left out of view (cardDeck) → back to Main, without animating
  card.addEventListener('promo:reset', () => { if (!panels[0].classList.contains('is-open')) open(0, true); });

  const names = card.id === 'promo-raffles' ? ['main', 'swap', 'prizes', 'games', 'rules'] : [];
  const requested = names.indexOf(new URLSearchParams(location.search).get('open'));
  open(requested > 0 ? requested : 0);
});

// Prototype controls: each switch adds a .no-<name> class to the screen; the hidden bars
// collapse to 0 and the game area / promo card grow into the freed space.
//   Jackpot Madness → JackpotMadness bar                   on by default  (?jackpot=off)
//   Safari          → Status Bar, URL Bar, Bottom Nav Bar  off by default (?safari=on)
(function protoToggles() {
  const screen = document.querySelector('.screen');
  if (!screen) return;
  const params = new URLSearchParams(location.search);

  [['toggle-jackpot', 'jackpot', true], ['toggle-safari', 'safari', false]].forEach(([id, name, defaultOn]) => {
    const btn = document.getElementById(id);
    if (!btn) return;
    const set = on => {
      screen.classList.toggle(`no-${name}`, !on);
      btn.setAttribute('aria-pressed', String(on));
    };
    btn.addEventListener('click', () => set(btn.getAttribute('aria-pressed') !== 'true'));
    const param = params.get(name);
    set(param === 'on' ? true : param === 'off' ? false : defaultOn);
  });

  // Launchpad type + state → data-lp-type / data-lp-state on the screen (?type=, ?state=; Floating by default).
  //   Both types: hidden | compact | full (the same names, so both can follow the same behaviour patterns).
  //   Compact / Hidden are one pill for both types (.overlay__fl: chevron toggle + summary card deck), drawn
  //   over the game; only its place, size and the cards' layout differ (css). Full is shared too.
  // CSS animates the overlay between states; content of inactive states is made inert.
  const radios = [...document.querySelectorAll('input[name="lp-state"]')];
  const typeRadios = [...document.querySelectorAll('input[name="lp-type"]')];
  const fullLayer = document.querySelector('.overlay__s3');
  const floatLayer = document.querySelector('.overlay__fl');
  const flToggle = document.querySelector('.fl-toggle');
  const flOpen = document.querySelector('.fl-open');
  const STATES = ['hidden', 'compact', 'full'];
  const HOME = 'compact';   // where ✕ from Full lands
  const lpType = () => screen.dataset.lpType || 'dropdown';
  const overlay = document.querySelector('.overlay');
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let bounce = null;

  // Launchpad size/shape bounce. Reads the current geometry, switches state, reads the target
  // geometry from CSS, then animates old → slightly past target → back. Overshoot is capped in px
  // (not proportional) so a big Full → Compact collapse doesn't dip below the strip's height.
  const GEOMETRY = ['top', 'height', 'left', 'right',
    'borderTopLeftRadius', 'borderTopRightRadius', 'borderBottomLeftRadius', 'borderBottomRightRadius'];
  const readGeometry = () => {
    const cs = getComputedStyle(overlay);
    return Object.fromEntries(GEOMETRY.map(p => [p, parseFloat(cs[p])]));
  };
  const overshoot = d => (d === 0 ? 0 : Math.sign(d) * Math.min(Math.abs(d) * 0.03 + 0.75, 6));
  const BOUNCE_MS = 200;   // keep in sync with --lp-dur in css/lobby.css

  const frame = f => Object.fromEntries(GEOMETRY.map(p => [p, `${f(p)}px`]));
  function animateGeometry(from, to) {
    const over = p => overshoot(to[p] - from[p]);
    bounce = overlay.animate([
      { ...frame(p => from[p]), easing: 'cubic-bezier(0.3, 0, 0.3, 1)' },
      { ...frame(p => to[p] + over(p)), offset: 0.6, easing: 'ease-in-out' },
      { ...frame(p => to[p] - over(p) * 0.35), offset: 0.82, easing: 'ease-in-out' },
      frame(p => to[p]),
    ], { duration: BOUNCE_MS });
    bounce.onfinish = () => { bounce = null; };
  }
  // Floating Full ↔ Compact/Hidden: Full drops in from (and retracts to) the top edge, full width,
  // instead of growing out of the pill. On the way back the pill waits (.lp-pill-wait) until Full
  // has retracted, then fades in.
  function retractToTop(from) {
    screen.classList.add('lp-pill-wait');
    bounce = overlay.animate([frame(p => from[p]), frame(p => (p === 'height' ? 0 : from[p]))],
      { duration: BOUNCE_MS, easing: 'cubic-bezier(0.4, 0, 1, 1)' });
    const done = () => { bounce = null; screen.classList.remove('lp-pill-wait'); };
    bounce.onfinish = done;
    bounce.oncancel = done;
  }
  const isPill = n => lpType() === 'floating' && (n === 'compact' || n === 'hidden');

  // Compact ↔ Hidden (both types, same logic): the launchpad leaves the way its chevron points — Dropdown up
  // out of the game area, Floating out to the left — the state switches while it's out of view, and the
  // new look comes back in from that edge with a follow-through: it flies in slightly stretched along the
  // way it moves, overshoots (Floating 10px, Dropdown 5px) squashing a little, springs back, then settles
  // (settleIn). A look that sits on the edge (Floating Hidden's tab, Dropdown's strip and its Hidden chevron)
  // never leaves it: it overshoots by growing from that edge by the same distance, and springs back by
  // shrinking, thinning across as it stretches and bulging as it shrinks. Only the axis differs per type.
  const SWAP_OUT_MS = 160, SWAP_IN_MS = 560, SWAP_MS = SWAP_OUT_MS + SWAP_IN_MS;
  const isSwap = (a, b) => a !== b && ['compact', 'hidden'].includes(a) && ['compact', 'hidden'].includes(b);
  const offEdge = (px = false) => {   // just past the edge, shadow included (12px blur + 4px spread)
    const y = lpType() === 'dropdown';
    const d = -((y ? overlay.offsetTop + overlay.offsetHeight : overlay.offsetLeft + overlay.offsetWidth) + 16);
    return px ? d : `translate${y ? 'Y' : 'X'}(${d}px)`;
  };
  const settleIn = from => {
    const y = lpType() === 'dropdown';
    const transformOrigin = y ? 'center top' : 'left center';   // the edge it comes from
    const over = y ? 5 : 10;
    const len = y ? overlay.offsetHeight : overlay.offsetWidth;
    const onEdge = (y ? overlay.offsetTop : overlay.offsetLeft) <= 0;
    // offset along the axis, scale along it (stretch > 1 / squash < 1) and across it
    const f = (d, along, across, easing) => ({
      transformOrigin, easing,
      transform: y ? `translateY(${d}px) scaleY(${along}) scaleX(${across})` : `translateX(${d}px) scaleX(${along}) scaleY(${across})`,
    });
    // past its place by d: moved (free) or grown from the edge (on the edge)
    const past = (d, along, across, easing) => (onEdge ? f(0, (len + d) / len, across, easing) : f(d, along, across, easing));
    return [
      { ...f(from, 1.015, 0.99, 'cubic-bezier(0.2, 0.6, 0.35, 1)') },
      { ...past(over, 0.985, onEdge ? 0.988 : 1.012, 'ease-in-out'), offset: 0.4 },
      { ...past(-over * 0.4, 1.006, onEdge ? 1.006 : 0.997, 'ease-in-out'), offset: 0.66 },
      { ...past(over * 0.15, 0.998, 1.002, 'ease-in-out'), offset: 0.84 },
      f(0, 1, 1),
    ];
  };
  let swap = null;   // { to, phase: 'out' | 'in' | 'back', anim }
  const endSwap = () => {
    swap?.anim.cancel();
    swap = null;
    screen.classList.remove('lp-swapping');
  };
  function swapTo(n) {
    const s = swap = { to: n, phase: 'out' };
    screen.classList.add('lp-swapping');   // the game area clips it at the edge
    radios.forEach(r => { r.checked = r.value === n; });
    s.anim = overlay.animate([{ transform: 'none' }, { transform: offEdge() }],
      { duration: SWAP_OUT_MS, easing: 'cubic-bezier(0.4, 0, 1, 1)', fill: 'forwards' });
    s.anim.onfinish = () => {
      if (swap !== s) return;
      screen.classList.add('lp-snap');   // out of view: the new look applies at once, no transitions
      applyState(n);
      const from = offEdge(true);   // reads the new layout
      screen.classList.remove('lp-snap');
      s.anim.cancel();
      s.phase = 'in';
      s.anim = overlay.animate(settleIn(from), { duration: SWAP_IN_MS });
      s.anim.onfinish = () => { if (swap === s) endSwap(); };
    };
  }
  // The state itself: data-lp-state, the radios, what can be focused / tapped
  const applyState = n => {
    screen.dataset.lpState = n;
    radios.forEach(r => { r.checked = r.value === n; });
    if (fullLayer) fullLayer.inert = n !== 'full';
    if (floatLayer) {
      floatLayer.inert = n === 'full';
      flOpen.inert = n !== 'compact';
      flToggle.setAttribute('aria-expanded', String(n === 'compact'));
      flToggle.setAttribute('aria-label', n === 'compact' ? 'Hide launchpad' : 'Show launchpad');
    }
  };
  // Where the launchpad is heading (a swap may not have switched the state yet)
  const targetState = () => swap?.to ?? screen.dataset.lpState;

  // typeFrom: the geometry before a type switch (setType), so the same state in the other type animates too
  const setState = (n, typeFrom = null) => {
    if (swap) {
      // Toggled back before the old look has left: it just returns
      if (swap.phase === 'out' && n === screen.dataset.lpState && !typeFrom) {
        swap.phase = 'back';
        swap.to = n;
        radios.forEach(r => { r.checked = r.value === n; });
        swap.anim.onfinish = endSwap;
        swap.anim.reverse();
        return;
      }
      if (swap.to === n && !typeFrom) return;   // already heading there
      endSwap();
    }
    const prev = screen.dataset.lpState;
    const animate = overlay && screen.classList.contains('is-ready') && !reduceMotion.matches
      && (prev !== n || !!typeFrom);
    if (animate && !typeFrom && isSwap(prev, n)) { bounce?.cancel(); swapTo(n); return; }
    const from = animate ? typeFrom || readGeometry() : null;   // includes any in-flight bounce
    bounce?.cancel();

    applyState(n);

    if (!animate) return;
    if (isPill(prev) && n === 'full') {
      const to = readGeometry();
      animateGeometry({ ...to, height: 0 }, to);
    } else if (prev === 'full' && isPill(n)) {
      retractToTop(from);
    } else {
      animateGeometry(from, readGeometry());
    }
  };
  radios.forEach(r => r.addEventListener('change', () => setState(r.value)));

  // Type switch: keeps the state (both types have the same three) and morphs into the other type's look
  const setType = t => {
    const from = overlay && screen.classList.contains('is-ready') && screen.dataset.lpType !== t ? readGeometry() : null;
    screen.dataset.lpType = t;
    typeRadios.forEach(r => { r.checked = r.value === t; });
    setState(screen.dataset.lpState, from);
  };
  typeRadios.forEach(r => r.addEventListener('change', () => setType(r.value)));
  // Compact (both types): chevron toggles Compact ↔ Hidden (no timers between states). Compact shows one summary card
  // per promo the player has joined (incl. ended / not on this game), then — if any promos aren't joined
  // yet — one "Join more promotions" card instead of theirs. They're stacked with the next one peeking
  // out; every 7s while shown the top card slides out left and the next takes its place, looping.
  // Tapping opens Full on the top card's promo card, or for the join card on the first promo not
  // joined (lp:show-card → cardDeck). Each summary's number is copied from its card's stats cell.
  const slides = [...(flOpen?.querySelectorAll('.fl-slide') || [])];
  const joinSlide = slides.find(s => s.classList.contains('fl-slide--join'));
  const noteSlide = slides.find(s => s.classList.contains('fl-slide--note'));   // text notification (notify)
  let noteBack = null, noteRestore = null;   // the card it interrupted; 'hidden' if it opened Compact
  const statCell = s => [...(document.getElementById(s.dataset.card)?.querySelectorAll('.stats-bar__stat') || [])]
    .find(c => c.querySelector('span')?.textContent.trim() === s.dataset.stat)?.querySelector('strong');
  slides.forEach(s => { const n = s.querySelector('strong'); if (n && s.dataset.stat) n.textContent = statCell(s)?.textContent.trim() ?? ''; });
  const promos = () => window.promoCards?.list || [];
  slides.forEach(s => {   // Dropdown shows each card's full title (as on the Full card)
    const name = s.querySelector('.fl-open__name');
    if (name) name.textContent = promos().find(c => c.id === s.dataset.card)?.title ?? '';
  });
  // Ended and upcoming ones can't be joined; upcoming ones have no summary (nothing to show yet)
  const notJoined = () => promos().filter(c => c.participation === 'not-joined' && !c.ended && !c.upcoming);
  const rotation = () => {
    const r = slides.filter(s => {
      const c = promos().find(x => x.id === s.dataset.card);
      return s !== joinSlide && s !== noteSlide && c?.participation !== 'not-joined' && !c?.upcoming;
    });
    if (joinSlide && notJoined().length) r.push(joinSlide);
    return r;
  };
  // The card after s in the rotation (s itself may have just left it: then the next one that's still in)
  const nextAfter = s => {
    const r = rotation();
    if (s === noteSlide) return r.includes(noteBack) ? noteBack : r[0];   // back to the card it interrupted
    if (r.includes(s)) return r[(r.indexOf(s) + 1) % r.length];
    return slides.slice(slides.indexOf(s) + 1).find(x => r.includes(x)) ?? r[0];
  };
  // Per summary: 3s logo, 1s fade (css), 3s icon. Ended promos only 4s: 1.5s logo, 1s fade, 1.5s icon.
  const SLIDE_MS = 7000, LOGO_MS = 3000, ENDED_MS = 4000, ENDED_LOGO_MS = 1500, MOVE_MS = 500;   // 0.5s slide (css)
  const ended = s => s.classList.contains('is-ended');
  let slideIndex = 0, slideTimer = null, logoTimer = null, longTimer = null, unlockTimer = null, winning = false;
  const without = (el, cls, fn) => { el.classList.add(cls); fn(); void el.offsetWidth; el.classList.remove(cls); };
  // Logo back on without the fade (for cards out of sight, so each arrives showing its logo)
  const logoNow = s => without(s, 'no-fade', () => s.classList.add('is-logo'));
  const updateLabel = () => {
    const s = slides[slideIndex];
    if (s === joinSlide) { flOpen.setAttribute('aria-label', 'Join more promotions'); return; }
    if (s === noteSlide) { flOpen.setAttribute('aria-label', noteSlide.dataset.name); return; }
    const info = ended(s) ? 'ended' : s.classList.contains('is-lowbet') ? `increase bet to ${s.dataset.minBet}`
      : s.dataset.info ?? `${s.querySelector('strong').textContent} ${s.querySelector('.fl-open__info span').textContent}`;
    const t = s.querySelector('.fl-open__timer strong').textContent;
    const left = urgent(s) ? `, ${t} seconds left` : timerMode(s) === 'long' ? `, ${t} remaining` : '';
    flOpen.setAttribute('aria-label', `Open ${s.dataset.name}: ${info.toLowerCase()}${left}`);
  };
  const showSlide = i => {
    const prev = slides[slideIndex], top = slides[i], next = nextAfter(top);
    if (i !== slideIndex) {
      if (prev === noteSlide) noteRestore = null;   // moved on: nothing to close afterwards
      prev.dataset.pos = 'out';   // slides off to the left, then waits at the back
      setTimeout(() => {
        if (prev.dataset.pos !== 'out') return;
        without(prev, 'no-anim', () => { delete prev.dataset.pos; prev.classList.remove('is-long-timer', 'is-unlocked'); });   // its once is used
        logoNow(prev);
      }, MOVE_MS);
    }
    slides.forEach(s => { if (s !== prev || i === slideIndex) delete s.dataset.pos; });
    slideIndex = i;
    if (!top.classList.contains('is-logo')) logoNow(top);
    if ('longDue' in top.dataset && !urgent(top)) {   // a mark was crossed since it was last shown
      delete top.dataset.longDue;
      top.classList.add('is-long-timer');
      renderTimer(top);
      // Only one card in the rotation (nothing slides it out): drop the timer after its 7s anyway
      clearTimeout(longTimer);
      longTimer = setTimeout(() => {
        if (slides[slideIndex] !== top || rotation().length > 1) return;   // the rotation slides it out
        top.classList.remove('is-long-timer');
        renderTimer(top);
        pillTimer();
        updateLabel();
      }, SLIDE_MS);
    }
    top.dataset.pos = '0';
    if (next && next !== top) { next.dataset.pos = '1'; logoNow(next); }
    // Campaign logo first, then it fades into the promo icon
    clearTimeout(logoTimer);
    logoTimer = setTimeout(() => top.classList.remove('is-logo'), ended(top) ? ENDED_LOGO_MS : LOGO_MS);
    armUnlock(top);
    updateLabel();
    pillTimer();
  };
  const runSlides = () => {
    clearTimeout(slideTimer); slideTimer = null;
    const top = slides[slideIndex];
    if (screen.dataset.lpState === 'compact' && (rotation().length > 1 || top === noteSlide) && !winning && !urgent(top)) {
      slideTimer = setTimeout(() => {
        if (top === noteSlide && noteRestore) { setState(noteRestore); return; }   // it opened Compact: close again
        showSlide(slides.indexOf(nextAfter(slides[slideIndex])));
        runSlides();
      }, ended(slides[slideIndex]) ? ENDED_MS : SLIDE_MS);
    }
  };
  // Timers on the summaries (lp:tick, card.remaining from the promo clock), one box (.fl-open__timer) in
  // two modes (Figma 7341:76575 for Floating):
  //   Last 60s (.is-timer): the seconds left; the rotation holds on that card until the promo ends, when
  //     its Ended summary shows for its 4s as usual.
  //   End time nearing (.is-long-timer): "hh:mm:ss REMAINING". When the time left crosses a mark (3h, 2h,
  //     1h, 30min, 15min, 5min) the card is flagged (data-long-due); the next time it comes up — no jump
  //     to it — it shows the long timer for its usual 7s, once, then the flag is gone.
  // Floating's card and pill widen for the box while that card is on top (data-timer on .overlay →
  // --extra, and each card's own width, in css). Pill, deck window and card all resize as one motion on
  // the summary slide's 0.5s curve (no bounce), so the box comes and goes with its card.
  // Dropdown's strip has room: the box sits at its right end instead.
  const URGENT_S = 60;
  const LONG_MARKS = [3 * 3600, 2 * 3600, 3600, 1800, 900, 300];
  const urgent = s => !!s?.classList.contains('is-timer');
  const timerMode = s => (urgent(s) ? 'sec' : s?.classList.contains('is-long-timer') ? 'long' : '');
  const hms = r => [Math.floor(r / 3600), Math.floor(r / 60) % 60, r % 60].map(n => String(n).padStart(2, '0')).join(':');
  const cardOf = s => promos().find(c => c.id === s?.dataset.card);
  const renderTimer = s => {
    const mode = timerMode(s), r = cardOf(s)?.remaining ?? 0;
    s.querySelector('.fl-open__timer strong').textContent = mode === 'sec' ? r : mode === 'long' ? hms(r) : '';
    s.querySelector('.fl-open__timer span').textContent = mode === 'long' ? 'REMAINING' : 'SEC';
  };
  // A text notification widens it the same way, by its own measured width (--own, inline).
  function pillTimer() {
    const top = slides[slideIndex];
    if (top === noteSlide) sizeNote();
    const mode = top === noteSlide ? 'note' : timerMode(top);
    const extra = mode === 'note' && lpType() === 'floating' ? noteSlide.style.getPropertyValue('--own') : '';
    if (!overlay || ((overlay.dataset.timer ?? '') === mode && overlay.style.getPropertyValue('--extra') === extra)) return;
    const animate = lpType() === 'floating' && screen.dataset.lpState === 'compact' && !swap && !bounce
      && screen.classList.contains('is-ready') && !reduceMotion.matches;
    const from = animate ? readGeometry() : null;
    if (mode) overlay.dataset.timer = mode; else delete overlay.dataset.timer;
    if (extra) overlay.style.setProperty('--extra', extra); else overlay.style.removeProperty('--extra');
    if (!animate) return;
    const to = readGeometry();
    const b = bounce = overlay.animate([frame(p => from[p]), frame(p => to[p])],
      { duration: MOVE_MS, easing: 'cubic-bezier(0.4, 0, 0.2, 1)' });
    b.onfinish = b.oncancel = () => { if (bounce === b) bounce = null; };
  }
  // detail.before: the time left before this change (the previous second, or before a Progress button)
  document.addEventListener('lp:tick', ({ detail: { card, before } }) => {
    const s = slides.find(x => x.dataset.card === card.id);
    if (!s) return;
    const r = card.remaining, live = !card.ended && !card.upcoming;
    const on = live && r > 0 && r <= URGENT_S;
    if (live && LONG_MARKS.some(m => before > m && r <= m)) s.dataset.longDue = '';
    if (!live || on) {   // over, or the 60s timer takes over
      delete s.dataset.longDue;
      s.classList.remove('is-long-timer');
    }
    const changed = urgent(s) !== on;
    s.classList.toggle('is-timer', on);
    renderTimer(s);
    pillTimer();
    if (changed && !winning) runSlides();   // hold on it / move on once it's over
    if (s === slides[slideIndex]) updateLabel();
  });
  // Progress → 60s (promo participation panel): Compact, showing that promo's summary with its timer
  // (if the player has a summary for it; otherwise just Compact)
  document.addEventListener('lp:spotlight', ({ detail: id }) => {
    const s = slides.find(x => x.dataset.card === id);
    if (targetState() !== 'compact') setState('compact');
    if (s && rotation().includes(s) && slides[slideIndex] !== s) showSlide(slides.indexOf(s));
    if (!winning) runSlides();
  });
  // A summary's look from its promo's status: LowBet (red, "Increase bet to …") or Ended (grey, "ENDED")
  const applyStatus = (s, card, status) => {
    s.dataset.minBet = card.minBet;
    s.querySelector('.fl-open__lowbet').innerHTML = `INCREASE BET TO <br>${card.minBet}`;   // one line in Dropdown (css)
    s.classList.toggle('is-lowbet', status === 'lowbet');
    s.classList.toggle('is-ended', status === 'ended');
    s.dataset.status = status;   // colours the promo icon (css)
  };
  // MiniGames (.fl-slide--mg): the ring / bar and count show the spins toward the next level; with a level ready
  // to play, that level's mark, full ("50/50"), and halfway through its time on top "<Level> UNLOCKED" takes the
  // place of icon and ring (.is-unlocked; armUnlock). With nothing else in the rotation it keeps alternating.
  const applyMg = (s, card, status) => {
    const { next, ready } = window.promoCards.mgState(card, status);
    const show = ready ? { count: ready.at, total: ready.at } : next;
    const info = s.querySelector('.fl-open__info');
    info.style.setProperty('--p', (show.count / show.total).toFixed(3));
    info.classList.toggle('is-empty', !show.count);
    s.querySelector('.fl-open__count b').textContent = show.count;
    s.querySelector('.fl-open__count span small').textContent = `/${show.total}`;
    s.querySelector('.fl-open__unlocked b').textContent = ready?.name ?? '';
    s.dataset.info = ready ? `${ready.name} unlocked` : `${show.count} of ${show.total} spins`;
    const had = 'unlock' in s.dataset;
    if (ready) s.dataset.unlock = ''; else delete s.dataset.unlock;
    if (had !== !!ready && s === slides[slideIndex]) armUnlock(s);
  };
  function armUnlock(s) {
    clearTimeout(unlockTimer);
    s.classList.remove('is-unlocked');
    if (!('unlock' in s.dataset)) return;
    const flip = () => {
      if (slides[slideIndex] !== s || !('unlock' in s.dataset)) return;
      s.classList.toggle('is-unlocked');
      if (rotation().length <= 1) unlockTimer = setTimeout(flip, SLIDE_MS / 2);
    };
    unlockTimer = setTimeout(flip, SLIDE_MS / 2);
  }
  slides.forEach(s => {
    const card = promos().find(c => c.id === s.dataset.card);
    if (!card) return;
    const status = window.promoCards.resolveStatus(card, true);
    applyStatus(s, card, status);
    if (s.classList.contains('fl-slide--mg')) applyMg(s, card, status);
  });
  // Participation / min bet changed (promo participation panel, Join on a card): summaries follow the
  // status (applyStatus); the rotation follows who's joined — if the shown card left it, the next slides in
  document.addEventListener('lp:status', ({ detail: { card, status } }) => {
    const s = slides.find(sl => sl.dataset.card === card.id);
    if (s) applyStatus(s, card, status);
    if (s?.classList.contains('fl-slide--mg')) applyMg(s, card, status);
    const top = slides[slideIndex];
    if (top !== noteSlide && !rotation().includes(top)) showSlide(slides.indexOf(nextAfter(top)));
    else {
      slides.forEach(x => { if (x.dataset.pos === '1') delete x.dataset.pos; });
      const next = nextAfter(top);
      if (next && next !== top) { next.dataset.pos = '1'; logoNow(next); }
      updateLabel();
    }
    if (!winning) runSlides();
  });

  // Prototype "Triggers": one button per active (joined, on this game, min bet met) raffle or tournament
  // promo, rebuilt whenever participation changes (lp:status). Each plays that promo's value going up:
  //   Raffles: Grant Ticket, MY TICKETS +1. Tournament: Advance Position, MY POSITION one place closer to 1st.
  //   Both types: Compact shows that promo's summary (Hidden opens to Compact for the sequence), then
  //   celebrate() plays on it: what's on the left of the card fades out (Floating: the logo / icon box,
  //   Dropdown: the name), the card glows gold, particles fly from there into the number inside the card,
  //   the number bounces and changes, and the faded part comes back. The new value shows on the summary
  //   and the card's stats. After a 4s hold the launchpad goes back to the state it was opened from.
  //   In Full the value just changes.
  const wait = ms => new Promise(r => setTimeout(r, ms));
  // Gold confetti: small rectangles in a few gold shades that spin and tumble (rotateX flips them, so
  // they flutter) on a slight arc into the target. Transform / opacity only.
  const CONFETTI = ['var(--accent-1-mid)', 'var(--accent-1-dark)', '#ffd54a', '#fff1b8'];
  function particles(fx, toX, toY, duration, spawn, N = 18) {
    const r = Math.random;
    for (let k = 0; k < N; k++) {
      const p = document.createElement('i');
      p.className = 'fl-particle';
      const w = 3 + r() * 2.5, h = w * (1.8 + r() * 0.8);   // 3–5.5 × ~6–14px
      const { x0, y0 } = spawn(k);
      p.style.cssText = `width:${w}px;height:${h}px;left:${x0}px;top:${y0}px;--c:${CONFETTI[k % CONFETTI.length]}`;
      fx.append(p);
      const dx = toX - x0 + (r() - 0.5) * 12, dy = toY - y0 + (r() - 0.5) * 10;
      const lift = (r() - 0.5) * 18;   // slight arc
      const a0 = r() * 360, spin = (r() < 0.5 ? -1 : 1) * (240 + r() * 360);   // start angle, turn over the flight
      const flip = (r() < 0.5 ? -1 : 1) * (360 + r() * 540);                    // tumble
      const at = (t, x, y, sc) => `translate(${x}px, ${y}px) rotate(${a0 + spin * t}deg) rotateX(${flip * t}deg) scale(${sc})`;
      const anim = p.animate([
        { transform: at(0, 0, 0, 0.5), opacity: 0 },
        { transform: at(0.35, dx * 0.45, dy * 0.45 + lift, 1), opacity: 1, offset: 0.35 },
        { transform: at(0.9, dx, dy, 0.7), opacity: 0.95, offset: 0.9 },
        { transform: at(1, dx, dy, 0), opacity: 0 },
      ], { duration: duration * (0.7 + r() * 0.3), delay: r() * duration * 0.5, easing: 'cubic-bezier(0.4, 0, 0.6, 1)', fill: 'backwards' });
      anim.onfinish = anim.oncancel = () => p.remove();
    }
  }
  // Per promo type: the stat a trigger changes and how
  const EVENTS = {
    raffles: { stat: 'MY TICKETS', action: 'Grant Ticket', next: v => v + 1 },
    trophy: { stat: 'MY POSITION', action: 'Advance Position', next: v => Math.max(1, v - 1), done: v => v <= 1 },
  };
  const cardStat = (id, stat) => [...(document.getElementById(id)?.querySelectorAll('.stats-bar__stat') || [])]
    .find(c => c.querySelector('span')?.textContent.trim() === stat)?.querySelector('strong');
  // The promo's new value, everywhere it shows
  const advance = card => {
    const ev = EVENTS[card.icon], cell = cardStat(card.id, ev.stat);
    if (!cell) return;
    const next = String(ev.next(parseInt(cell.textContent, 10) || 0));
    cell.textContent = next;
    slides.forEach(sl => { if (sl.dataset.card === card.id && sl.dataset.stat === ev.stat) sl.querySelector('strong').textContent = next; });
    updateLabel();
    renderTriggers();   // a tournament at 1st has nowhere to go
  };
  const FLY = 900;
  const pop = num => num.animate([
    { transform: 'scale(1)' },
    { transform: 'scale(1.35)', offset: 0.4 },
    { transform: 'scale(0.95)', offset: 0.75 },
    { transform: 'scale(1)' },
  ], { duration: 450, easing: 'ease-out' });
  // A summary card's value going up (the basis for every such event): the part on the left of the card
  // fades out (Floating: logo / icon box, Dropdown: the name), particles fly from where it was into the
  // value, inside the card; the value bounces and update() changes it at the top of the bounce; then
  // the faded part comes back.
  async function celebrate(slide, update) {
    if (reduceMotion.matches) { update(); return; }
    const num = slide.querySelector('.fl-open__info strong');
    const target = num.offsetWidth ? num : slide.querySelector('.fl-open__info');
    slide.classList.add('is-collecting');
    const fx = document.createElement('span');
    fx.className = 'fl-slide__fx';
    fx.setAttribute('aria-hidden', 'true');
    slide.append(fx);
    await wait(250);   // box faded out
    const r = target.getBoundingClientRect(), box = fx.getBoundingClientRect();
    const src = slide.querySelector(lpType() === 'dropdown' ? '.fl-open__name' : '.fl-open__mark').getBoundingClientRect();
    const scale = box.width / fx.offsetWidth || 1;   // the phone screen may be scaled
    const at = (v, o) => (v - o) / scale;
    // Start anywhere in the faded part (a confetti piece is up to ~14px); at least 20px tall around its middle,
    // so a one-line name (Dropdown) still gives the particles some height
    const h = Math.max(src.height / scale, 20), y = at(src.top + src.height / 2, box.top) - h / 2;
    const from = () => ({
      x0: at(src.left, box.left) + Math.random() * Math.max(0, src.width / scale - 12),
      y0: y + Math.random() * (h - 12),
    });
    particles(fx, at(r.left + r.width / 2, box.left), at(r.top + r.height / 2, box.top), FLY, from, 18);
    await wait(FLY * 1.25);
    pop(num);
    await wait(180);   // value changes at the top of the bounce
    update();
    await wait(600);
    fx.remove();
    slide.classList.remove('is-collecting');
  }
  async function trigger(card) {
    const slide = slides.find(sl => sl.dataset.card === card.id);
    if (winning) return;
    const st = screen.dataset.lpState;
    if (st === 'full' || !slide) { advance(card); return; }
    winning = true;
    renderTriggers();   // greyed out until the sequence (incl. the 4s hold) ends
    let restore = null;
    clearTimeout(slideTimer); slideTimer = null;
    const target = slides.indexOf(slide);
    const needsRoll = slideIndex !== target;
    if (needsRoll) showSlide(target);
    if (st === 'hidden') { restore = 'hidden'; setState('compact'); }
    await wait(restore ? SWAP_MS + 100 : needsRoll ? MOVE_MS + 50 : 0);   // Compact open, summary in place
    await celebrate(slide, () => advance(card));

    await wait(4000);
    winning = false;
    renderTriggers();
    if (restore && screen.dataset.lpState === 'compact') setState(restore);
    else runSlides();
  }
  // Text notification (Figma 7345:76703): a one-off message shown as its own summary card for the usual
  // 7s, then the rotation goes on from the card it interrupted (which gets its full 7s again). Hidden
  // opens to Compact for it and closes again after; in Full there's nowhere to show it, so it's dropped.
  // Floating's card hugs the text (min the usual card width), widening the pill like a timer box.
  function sizeNote() {
    const box = noteSlide.querySelector('.fl-open__note'), cs = getComputedStyle(noteSlide);
    const own = lpType() === 'floating'
      ? Math.max(0, box.offsetWidth + 2 * parseFloat(cs.paddingLeft) - parseFloat(cs.getPropertyValue('--card-w'))) : 0;
    noteSlide.style.setProperty('--own', `${own}px`);
  }
  // Out of Compact (hidden, Full): the note is over; the card it interrupted is on top again, unseen
  function dropNote() {
    noteRestore = null;
    if (slides[slideIndex] !== noteSlide) return;
    without(noteSlide, 'no-anim', () => delete noteSlide.dataset.pos);
    slideIndex = slides.indexOf(nextAfter(noteSlide));
    pillTimer();
  }
  function notify(text) {
    if (!noteSlide || winning || targetState() === 'full') return;
    noteSlide.querySelector('.fl-open__note').textContent = text;
    noteSlide.dataset.name = text;
    clearTimeout(slideTimer); slideTimer = null;
    if (slides[slideIndex] !== noteSlide) { noteBack = slides[slideIndex]; showSlide(slides.indexOf(noteSlide)); }
    else { pillTimer(); updateLabel(); }   // already showing one: new text, its 7s start again
    if (targetState() === 'hidden') { noteRestore = 'hidden'; setState('compact'); }
    runSlides();
  }
  const NOTE_TEXT = 'Waiting for spin to finish';   // Figma's example; notify() takes any text

  // The trigger list: active raffles and tournaments only (status from lp:status, min bet included)
  const triggerList = document.getElementById('trigger-list');
  const statusOf = new Map(promos().map(c => [c.id, window.promoCards.resolveStatus(c, true)]));
  function renderTriggers() {
    if (!triggerList) return;
    triggerList.querySelectorAll(':scope > :not(legend)').forEach(el => el.remove());
    const nb = document.createElement('button');
    nb.type = 'button';
    nb.className = 'proto-toggle proto-action proto-trigger';
    nb.dataset.closesMenu = '';
    nb.innerHTML = `<span class="proto-trigger__promo">Text notification</span><span>${NOTE_TEXT}</span>`;
    nb.disabled = winning;
    nb.addEventListener('click', () => notify(NOTE_TEXT));
    triggerList.append(nb);
    const active = promos().filter(c => EVENTS[c.icon] && statusOf.get(c.id) === 'active');
    if (!active.length) {
      triggerList.insertAdjacentHTML('beforeend', '<p class="proto-empty">No active raffles or tournaments</p>');
      return;
    }
    active.forEach(card => {
      const ev = EVENTS[card.icon];
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'proto-toggle proto-action proto-trigger';
      b.dataset.closesMenu = '';
      b.innerHTML = `<span class="proto-trigger__promo">${card.title}</span><span>${ev.action}</span>`;   // title as on the card
      b.disabled = winning || !!ev.done?.(parseInt(cardStat(card.id, ev.stat)?.textContent, 10) || 0);
      b.addEventListener('click', () => trigger(card));
      triggerList.append(b);
    });
  }
  document.addEventListener('lp:status', ({ detail: { card, status } }) => { statusOf.set(card.id, status); renderTriggers(); });
  renderTriggers();
  if (slides.length) {
    showSlide(slides.indexOf(rotation()[0]));
    new MutationObserver(() => {
      if (screen.dataset.lpState !== 'compact') dropNote();
      if (screen.dataset.lpState === 'compact' && !winning) showSlide(slideIndex);   // reopened / other type: logo first again
      runSlides();
    }).observe(screen, { attributes: true, attributeFilter: ['data-lp-state', 'data-lp-type'] });
  }
  flToggle?.addEventListener('click', () => setState(targetState() === 'compact' ? 'hidden' : 'compact'));
  // Full on the shown summary's card (the join card: the first promo not joined)
  const openShown = () => {
    const s = slides[slideIndex] === noteSlide ? nextAfter(noteSlide) : slides[slideIndex];   // a note: the card it interrupted
    const card = s === joinSlide ? notJoined()[0]?.id : s?.dataset.card;
    if (card) document.dispatchEvent(new CustomEvent('lp:show-card', { detail: card }));
    setState('full');
  };
  flOpen?.addEventListener('click', openShown);
  // The ✕ in Full collapses to Compact (below).

  // Vertical swipe gestures (touch, pen or mouse drag): swipe down on the Dropdown Compact cards → Full (it
  // hangs from the top edge, so pulling it down opens it). Fires once the gesture passes the threshold and
  // is clearly vertical; the click that ends a swipe is swallowed so it doesn't also open Full on its card.
  function onSwipe(el, direction, action, threshold = 30) {
    if (!el) return;
    let start = null, fired = false;
    el.addEventListener('pointerdown', e => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      start = { x: e.clientX, y: e.clientY }; fired = false;
    });
    window.addEventListener('pointermove', e => {
      if (!start || fired) return;
      const dx = e.clientX - start.x, dy = e.clientY - start.y;
      const along = direction === 'down' ? dy : -dy;
      if (along > threshold && Math.abs(dy) > Math.abs(dx) * 1.2) { fired = true; action(); }
    });
    window.addEventListener('pointerup', () => { start = null; });
    window.addEventListener('pointercancel', () => { start = null; });
    el.addEventListener('click', e => { if (fired) { e.stopPropagation(); e.preventDefault(); fired = false; } }, true);
  }
  onSwipe(flOpen, 'down', () => {
    if (lpType() === 'dropdown' && screen.dataset.lpState === 'compact') openShown();   // same as a tap
  });
  document.querySelectorAll('.card-title__close').forEach(btn => btn.addEventListener('click', () => setState(HOME)));
  // Floating + Compact by default (user choice); ?type=dropdown, ?state=hidden|compact|full (both types)
  const startType = params.get('type') === 'dropdown' ? 'dropdown' : 'floating';
  const qs = params.get('state');
  const startState = qs === '3' ? 'full' : qs === 'small' ? 'compact' : qs;   // ?state=3 / small kept from the old naming
  screen.dataset.lpState = STATES.includes(startState) ? startState : HOME;
  setType(startType);

  // Enable height transitions only after first paint so ?x=off loads don't animate
  requestAnimationFrame(() => requestAnimationFrame(() => screen.classList.add('is-ready')));
})();

// Swap Tickets section: ticket offers + swap history (static mock data from Figma 5908:196028),
// plus a custom scrollbar that tracks the list's native scroll. Not interactive beyond scrolling.
(function swapTickets() {
  const lists = document.querySelectorAll('.swap__list');
  if (!lists.length) return;

  const ICONS = {
    raffles: { cls: 'ico--raffles', src: 'assets/icons/raffles.svg' },
    coins: { cls: 'ico--coins', src: 'assets/icons/coins.svg' },
    free: { cls: 'ico--free', src: 'assets/icons/free-games.svg' },
    freeAlt: { cls: 'ico--free', src: 'assets/icons/free-games-alt.svg' },   // variant used on the disabled cards
  };
  const OFFERS = [
    { tickets: 1, prize: '€1 Cash', icon: 'coins' },
    { tickets: 1, prize: '5 Free Games', icon: 'free' },
    { tickets: 2, prize: '€5 Cash', icon: 'coins', disabled: true },
    { tickets: 2, prize: '15 Free Games', icon: 'freeAlt', disabled: true },
    { tickets: 5, prize: '€15 Cash', icon: 'coins', disabled: true },
    { tickets: 5, prize: '50 Free Games', icon: 'freeAlt', disabled: true },
  ];
  const HISTORY = [
    { text: '1 ticket to 5 Free Games', icon: 'free', date: '15.02.26' },
    { text: '2 tickets to €5 Cash', icon: 'coins', date: '15.02.26' },
    { text: '1 ticket to 5 Free Games', icon: 'free', date: '15.02.26' },
    { text: '1 ticket to 5 Free Games', icon: 'free', date: '15.02.26' },
  ];
  const icon = (key, extra = '') => `<span class="ico ${ICONS[key].cls} ${extra}"><img src="${ICONS[key].src}" alt=""></span>`;

  const html = OFFERS.map(o => `
    <div class="ticket-swap${o.disabled ? ' is-disabled' : ''}">
      <div class="ticket-swap__info">
        <div class="ticket-swap__slot">
          ${icon('raffles', 'ticket-swap__icon')}
          <div class="ticket-swap__text"><strong>${o.tickets} Tickets</strong></div>
        </div>
        <img class="ticket-swap__swap" src="assets/icons/swap.svg" width="26" height="26" alt="for">
        <div class="ticket-swap__slot">
          ${icon(o.icon, 'ticket-swap__icon')}
          <div class="ticket-swap__text"><strong>${o.prize}</strong><small>0.10 Eur per spin</small></div>
        </div>
      </div>
      <span class="btn ${o.disabled ? 'btn--disabled' : 'btn--attention'}">Choose</span>
      <p class="ticket-swap__remaining">10 Prizes Remaining</p>
    </div>`).join('') + `
    <div class="swap-divider">HISTORY</div>` + HISTORY.map(h => `
    <div class="swap-history">
      <div class="swap-history__name">${icon(h.icon)}<span>${h.text}</span></div>
      <span>${h.date}</span>
    </div>`).join('');
  lists.forEach(list => { list.innerHTML = html; });
})();

// Custom scrollbars (Swap Tickets, Rules): each [data-scroll] list has a sibling .scrollbar whose
// fixed 67px handle (as in Figma) moves in proportion to the list's native scroll position.
(function customScrollbars() {
  document.querySelectorAll('[data-scroll]').forEach(list => {
    // Nearest ancestor that contains a .scrollbar (it can sit beside the list or, as in Winners,
    // beside a column that wraps the list)
    let scope = list.parentElement;
    while (scope && !scope.querySelector(':scope > .scrollbar')) scope = scope.parentElement;
    const bar = scope?.querySelector(':scope > .scrollbar');
    const handle = bar?.querySelector('.scrollbar__handle');
    if (!handle) return;
    const sync = () => {
      const max = list.scrollHeight - list.clientHeight;
      const travel = bar.clientHeight - handle.offsetHeight;
      handle.style.transform = `translateY(${max > 0 ? (list.scrollTop / max) * travel : 0}px)`;
    };
    list.addEventListener('scroll', sync, { passive: true });
    new ResizeObserver(sync).observe(list);   // section open/close and jackpot/safari toggles resize it
  });
})();

// Game tiles (Figma GameIcon). Fills every .games-grid (Raffles, Tournament, Prize Drops sections:
// 8 games repeated over 6 rows of 3). Static mock data; not interactive beyond scrolling.
(function gamesGrid() {
  const grids = document.querySelectorAll('.games-grid');

  const TILES = {
    wacky: ['wacky-panda', 'Wacky Panda'],
    thunder: ['thunderstruck', 'Thunderstruck Storm Blitz'],
    spicy: ['4-spicy-frienzy', '4 Spicy Frienzy'],
    boom: ['333-boom-banks', '333 Boom Banks King Millions'],
    headless: ['totally-headless', 'Totally Headless'],
    cash: ['cash-court', 'Cash Court'],
    queens: ['queens-of-ra', 'Queens of Ra Rising'],
    mermaids: ['mermaids-millions', 'Mermaids Millions'],
  };
  const ORDER = [
    'wacky', 'thunder', 'spicy',
    'boom', 'headless', 'cash',
    'queens', 'mermaids', 'wacky',
    'wacky', 'thunder', 'spicy',
    'boom', 'headless', 'cash',
    'queens', 'mermaids', 'wacky',
  ];


  const tile = key => {
    const [file, name] = TILES[key];
    return `
    <div class="game-tile" role="img" aria-label="${name}">
      <img class="game-tile__bg" src="assets/tiles/${file}-bg.png" alt="">
      <img class="game-tile__logo" src="assets/tiles/${file}-logo.png" alt="">
      <div class="game-tile__info">
        <div class="game-tile__bar">
          <span><img class="icon-user" src="assets/icons/user.svg" alt="Players">999</span>
          <i class="game-tile__divider"><img src="assets/tiles/info-divider.svg" width="14" height="1" alt=""></i>
          <span>94.7%</span>
        </div>
      </div>
    </div>`;
  };
  const gridHTML = ORDER.map(tile).join('');
  grids.forEach(g => { g.innerHTML = gridHTML; });
})();

// Prize Drops Winners + Tournament Leaderboard: 20 mock rows (Figma 5928:307390 / 5928:306162).
// Lists marked data-ranked get a leading rank column.
(function winnersList() {
  const PRIZES = ['99 000', '88 000', '77 000', '66 000', '55 000', '44 000', '33 000', '22 000', '11 000',
    '9 000', '8 000', '7 000', '6 000', '5 000', '4 000', '3 000', '2 000', '1 000', '500', '400'];
  document.querySelectorAll('.winners__list').forEach(list => {
    const ranked = list.hasAttribute('data-ranked');
    list.innerHTML = PRIZES.map((p, i) =>
      `<div class="winner-row">${ranked ? `<span>${i + 1}</span>` : ''}<span>Player Id #123456</span><span>${p}</span></div>`).join('');
  });
})();

// Game texture picker (right-hand prototype panel). Textures come one by one from the Figma
// "Game" node's fills; add a row here for each new one. Deep link with ?game=<id>.
(function gamePicker() {
  const GAMES = [
    { id: 'bounty-wanted', name: 'Amazing Link Bounty Wanted', src: 'assets/games/amazing-link-bounty-wanted.png' },
    { id: 'gold-blitz-express', name: 'Gold Blitz Express', src: 'assets/games/gold-blitz-express.png' },
    { id: 'blazing-bison', name: 'Blazing Bison Gold Blitz King Millions', src: 'assets/games/blazing-bison-king-millions.png' },
    { id: 'fishing-max', name: 'Fishing Max', src: 'assets/games/fishing-max.png' },
  ];
  const img = document.getElementById('game-texture');
  const group = document.getElementById('game-radios');
  if (!img || !group) return;

  const select = id => {
    const game = GAMES.find(g => g.id === id) || GAMES[0];
    img.src = game.src;
    group.querySelectorAll('input').forEach(r => { r.checked = r.value === game.id; });
  };

  GAMES.forEach(g => {
    const label = document.createElement('label');
    label.className = 'proto-radio';
    label.innerHTML = `<input type="radio" name="game" value="${g.id}"> ${g.name}`;
    label.querySelector('input').addEventListener('change', () => select(g.id));
    group.append(label);
  });

  select(new URLSearchParams(location.search).get('game'));
})();

// Promo participation (right-hand prototype panel). "Set participation" opens a table with, per promotion,
// a Status dropdown (Not Joined / Joined / Not Available) and Progress buttons (60s / 1hr left, End,
// Upcoming, Reset), plus the "Minimum Bet Size met" switch. Each change re-renders that card's status slot
// (js/cards.js promoStatus picks the Join button or a status variant); tapping Join on a card sets it to
// Joined. Also the promo clock: every card's time left ticks down here.
(function promoParticipation() {
  const api = window.promoCards;
  const rows = document.getElementById('participation-rows');
  const panel = document.getElementById('participation');
  const openBtn = document.getElementById('participation-btn');
  const minBetBtn = document.getElementById('toggle-minbet');
  if (!api || !rows) return;
  const OPTIONS = [['not-joined', 'Not Joined'], ['joined', 'Joined'], ['not-available', 'Not Available']];
  let minBetMet = true;

  const render = card => {
    const el = document.getElementById(card.id);
    if (!el) return;
    const status = api.resolveStatus(card, minBetMet);
    el.querySelector('.promo-status-row').innerHTML = api.promoStatus(card, minBetMet);
    el.dataset.status = status;   // colours the promo icon (css)
    if (card.levels) {   // MiniGames: its levels and NEXT PLAY follow the status and the spins
      el.querySelector('.progression').outerHTML = api.progression(card, status);
      const stat = el.querySelector('.stats-bar__stat'), { label, value } = api.nextPlay(card, status);
      if (stat) { stat.querySelector('span').textContent = label; stat.querySelector('strong').textContent = value; }
    }
    // Let the launchpad summaries follow (Floating Compact: LowBet card)
    document.dispatchEvent(new CustomEvent('lp:status', { detail: { card, status } }));
  };
  const set = (card, value) => {
    card.participation = value;
    rows.querySelector(`select[data-card="${card.id}"]`).value = value;
    render(card);
  };

  // Progress: each promo's time left (card.remaining, seconds) ticks down on one clock and shows on its
  // card's countdown; at 0 the promo ends (card.ended → status Ended). lp:tick tells the launchpad every
  // second and on every Progress change, with the time left before it (the summaries' timers, js above).
  // Upcoming (card.upcoming): not started yet; the clock counts card.startsIn down instead (the card's
  // countdown shows it, "Starts: <date>" under it) and at 0 the promo starts with its time left.
  const pad = n => String(n).padStart(2, '0');
  const fmtDate = t => {   // as on the cards: dd.mm.yy hh:mm
    const d = new Date(t);
    return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${pad(d.getFullYear() % 100)} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };
  api.list.forEach(c => {
    const t = c.countdown;
    c.remaining = c.ended ? 0 : +t.d * 86400 + +t.h * 3600 + +t.m * 60 + +t.s;
    c.endsLabel = t.label;
    c.upcoming = false;
    c.startsIn = 0;
  });
  const initial = new Map(api.list.map(c => [c.id, { participation: c.participation, ended: !!c.ended,
    upcoming: false, startsIn: 0, remaining: c.remaining, endsLabel: c.endsLabel }]));
  const showTime = card => {
    const el = document.getElementById(card.id)?.querySelector('.countdown');
    if (!el) return;
    const r = card.upcoming ? card.startsIn : card.remaining, unit = u => el.querySelector(`[data-unit="${u}"]`);
    unit('d').textContent = pad(Math.floor(r / 86400));
    unit('h').textContent = pad(Math.floor(r / 3600) % 24);
    unit('m').textContent = pad(Math.floor(r / 60) % 60);
    unit('s').textContent = pad(r % 60);
    el.querySelector('.countdown__ends').textContent = card.endsLabel;
  };
  const tick = (card, before) => document.dispatchEvent(new CustomEvent('lp:tick', { detail: { card, before } }));
  const update = (card, before) => { showTime(card); render(card); tick(card, before); };
  const STARTS_IN = 28 * 3600;   // Upcoming: starts in 1d 04h (the user's mock)
  const RUN_S = 5136;            // an ended promo made upcoming again runs 1:25:36 once it starts (as the running cards)
  const PROGRESS = {
    60: card => Object.assign(card, { ended: false, upcoming: false, remaining: 60, endsLabel: `Ends: ${fmtDate(Date.now() + 60e3)}` }),
    3600: card => Object.assign(card, { ended: false, upcoming: false, remaining: 3600, endsLabel: `Ends: ${fmtDate(Date.now() + 3600e3)}` }),
    end: card => Object.assign(card, { ended: true, upcoming: false, remaining: 0, endsLabel: `Ended: ${fmtDate(Date.now())}` }),
    upcoming: card => Object.assign(card, { ended: false, upcoming: true, startsIn: STARTS_IN,
      remaining: card.remaining > 0 ? card.remaining : initial.get(card.id).remaining || RUN_S,
      endsLabel: `Starts: ${fmtDate(Date.now() + STARTS_IN * 1e3)}` }),
    reset: card => {
      Object.assign(card, initial.get(card.id));
      rows.querySelector(`select[data-card="${card.id}"]`).value = card.participation;
    },
  };
  setInterval(() => api.list.forEach(c => {
    if (c.upcoming) {
      c.startsIn -= 1;
      if (c.startsIn > 0) { showTime(c); return; }
      Object.assign(c, { upcoming: false, endsLabel: `Ends: ${fmtDate(Date.now() + c.remaining * 1e3)}` });
      update(c, c.remaining);
      return;
    }
    if (c.ended || c.remaining <= 0) return;
    c.remaining -= 1;
    if (c.remaining === 0) { PROGRESS.end(c); update(c, 1); } else { showTime(c); tick(c, c.remaining + 1); }
  }), 1000);

  rows.innerHTML = api.list.map(card => `
    <tr>
      <th scope="row"><label for="part-${card.id}">${card.name}</label></th>
      <td><select class="participation__select" id="part-${card.id}" data-card="${card.id}">
        ${OPTIONS.map(([v, t]) => `<option value="${v}"${v === card.participation ? ' selected' : ''}>${t}</option>`).join('')}
      </select></td>
      <td class="participation__progress"><div role="group" aria-label="Progress: ${card.name}">
        ${[['60', '60s'], ['3600', '1hr'], ['end', 'End'], ['upcoming', 'Upcoming'], ['reset', 'Reset']].map(([v, t]) =>
          `<button class="participation__step" type="button" data-card="${card.id}" data-progress="${v}">${t}</button>`).join('')}
      </div></td>
    </tr>`).join('');
  rows.addEventListener('change', e => {
    const card = api.list.find(c => c.id === e.target.dataset.card);
    if (card) set(card, e.target.value);
  });
  // 60s: also closes the panel and shows that promo in Compact with its timer (lp:spotlight)
  rows.addEventListener('click', e => {
    const btn = e.target.closest('[data-progress]');
    const card = btn && api.list.find(c => c.id === btn.dataset.card);
    if (!card) return;
    const before = card.remaining;
    PROGRESS[btn.dataset.progress](card);
    update(card, before);
    if (btn.dataset.progress === '60') {
      panel.close();
      document.dispatchEvent(new CustomEvent('lp:spotlight', { detail: card.id }));
    }
  });

  // Modal dialog: Esc closes natively; so do ✕ and a click on the backdrop (the dialog box itself has no
  // padding, so a click that lands on the <dialog> element is outside its content)
  openBtn?.addEventListener('click', () => panel.showModal());
  panel.querySelector('.participation__close')?.addEventListener('click', () => panel.close());
  panel.addEventListener('click', e => { if (e.target === panel) panel.close(); });
  minBetBtn?.addEventListener('click', () => {
    minBetMet = !minBetMet;
    minBetBtn.setAttribute('aria-pressed', String(minBetMet));
    api.list.forEach(render);
  });

  // Join on a card → Joined (the status takes the button's place)
  document.getElementById('promo-list')?.addEventListener('click', e => {
    const btn = e.target.closest('.btn--join');
    if (!btn) return;
    const card = api.list.find(c => c.id === btn.closest('.promo-card')?.id);
    if (card) set(card, 'joined');
  });

  // For the Mini Games options (below): set participation / progress and re-render a card from elsewhere
  window.promoParticipation = {
    set, render, minBetMet: () => minBetMet,
    progress(card, key) { const before = card.remaining; PROGRESS[key](card); update(card, before); },
  };
})();

// Mini Games options (right-hand prototype panel).
//   Style: the progressing level's count as a ring ("circle", Figma 7390:2516) or a bar (7397:3282) — data-mg-style
//     on .screen, css picks (Full only: Compact is a ring in Floating, a bar in Dropdown). Deep link ?mgstyle=bar.
//   State (presets from the user's planning mock): Upcoming (not started, starts in 1d 04h, not joined), Opt in
//     (live, not joined), Joined (Base played, Boosted ready, 72/200 to Premium), Ended (Base + Boosted played,
//     120/200: Premium not reached).
//   Spins (0–200, cumulative) and Played per level, to put it in any other state. Spins only count once joined:
//     both are off while it's not joined or upcoming; a level can be played once its spins are reached, and
//     taking spins below a played level's mark un-plays it.
(function miniGamesOptions() {
  const screen = document.querySelector('.screen');
  const radios = [...document.querySelectorAll('input[name="mg-style"]')];
  if (!screen) return;
  const setStyle = style => {
    screen.dataset.mgStyle = style;
    radios.forEach(r => { r.checked = r.value === style; });
  };
  radios.forEach(r => r.addEventListener('change', () => setStyle(r.value)));
  setStyle(new URLSearchParams(location.search).get('mgstyle') === 'bar' ? 'bar' : 'circle');

  const api = window.promoCards, pp = window.promoParticipation;
  const card = api?.list.find(c => c.levels);
  const range = document.getElementById('mg-spins'), out = document.getElementById('mg-spins-out');
  const playedBox = document.getElementById('mg-played'), presets = document.getElementById('mg-presets');
  if (!card || !pp || !range) return;
  range.max = card.levels[card.levels.length - 1].at;
  playedBox.innerHTML = card.levels.map((l, k) => `
    <button class="proto-toggle" type="button" data-level="${k}" aria-pressed="false">
      <span class="proto-toggle__text">${l.name} played<small>at ${l.at} spins</small></span><span class="proto-toggle__switch" aria-hidden="true"></span>
    </button>`).join('');
  const toggles = [...playedBox.querySelectorAll('[data-level]')];
  const sync = () => {
    const status = api.resolveStatus(card, pp.minBetMet());
    const off = status === 'join' || status === 'upcoming';
    range.value = card.spins;
    out.value = card.spins;
    range.disabled = off;
    toggles.forEach((t, k) => {
      t.setAttribute('aria-pressed', String(!!card.levels[k].played));
      t.disabled = off || card.spins < card.levels[k].at;
    });
  };
  const setSpins = v => {
    card.spins = v;
    card.levels.forEach(l => { if (l.at > v) l.played = false; });
  };
  range.addEventListener('input', () => { setSpins(+range.value); pp.render(card); });
  playedBox.addEventListener('click', e => {
    const t = e.target.closest('[data-level]');
    if (!t || t.disabled) return;
    const l = card.levels[+t.dataset.level];
    l.played = !l.played;
    pp.render(card);
  });
  // Presets: progress back to live first where needed (Reset = as at load: running, joined), then the rest
  const live = () => { if (card.ended || card.upcoming) pp.progress(card, 'reset'); };
  const plays = p => card.levels.forEach((l, k) => { l.played = !!p[k]; });
  const PRESETS = {
    upcoming: () => { setSpins(0); plays([]); pp.set(card, 'not-joined'); pp.progress(card, 'upcoming'); },
    optin: () => { live(); setSpins(0); plays([]); pp.set(card, 'not-joined'); },
    joined: () => { live(); setSpins(72); plays([true]); pp.set(card, 'joined'); },
    ended: () => { setSpins(120); plays([true, true]); pp.set(card, 'joined'); pp.progress(card, 'end'); },
  };
  presets.addEventListener('click', e => {
    const b = e.target.closest('[data-preset]');
    if (b) PRESETS[b.dataset.preset]();
  });
  document.addEventListener('lp:status', ({ detail }) => { if (detail.card === card) sync(); });
  sync();
})();

// Full view: the promo cards form an endless deck (Figma "LaunchpadCards_FullSize" 7247:81470).
// data-stack 0 = top card, 1–2 peek out below it, the rest wait hidden at the back. Swipe left to
// advance (the top card flies out and goes to the back), swipe right for the exact reverse. The dots
// show the top card. select(i) puts card i on top; lp:show-card does the same from the other states.
(function cardDeck() {
  const list = document.getElementById('promo-list');
  if (!list) return;
  const cards = [...list.children];
  const dots = document.querySelector('.deck-dots');
  cards.forEach(() => dots?.append(document.createElement('i')));
  // A card's dot shows its promo's status (participation panel / Join button / min bet switch → lp:status):
  // white = not joined, green = joined and active, grey = ended, red = not active (not on this game, min bet not met)
  const minBetMet = () => document.getElementById('toggle-minbet')?.getAttribute('aria-pressed') !== 'false';
  const statusOf = new Map();
  const markDots = () => dots?.querySelectorAll('i').forEach((d, k) => {
    const api = window.promoCards, c = api?.list.find(x => x.id === cards[k].id);
    const st = statusOf.get(cards[k].id) || (c && api.resolveStatus(c, minBetMet()));
    d.classList.toggle('is-active-promo', st === 'active');
    d.classList.toggle('is-ended', st === 'ended');
    d.classList.toggle('is-blocked', st === 'unsupported' || st === 'lowbet');
  });
  markDots();
  document.addEventListener('lp:status', ({ detail: { card, status } }) => { statusOf.set(card.id, status); markDots(); });
  // Deck position of each card relative to the top one: 0 = top, 1–2 peek out behind it, the rest wait
  // hidden at the back. Swiping always advances, so the old top card becomes the last one.
  const layoutDeck = () => {
    cards.forEach((c, k) => {
      const pos = (k - current + cards.length) % cards.length;
      c.dataset.stack = pos < 3 ? pos : 'hidden';
    });
    dots?.querySelectorAll('i').forEach((d, k) => d.classList.toggle('is-active', k === current));
  };

  let current = -1;
  function select(i) {
    current = i;
    cards.forEach((c, k) => { c.inert = k !== i; });
    layoutDeck();
  }
  select(Math.max(0, cards.findIndex(c => c.id === 'promo-raffles')));
  // Summary tapped in another state: that card goes on top before Full opens
  document.addEventListener('lp:show-card', e => {
    const i = cards.findIndex(c => c.id === e.detail);
    if (i >= 0) select(i);
  });

  // Cards return to their default state (Main open, every list scrolled back to the start) once out
  // of view: the old top card after each swipe, and all cards a moment after the launchpad leaves
  // Full (once the collapse has hidden them).
  function resetCard(c) {
    c.dispatchEvent(new Event('promo:reset'));   // accordion → Main (promoAccordion)
    c.querySelectorAll('*').forEach(el => {
      if (el.scrollTop || el.scrollLeft) el.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    });
  }
  const screen = document.querySelector('.screen');
  let leaveTimer, lastState = screen?.dataset.lpState;
  // Opening Full: the deck falls in from the top, carrying on the launchpad's top-to-bottom opening. The
  // three cards in view start together above the launchpad, already stacked but a little further apart
  // than in the deck (DROP_SPREAD more per place), and the lower ones fall a bit faster, so they land in
  // rapid succession — bottom card first, the top card last — each hitting its place and bouncing softly:
  // it squishes as it lands (from its bottom edge: shorter, a touch wider), springs back up DROP_BOUNCE once
  // and settles, each turn easing in and out.
  // The deck first jumps to its new layout without transitions (opening on another card would otherwise
  // still be moving it up under the drop).
  const DROP_MS = 340, DROP_STEP = 28, DROP_SPREAD = 14, DROP_BOUNCE = 5;   // top card's fall; each place lower lands DROP_STEP sooner
  const DROP_SQUISH = 0.002;   // how much shorter at the landing; half that wider
  // the bounce after it lands, turn by turn: ms to get there, offset up (px), squish (share of DROP_SQUISH)
  const BOUNCE = [[40, 0, 1], [75, -DROP_BOUNCE, -0.3], [90, 0, 0]];
  let landing = [];
  const dropIn = () => {
    if (!screen.classList.contains('is-ready') || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    landing.forEach(a => a.cancel());
    cards.forEach(c => c.classList.add('no-anim'));
    void list.offsetWidth;
    cards.forEach(c => c.classList.remove('no-anim'));
    const overlay = list.closest('.overlay');
    const top = cards[current];
    const scale = top.getBoundingClientRect().height / top.offsetHeight || 1;   // the screen is scaled to fit
    // far enough up that the top card starts fully above the launchpad
    const fall = (top.getBoundingClientRect().top - overlay.getBoundingClientRect().top) / scale + top.offsetHeight + 32   // + the content's own 24px drop-in
      + 2 * (TY[1] + DROP_SPREAD);   // the bottom card too
    landing = [0, 1, 2].map(k => {
      const card = cards[(current + k) % cards.length];
      if (k > 0 && card === top) return null;   // fewer than three cards
      // squish q: shorter by q × DROP_SQUISH from the bottom edge, wider by half that (negative: stretched)
      const at = (y, q = 0) => ({ transformOrigin: 'center bottom',
        transform: `translateY(${TY[k] + y}px) scaleX(${SX[k] * (1 + q * DROP_SQUISH / 2)}) scaleY(${1 - q * DROP_SQUISH})` });
      const ease = 'cubic-bezier(0.45, 0, 0.55, 1)';   // soft: every turn eases in and out
      const land = DROP_MS - k * DROP_STEP;
      const duration = land + BOUNCE.reduce((a, [ms]) => a + ms, 0);
      let t = land;
      return card.animate([
        { ...at(-(fall - k * DROP_SPREAD), -0.5), easing: 'cubic-bezier(0.3, 0.3, 0.8, 0.8)' },   // still falling as it lands
        { ...at(0), offset: land / duration, easing: 'cubic-bezier(0.2, 0.6, 0.4, 1)' },
        ...BOUNCE.map(([ms, y, q]) => ({ ...at(y, q), offset: (t += ms) / duration, easing: ease })),
      ], { duration });
    }).filter(Boolean);
  };
  if (screen) new MutationObserver(() => {
    const st = screen.dataset.lpState;
    clearTimeout(leaveTimer);
    if (st !== 'full') leaveTimer = setTimeout(() => cards.forEach(resetCard), 400);
    else if (lastState !== 'full') dropIn();
    if (st === 'full' && lastState !== 'full') { hintDone = false; waitHint(); }
    else if (st !== 'full') { clearTimeout(hintTimer); stopHint(); }
    lastState = st;
  }).observe(screen, { attributes: true, attributeFilter: ['data-lp-state'] });

  // Card stack swipe (touch, pen or mouse); vertical drags are left alone so the card's own lists still
  // scroll. Everything is tied to the drag distance: p = 0 → 1 over half the card width, by transform
  // only (no relayout while dragging). Past the threshold the move completes; shorter drags spring back.
  //   Left:  the top card follows the finger out to the left; the cards underneath move up one place
  //          and the next card's content fades in. The old top card goes to the back of the deck.
  //   Right: the exact reverse. The previous top card (at the back) comes back in from the left;
  //          the top card and the one behind it move down one place, the top card's content is covered
  //          again, and the third card fades out to the back.
  const FLY_MS = 250, THRESHOLD = 80, OFF = 460;   // keep FLY_MS in sync with .is-flying (css)
  let deckDrag = null, flying = false, swallow = false;
  const lerp = (a, b, p) => a + (b - a) * p;
  // Deck positions 0–2 as transforms: the cards behind sit lower and narrower. Match the css.
  const TY = [0, 8, 16], SX = [1, 362 / 386, 314 / 386];
  const between = (from, to, p) => `translateY(${lerp(TY[from], TY[to], p)}px) scaleX(${lerp(SX[from], SX[to], p)})`;
  // The swiped-away card, left of the deck: moved straight across, level with the deck (no tilt)
  const offLeft = x => `translateX(${x}px)`;
  const follow = (d, p) => {
    if (d.mode === 'next') {
      if (d.next) { d.next.style.transform = between(1, 0, p); d.next.style.setProperty('--cover', String(1 - p)); }
      if (d.third) d.third.style.transform = between(2, 1, p);
    } else {
      d.prev.style.transform = offLeft(lerp(-OFF, 0, p));
      d.top.style.transform = between(0, 1, p);
      d.top.style.setProperty('--cover', String(p));
      if (d.next) d.next.style.transform = between(1, 2, p);
      if (d.third) d.third.style.opacity = String(1 - p);
    }
  };
  const involved = d => [d.top, d.prev, d.next, d.third].filter(Boolean);
  list.addEventListener('pointerdown', e => {
    if (flying || (e.pointerType === 'mouse' && e.button !== 0)) return;
    const top = cards[current];
    if (!top.contains(e.target)) return;
    deckDrag = { top, x: e.clientX, y: e.clientY, dx: 0, active: false };
  });
  window.addEventListener('pointermove', e => {
    if (!deckDrag) return;
    const d = deckDrag, dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (!d.active) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      if (Math.abs(dy) > Math.abs(dx) || cards.length < 2) { deckDrag = null; return; }   // vertical: not a swipe
      d.active = true;
      hintDone = true;   // they've found the swipe: no hint this visit
      d.mode = dx < 0 ? 'next' : 'prev';   // direction is fixed for the rest of the drag
      const at = k => cards[(current + k + cards.length) % cards.length];
      // With fewer than four cards the places overlap (3: the card at the back is also the previous one;
      // 2: the next is also the previous one): each card plays one part only
      d.next = at(1); d.third = at(2);
      if (d.third === d.top) d.third = null;
      if (d.mode === 'next') {
        d.top.classList.add('is-swiping');
        d.next.classList.add('is-revealing');
      } else {
        d.prev = at(-1);
        if (d.third === d.prev) d.third = null;
        if (d.next === d.prev) d.next = null;
        d.prev.classList.add('is-incoming');
        d.top.classList.add('is-revealing');
      }
      involved(d).forEach(c => c.classList.add('is-following'));
    }
    d.dx = d.mode === 'next' ? Math.min(0, dx) : Math.max(0, dx);
    if (d.mode === 'next') {
      d.top.style.transform = offLeft(d.dx);
    }
    follow(d, Math.min(1, Math.abs(d.dx) / (d.top.offsetWidth / 2)));
  });
  const deckRelease = () => {
    if (!deckDrag) return;
    const d = deckDrag;
    deckDrag = null;
    if (!d.active) return;
    swallow = true;
    const cs = involved(d);
    cs.forEach(c => c.classList.remove('is-following', 'is-swiping'));   // transitions back on for the rest
    const clear = c => { c.style.transform = ''; c.style.opacity = ''; c.style.removeProperty('--cover'); };
    const finish = (after) => setTimeout(() => {
      // Swap the transforms for the real deck positions in one frame (same geometry, no jump)
      cs.forEach(c => { c.classList.add('no-anim'); clear(c); c.classList.remove('is-flying', 'is-revealing', 'is-incoming'); });
      after();
      void d.top.offsetWidth;
      cs.forEach(c => c.classList.remove('no-anim'));
      flying = false;
    }, FLY_MS);
    flying = true;
    if (Math.abs(d.dx) < THRESHOLD) {   // spring back: everything returns to its place
      if (d.mode === 'prev') {   // the incoming card slides back out to the left, then hides again
        d.prev.classList.add('is-flying');
        d.prev.style.transform = offLeft(-OFF);
        [d.top, d.next, d.third].forEach(c => c && clear(c));
        finish(() => {});
      } else {
        cs.forEach(clear);
        d.next.classList.remove('is-revealing');
        flying = false;
      }
      return;
    }
    if (d.mode === 'next') {   // top card flies off left; the old top card goes to the back, hidden
      d.top.classList.add('is-flying');
      d.top.style.transform = offLeft(-OFF);
      follow(d, 1);
      finish(() => {
        select((current + 1) % cards.length); resetCard(d.top);
        // fewer than four cards: the old top card goes straight to a place in view at the back — fade it in there
        if (d.top.dataset.stack !== 'hidden') d.top.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, easing: 'ease-out' });
      });
    } else {                   // previous card lands on top; the others settle one place down
      d.prev.classList.add('is-flying');
      follow(d, 1);
      d.prev.style.transform = offLeft(0);
      finish(() => { select((current - 1 + cards.length) % cards.length); resetCard(d.top); });
    }
  };
  window.addEventListener('pointerup', deckRelease);
  window.addEventListener('pointercancel', deckRelease);
  list.addEventListener('click', e => { if (swallow) { e.stopPropagation(); e.preventDefault(); swallow = false; } }, true);
  list.addEventListener('pointerdown', () => { swallow = false; }, true);

  // Swipe hint (prototype switch "Swipe hint", on by default, ?swipehint=off): Full opened and left alone for
  // HINT_IDLE → the top card swipes left on its own, HINT_SHARE of the way out, and straight back: one smooth
  // sine-eased move each way, easing into the turn and out of it (no hold). Any touch, scroll, wheel or key in Full starts the wait again (and stops a hint in progress). It plays
  // once per visit to Full, and not at all once the player has swiped.
  const HINT_IDLE = 4000, HINT_SHARE = 0.05, HINT_MS = 600;   // HINT_MS each way
  const hintBtn = document.getElementById('toggle-swipe-hint');
  const hintOn = () => hintBtn?.getAttribute('aria-pressed') === 'true';
  let hintTimer, hinting = null, hintDone = false;
  function stopHint() { hinting?.cancel(); hinting = null; }
  function waitHint() {
    clearTimeout(hintTimer);
    if (hintDone || !hintOn() || screen?.dataset.lpState !== 'full' || cards.length < 2) return;
    hintTimer = setTimeout(playHint, HINT_IDLE);
  }
  function playHint() {
    if (flying || deckDrag || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    hintDone = true;
    const sine = 'cubic-bezier(0.37, 0, 0.63, 1)';   // ease-in-out sine
    hinting = cards[current].animate([
      { transform: offLeft(0), easing: sine },
      { transform: offLeft(-OFF * HINT_SHARE), easing: sine },
      { transform: offLeft(0) },
    ], { duration: HINT_MS * 2 });
    hinting.onfinish = () => { hinting = null; };
  }
  const fullLayer = list.closest('.overlay__s3') || list;
  ['pointerdown', 'wheel', 'keydown', 'scroll'].forEach(t => fullLayer.addEventListener(t, () => { stopHint(); waitHint(); },
    { capture: true, passive: true }));
  if (hintBtn) {
    const set = on => {
      hintBtn.setAttribute('aria-pressed', String(on));
      if (on) waitHint(); else { clearTimeout(hintTimer); stopHint(); }
    };
    hintBtn.addEventListener('click', () => set(!hintOn()));
    set(new URLSearchParams(location.search).get('swipehint') !== 'off');
  }
})();

// MiniGames: a level just reached morphs into its button (my design). Every level remembers whether the player
// has seen it ready (level.revealed; the ones ready at load count as seen). A level that becomes ready while
// its card isn't in view — Full closed, or another card on top — keeps its old look (primed: .is-pending, css)
// and the morph plays the next time its card is on top in Full; in view, it plays at once. A level that drops
// back (fewer spins, not joined, upcoming) is forgotten, so reaching it again plays it again.
// The morph, ~1.7s: the old card charges (gold glow, ring pulses, a slight squeeze), then bursts — gold confetti,
// a ring out of the stop as its lock pops off for the unlocked one — and grows into the gold button with a
// springy overshoot, the old card fading out as the gold comes in; the call to action pops in, a light sweeps
// across, and the next level (now the one to reach) fades up. Transform / opacity, plus the card's own height,
// corners and glow. Reduced motion: no morph, the button just shows.
(function levelReveal() {
  const api = window.promoCards, screen = document.querySelector('.screen');
  const mgCards = api?.list.filter(c => c.levels) || [];
  if (!mgCards.length || !screen) return;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  const statusOf = c => api.resolveStatus(c, window.promoParticipation?.minBetMet() ?? true);
  mgCards.forEach(c => api.mgState(c, statusOf(c)).levels.forEach((l, k) => { c.levels[k].revealed = l.state === 'ready'; }));
  const levelEls = c => [...document.querySelectorAll(`#${c.id} .progression .level`)];
  // Ready levels the player hasn't seen yet (and forget the ones that dropped back below ready)
  const unseen = c => {
    const out = [];
    api.mgState(c, statusOf(c)).levels.forEach((l, k) => {
      if (l.state === 'ready') { if (!c.levels[k].revealed) out.push(k); }
      else if (l.state !== 'played') c.levels[k].revealed = false;
    });
    return out;
  };
  // The old look over the new button: a copy of the level as it was (its count full), the gold layer, the old lock
  function prime(el, c, k) {
    if (!el || el.classList.contains('is-pending')) return;
    const l = c.levels[k], tpl = document.createElement('template');
    tpl.innerHTML = api.levelHtml({ ...l, state: 'progressing', count: l.at, total: l.at });
    const card = el.querySelector(':scope > .level__card');
    const ghost = document.createElement('span');
    ghost.className = 'level--progressing level__ghost';
    ghost.setAttribute('aria-hidden', 'true');
    ghost.style.setProperty('--p', '1');
    ghost.append(tpl.content.querySelector('.level__card'));
    const gold = document.createElement('span');
    gold.className = 'level__gold';
    gold.innerHTML = '<i class="level__sheen"></i>';
    card.prepend(gold);
    card.append(ghost);
    const lock = tpl.content.querySelector('.level__stop img');
    lock.className = 'level__stop-ghost';
    el.querySelector('.level__stop').append(lock);
    el.classList.add('is-pending');
  }
  const unprime = el => {
    el.querySelectorAll('.level__ghost, .level__gold, .level__stop-ghost, .level__pulse').forEach(n => n.remove());
    el.classList.remove('is-pending');
  };

  const T = 1700, SPRING = 'cubic-bezier(0.34, 1.56, 0.64, 1)';
  const at = (opts = {}) => ({ duration: T, fill: 'both', ...opts });   // whole-morph timeline, offsets 0–1
  function burst(el, card) {   // gold confetti out of the card, in all directions
    const lr = el.getBoundingClientRect(), cr = card.getBoundingClientRect();
    const scale = lr.width / el.offsetWidth || 1;
    const cx = (cr.left - lr.left + cr.width / 2) / scale, cy = (cr.top - lr.top + cr.height / 2) / scale;
    const shades = ['var(--accent-1-mid)', 'var(--accent-1-dark)', '#ffd54a', '#fff1b8'], r = Math.random;
    for (let k = 0; k < 28; k++) {
      const p = document.createElement('i');
      p.className = 'fl-particle';
      const w = 3 + r() * 3, h = w * (1.6 + r() * 0.8);
      const x0 = cx + (r() - 0.5) * cr.width / scale * 0.7, y0 = cy + (r() - 0.5) * 30;
      p.style.cssText = `width:${w}px;height:${h}px;left:${x0}px;top:${y0}px;--c:${shades[k % shades.length]}`;
      el.append(p);
      const a = r() * Math.PI * 2, d = 50 + r() * 90;
      const dx = Math.cos(a) * d + (x0 - cx) * 0.4, dy = Math.sin(a) * d * 0.7 - 20;
      const a0 = r() * 360, spin = (r() < 0.5 ? -1 : 1) * (300 + r() * 400), flip = (r() < 0.5 ? -1 : 1) * (360 + r() * 360);
      const tf = (t, x, y, s) => `translate(${x}px, ${y}px) rotate(${a0 + spin * t}deg) rotateX(${flip * t}deg) scale(${s})`;
      const anim = p.animate([
        { transform: tf(0, 0, 0, 0.4), opacity: 0 },
        { transform: tf(0.2, dx * 0.5, dy * 0.5, 1.1), opacity: 1, offset: 0.15 },
        { transform: tf(0.8, dx, dy + 25, 0.9), opacity: 0.9, offset: 0.75 },   // falls a little at the end
        { transform: tf(1, dx * 1.05, dy + 45, 0.5), opacity: 0 },
      ], { duration: 900 + r() * 500, easing: 'cubic-bezier(0.15, 0.7, 0.3, 1)' });
      anim.onfinish = anim.oncancel = () => p.remove();
    }
  }
  function morph(el) {
    if (!el?.classList.contains('is-pending')) return;
    if (reduce.matches) { unprime(el); return; }
    const card = el.querySelector(':scope > .level__card');
    const q = sel => card.querySelector(sel);
    const stop = el.querySelector('.level__stop');
    const pulse = document.createElement('span');
    pulse.className = 'level__pulse';
    stop.append(pulse);
    const meter = q('.level__ghost .level__meter') || q('.level__ghost .level__bar');
    const next = el.nextElementSibling?.querySelector('.level__card');
    const anims = [
      // shape: squeeze while charging, then spring up into the button
      card.animate([
        { height: '64px', borderRadius: '100px', transform: 'scale(1)' },
        { height: '64px', borderRadius: '100px', transform: 'scale(0.97)', offset: 0.22, easing: SPRING },
        { height: '100px', borderRadius: '16px', transform: 'scale(1.04)', offset: 0.5, easing: 'ease-in-out' },
        { height: '100px', borderRadius: '16px', transform: 'scale(1)', offset: 0.64 },
        { height: '100px', borderRadius: '16px', transform: 'scale(1)' },
      ], at()),
      card.animate([   // gold glow building up, flaring at the burst, settling to the button's shadow
        { boxShadow: '0 0 24px 0 rgba(168, 131, 52, 1)' },
        { boxShadow: '0 0 26px 4px rgba(255, 213, 74, 0.9)', offset: 0.22 },
        { boxShadow: '0 0 44px 10px rgba(255, 220, 120, 0.85)', offset: 0.34 },
        { boxShadow: '0 0 24px 0 rgba(0, 0, 0, 0.5)' },
      ], at({ easing: 'ease-out' })),
      q('.level__ghost').animate([{ opacity: 1 }, { opacity: 1, offset: 0.26 }, { opacity: 0, offset: 0.42 }, { opacity: 0 }], at()),
      q('.level__gold').animate([{ opacity: 0 }, { opacity: 0, offset: 0.24 }, { opacity: 1, offset: 0.36 }, { opacity: 1 }], at()),
      q('.level__sheen').animate([
        { transform: 'translateX(-150%) skewX(-20deg)' }, { transform: 'translateX(-150%) skewX(-20deg)', offset: 0.58, easing: 'ease-in-out' },
        { transform: 'translateX(350%) skewX(-20deg)', offset: 0.86 }, { transform: 'translateX(350%) skewX(-20deg)' },
      ], at()),
      q(':scope > .level__text').animate([{ opacity: 0 }, { opacity: 0, offset: 0.36 }, { opacity: 1, offset: 0.5 }, { opacity: 1 }], at()),
      q(':scope > .level__cta').animate([
        { opacity: 0, transform: 'scale(0.4)' }, { opacity: 0, transform: 'scale(0.4)', offset: 0.42, easing: SPRING },
        { opacity: 1, transform: 'scale(1)', offset: 0.66 }, { opacity: 1, transform: 'scale(1)' },
      ], at()),
      // stop: the lock swells and pops off, a ring bursts out, the unlocked stop springs in
      el.querySelector('.level__stop-ghost').animate([
        { opacity: 1, transform: 'scale(1)' }, { opacity: 1, transform: 'scale(1.2)', offset: 0.22 },
        { opacity: 0, transform: 'scale(0.5) rotate(-25deg)', offset: 0.32 }, { opacity: 0, transform: 'scale(0.5)' },
      ], at()),
      stop.querySelector('img:not(.level__stop-ghost)').animate([
        { opacity: 0, transform: 'scale(0.3)' }, { opacity: 0, transform: 'scale(0.3)', offset: 0.26, easing: SPRING },
        { opacity: 1, transform: 'scale(1)', offset: 0.46 }, { opacity: 1, transform: 'scale(1)' },
      ], at()),
      pulse.animate([
        { opacity: 0, transform: 'scale(1)' }, { opacity: 0.9, transform: 'scale(1)', offset: 0.24 },
        { opacity: 0, transform: 'scale(3.2)', offset: 0.52 }, { opacity: 0, transform: 'scale(3.2)' },
      ], at({ easing: 'ease-out' })),
    ];
    if (meter) anims.push(meter.animate([
      { transform: 'scale(1)', filter: 'none' }, { transform: 'scale(1.18)', filter: 'drop-shadow(0 0 6px #ffd54a)', offset: 0.2 },
      { transform: 'scale(1)', filter: 'none', offset: 0.3 }, { transform: 'scale(1)', filter: 'none' },
    ], at()));
    if (next) anims.push(next.animate([{ opacity: 0.35 }, { opacity: 0.35, offset: 0.55 }, { opacity: 1, offset: 0.8 }, { opacity: 1 }], at()));
    setTimeout(() => { if (el.isConnected) burst(el, card); }, T * 0.24);
    anims[0].finished.then(() => { unprime(el); anims.forEach(a => a.cancel()); }, () => {});
  }

  // In view = Full open with this card on top. Opening Full waits for the deck to drop in; a swipe, for the card to land.
  const inView = c => screen.dataset.lpState === 'full' && document.getElementById(c.id)?.dataset.stack === '0';
  const timers = new Map();
  let openedAt = 0;
  const OPEN_MS = 750, SWIPE_MS = 450;
  const play = c => {
    if (!inView(c)) return;
    const els = levelEls(c);
    unseen(c).forEach((k, n) => {
      c.levels[k].revealed = true;
      prime(els[k], c, k);
      setTimeout(() => morph(els[k]), n * 350);
    });
  };
  const schedule = (c, ms) => {
    clearTimeout(timers.get(c));
    timers.set(c, setTimeout(() => play(c), Math.max(ms, openedAt + OPEN_MS - performance.now())));
  };
  // A change (lp:status: participation, progress, spins, plays) re-renders the levels: prime the unseen ones again
  document.addEventListener('lp:status', ({ detail: { card } }) => {
    if (!card.levels) return;
    const els = levelEls(card), todo = unseen(card);
    todo.forEach(k => prime(els[k], card, k));
    if (todo.length && inView(card)) schedule(card, 150);
  });
  new MutationObserver(() => {
    if (screen.dataset.lpState !== 'full') return;
    openedAt = performance.now();
    mgCards.forEach(c => schedule(c, OPEN_MS));
  }).observe(screen, { attributes: true, attributeFilter: ['data-lp-state'] });
  const list = document.getElementById('promo-list');
  if (list) new MutationObserver(recs => recs.forEach(r => {
    const c = mgCards.find(x => x.id === r.target.id);
    if (c && r.target.dataset.stack === '0' && r.oldValue !== '0') schedule(c, SWIPE_MS);
  })).observe(list, { attributes: true, subtree: true, attributeFilter: ['data-stack'], attributeOldValue: true });
})();

// Mobile (≤ 700px): scale the 402px-wide screen to the viewport width and give it an unscaled
// height that fills the viewport once scaled. Prototype controls live in a drawer behind the
// floating ☰ button (closes on outside tap / Escape).
(function mobileLayout() {
  const screen = document.querySelector('.screen');
  const btn = document.getElementById('proto-menu-btn');
  const menu = document.getElementById('proto-menu');
  if (!screen) return;
  const mq = matchMedia('(max-width: 700px)');
  const DESIGN_W = 402;

  function fit() {
    if (mq.matches) {
      const vw = window.innerWidth, vh = window.visualViewport?.height || window.innerHeight;
      const s = vw / DESIGN_W;
      screen.style.setProperty('--fit', s);
      screen.style.height = `${vh / s}px`;
    } else {
      screen.style.removeProperty('--fit');
      screen.style.removeProperty('height');
      setMenu(false);
    }
  }
  window.addEventListener('resize', fit);
  window.visualViewport?.addEventListener('resize', fit);
  mq.addEventListener('change', fit);

  function setMenu(open, instant = false) {
    if (!btn || !menu) return;
    if (instant) {   // skip the slide-out (css .proto-menu.is-instant)
      menu.classList.add('is-instant');
      requestAnimationFrame(() => requestAnimationFrame(() => menu.classList.remove('is-instant')));
    }
    menu.classList.toggle('is-open', open);
    btn.setAttribute('aria-expanded', String(open));
  }
  // Triggers close the drawer at once so their animation on the phone screen can be watched
  menu?.addEventListener('click', e => {   // delegated: the trigger buttons are rebuilt
    if (e.target.closest('[data-closes-menu]') && menu.classList.contains('is-open')) setMenu(false, true);
  });
  btn?.addEventListener('click', e => { e.stopPropagation(); setMenu(!menu.classList.contains('is-open')); });
  document.addEventListener('click', e => {
    if (menu?.classList.contains('is-open') && !menu.contains(e.target)) setMenu(false);
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') setMenu(false); });

  fit();
})();

// Mobile fullscreen: browsers only grant it from a user gesture, so a "tap to go fullscreen"
// overlay covers the page on touch devices in mobile view, and comes back if fullscreen is exited
// (back gesture etc.). Skipped where the API is missing (iPhone Safari) or when already launched
// from the Home Screen without browser bars.
(function mobileFullscreen() {
  const prompt = document.getElementById('fs-prompt');
  const root = document.documentElement;
  const request = root.requestFullscreen || root.webkitRequestFullscreen;
  if (!prompt || !request) return;
  const mq = matchMedia('(max-width: 700px) and (pointer: coarse)');
  const standalone = matchMedia('(display-mode: fullscreen), (display-mode: standalone)');
  const isFull = () => !!(document.fullscreenElement || document.webkitFullscreenElement);

  function sync() { prompt.hidden = !mq.matches || standalone.matches || isFull(); }

  prompt.addEventListener('click', () => {
    prompt.hidden = true;
    try {
      const p = request.call(root, { navigationUI: 'hide' });
      p?.catch?.(sync);
    } catch { sync(); }
  });
  document.addEventListener('fullscreenchange', sync);
  document.addEventListener('webkitfullscreenchange', sync);
  mq.addEventListener('change', sync);
  sync();
})();
