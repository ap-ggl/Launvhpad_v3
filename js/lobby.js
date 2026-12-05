// Countdowns: each ticks down from the value shown in the Figma frame (00:01:25:36 = d:h:m:s)
document.querySelectorAll('.countdown').forEach(function countdown(root) {
  const el = unit => root.querySelector(`[data-unit="${unit}"]`);
  const parts = { d: el('d'), h: el('h'), m: el('m'), s: el('s') };
  let remaining =
    +parts.d.textContent * 86400 + +parts.h.textContent * 3600 +
    +parts.m.textContent * 60 + +parts.s.textContent;
  const pad = n => String(n).padStart(2, '0');

  setInterval(() => {
    if (remaining <= 0) return;
    remaining -= 1;
    parts.d.textContent = pad(Math.floor(remaining / 86400));
    parts.h.textContent = pad(Math.floor(remaining / 3600) % 24);
    parts.m.textContent = pad(Math.floor(remaining / 60) % 60);
    parts.s.textContent = pad(remaining % 60);
  }, 1000);
});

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

  // "Swap Tickets for Prizes" button on Main opens the Swap Tickets section
  card.querySelector('.promo-main .btn--attention')?.addEventListener('click', () => open(1));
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
  //   Dropdown: State 1 | 2 | 3.   Floating: hidden | small | 3 (Full = State 3).
  // CSS animates the overlay between states; content of inactive states is made inert.
  const radios = [...document.querySelectorAll('input[name="lp-state"]')];
  const typeRadios = [...document.querySelectorAll('input[name="lp-type"]')];
  const stateLayers = {
    0: document.querySelector('.overlay__s0'),
    1: document.querySelector('.overlay__s1'),
    2: document.querySelector('.overlay__s2'),
    3: document.querySelector('.overlay__s3'),
  };
  const floatLayer = document.querySelector('.overlay__fl');
  const flToggle = document.querySelector('.fl-toggle');
  const flOpen = document.querySelector('.fl-open');
  const STATES = { dropdown: ['0', '1', '2', '3'], floating: ['hidden', 'small', '3'] };   // Dropdown 0 = Hidden
  const s1Hide = document.querySelector('.overlay__s1-hide');
  const HOME = { dropdown: '1', floating: 'small' };   // where ✕ from State 3 lands
  const lpType = () => screen.dataset.lpType || 'dropdown';
  const overlay = document.querySelector('.overlay');
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let bounce = null;

  // Launchpad size/shape bounce. Reads the current geometry, switches state, reads the target
  // geometry from CSS, then animates old → slightly past target → back. Overshoot is capped in px
  // (not proportional) so a big State 3 → 1 collapse doesn't dip below the strip's height.
  const GEOMETRY = ['top', 'height', 'left', 'right',
    'borderTopLeftRadius', 'borderTopRightRadius', 'borderBottomLeftRadius', 'borderBottomRightRadius'];
  const readGeometry = () => {
    const cs = getComputedStyle(overlay);
    return Object.fromEntries(GEOMETRY.map(p => [p, parseFloat(cs[p])]));
  };
  const overshoot = d => (d === 0 ? 0 : Math.sign(d) * Math.min(Math.abs(d) * 0.03 + 0.75, 6));
  const BOUNCE_MS = 200;   // keep in sync with --lp-dur in css/lobby.css

  const frame = f => Object.fromEntries(GEOMETRY.map(p => [p, `${f(p)}px`]));
  // bounciness scales the overshoot (1 = default); single = one overshoot then settle, without the dip back
  function animateGeometry(from, to, bounciness = 1, single = false) {
    const over = p => overshoot(to[p] - from[p]) * bounciness;
    bounce = overlay.animate([
      { ...frame(p => from[p]), easing: 'cubic-bezier(0.3, 0, 0.3, 1)' },
      { ...frame(p => to[p] + over(p)), offset: 0.6, easing: 'ease-in-out' },
      ...(single ? [] : [{ ...frame(p => to[p] - over(p) * 0.35), offset: 0.82, easing: 'ease-in-out' }]),
      frame(p => to[p]),
    ], { duration: BOUNCE_MS });
    bounce.onfinish = () => { bounce = null; };
  }
  // Floating Full ↔ Small/Hidden: Full drops in from (and retracts to) the top edge, full width,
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
  const PILL = ['small', 'hidden'];

  const setState = n => {
    const prev = screen.dataset.lpState;
    const animate = overlay && screen.classList.contains('is-ready') && !reduceMotion.matches
      && prev !== n;
    const from = animate ? readGeometry() : null;   // includes any in-flight bounce
    bounce?.cancel();

    screen.dataset.lpState = n;
    if (n !== '2') screen.classList.remove('lp-no-reserve');   // see trigger()
    radios.forEach(r => { r.checked = r.value === n && !r.closest('label').hidden; });
    Object.entries(stateLayers).forEach(([k, el]) => { if (el) el.inert = k !== n; });
    if (s1Hide) s1Hide.inert = n !== '1';
    if (floatLayer) {
      floatLayer.inert = n !== 'small' && n !== 'hidden';
      flOpen.inert = n !== 'small';
      flToggle.setAttribute('aria-expanded', String(n === 'small'));
      flToggle.setAttribute('aria-label', n === 'small' ? 'Hide launchpad' : 'Show launchpad');
    }

    if (!animate) return;
    if (PILL.includes(prev) && n === '3') {
      const to = readGeometry();
      animateGeometry({ ...to, height: 0 }, to);
    } else if (prev === '3' && PILL.includes(n)) {
      retractToTop(from);
    } else if (prev === 'hidden' && n === 'small') {
      animateGeometry(from, readGeometry(), 0.6, true);   // Hidden → Small: one gentle bounce (user tweak)
    } else {
      animateGeometry(from, readGeometry());
    }
  };
  radios.forEach(r => r.addEventListener('change', () => setState(r.value)));

  // Type switch: shows that type's state options and moves to its default state (State 3 / Full
  // is shared, so it stays open).
  const setType = t => {
    screen.dataset.lpType = t;
    typeRadios.forEach(r => { r.checked = r.value === t; });
    radios.forEach(r => { r.closest('label').hidden = r.closest('label').dataset.type !== t; });
    const st = screen.dataset.lpState;
    setState(STATES[t].includes(st) ? st : HOME[t]);
  };
  typeRadios.forEach(r => r.addEventListener('change', () => setType(r.value)));
  // Floating: chevron toggles Small ↔ Hidden (no timers between states). Small shows one summary card
  // per promo the player has joined (incl. ended / not on this game), then — if any promos aren't joined
  // yet — one "Join more promotions" card instead of theirs. They're stacked with the next one peeking
  // out; every 7s while shown the top card slides out left and the next takes its place, looping.
  // Tapping opens Full on the top card's promo card, or for the join card on the first promo not
  // joined (lp:show-card → cardDeck). Each summary's number is copied from its card's stats cell.
  const slides = [...(flOpen?.querySelectorAll('.fl-slide') || [])];
  const joinSlide = slides.find(s => s.classList.contains('fl-slide--join'));
  const statCell = s => [...(document.getElementById(s.dataset.card)?.querySelectorAll('.stats-bar__stat') || [])]
    .find(c => c.querySelector('span')?.textContent.trim() === s.dataset.stat)?.querySelector('strong');
  slides.forEach(s => { const n = s.querySelector('strong'); if (n) n.textContent = statCell(s)?.textContent.trim() ?? ''; });
  const promos = () => window.promoCards?.list || [];
  const notJoined = () => promos().filter(c => c.participation === 'not-joined');
  const rotation = () => {
    const r = slides.filter(s => s !== joinSlide && promos().find(c => c.id === s.dataset.card)?.participation !== 'not-joined');
    if (joinSlide && notJoined().length) r.push(joinSlide);
    return r;
  };
  // The card after s in the rotation (s itself may have just left it: then the next one that's still in)
  const nextAfter = s => {
    const r = rotation();
    if (r.includes(s)) return r[(r.indexOf(s) + 1) % r.length];
    return slides.slice(slides.indexOf(s) + 1).find(x => r.includes(x)) ?? r[0];
  };
  // Per summary: 3s logo, 1s fade (css), 3s icon. Ended promos only 4s: 1.5s logo, 1s fade, 1.5s icon.
  const SLIDE_MS = 7000, LOGO_MS = 3000, ENDED_MS = 4000, ENDED_LOGO_MS = 1500, MOVE_MS = 500;   // 0.5s slide (css)
  const ended = s => s.classList.contains('is-ended');
  let slideIndex = 0, slideTimer = null, logoTimer = null, winning = false;
  const without = (el, cls, fn) => { el.classList.add(cls); fn(); void el.offsetWidth; el.classList.remove(cls); };
  // Logo back on without the fade (for cards out of sight, so each arrives showing its logo)
  const logoNow = s => without(s, 'no-fade', () => s.classList.add('is-logo'));
  const updateLabel = () => {
    const s = slides[slideIndex];
    if (s === joinSlide) { flOpen.setAttribute('aria-label', 'Join more promotions'); return; }
    const info = ended(s) ? 'ended' : s.classList.contains('is-lowbet') ? `increase bet to ${s.dataset.minBet}`
      : `${s.querySelector('strong').textContent} ${s.querySelector('.fl-open__info span').textContent}`;
    flOpen.setAttribute('aria-label', `Open ${s.dataset.name}: ${info.toLowerCase()}`);
  };
  const showSlide = i => {
    const prev = slides[slideIndex], top = slides[i], next = nextAfter(top);
    if (i !== slideIndex) {
      prev.dataset.pos = 'out';   // slides off to the left, then waits at the back
      setTimeout(() => {
        if (prev.dataset.pos !== 'out') return;
        without(prev, 'no-anim', () => { delete prev.dataset.pos; });
        logoNow(prev);
      }, MOVE_MS);
    }
    slides.forEach(s => { if (s !== prev || i === slideIndex) delete s.dataset.pos; });
    slideIndex = i;
    if (!top.classList.contains('is-logo')) logoNow(top);
    top.dataset.pos = '0';
    if (next && next !== top) { next.dataset.pos = '1'; logoNow(next); }
    // Campaign logo first, then it fades into the promo icon
    clearTimeout(logoTimer);
    logoTimer = setTimeout(() => top.classList.remove('is-logo'), ended(top) ? ENDED_LOGO_MS : LOGO_MS);
    updateLabel();
  };
  const runSlides = () => {
    clearTimeout(slideTimer); slideTimer = null;
    if (screen.dataset.lpState === 'small' && rotation().length > 1 && !winning) {
      slideTimer = setTimeout(() => {
        showSlide(slides.indexOf(nextAfter(slides[slideIndex])));
        runSlides();
      }, ended(slides[slideIndex]) ? ENDED_MS : SLIDE_MS);
    }
  };
  // A summary's look from its promo's status: LowBet (red, "Increase bet to …") or Ended (grey, "ENDED")
  const applyStatus = (s, card, status) => {
    s.dataset.minBet = card.minBet;
    s.querySelector('.fl-open__lowbet').innerHTML = `INCREASE BET TO<br>${card.minBet}`;
    s.classList.toggle('is-lowbet', status === 'lowbet');
    s.classList.toggle('is-ended', status === 'ended');
  };
  slides.forEach(s => {
    const card = promos().find(c => c.id === s.dataset.card);
    if (card) applyStatus(s, card, window.promoCards.resolveStatus(card, true));
  });
  // Participation / min bet changed (promo participation panel, Join on a card): summaries follow the
  // status (applyStatus); the rotation follows who's joined — if the shown card left it, the next slides in
  document.addEventListener('lp:status', ({ detail: { card, status } }) => {
    const s = slides.find(sl => sl.dataset.card === card.id);
    if (s) applyStatus(s, card, status);
    const top = slides[slideIndex];
    if (!rotation().includes(top)) showSlide(slides.indexOf(nextAfter(top)));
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
  //   Floating: Small shows that promo's summary (Hidden opens to Small for the sequence), then
  //   celebrate() plays on it: the logo / icon box fades out, the card glows gold, particles fly from
  //   there into the number inside the card, the number bounces and changes, and the box fades back in.
  //   Dropdown: State 2 pops in from Hidden / State 1 (or plays in place if already shown) showing that
  //   promo, winBG fades in while particles fly from both sides into the centred number, which bounces
  //   and changes. The new value shows everywhere (Small summary, State 1, State 2, the card's stats);
  //   after a 4s hold the launchpad goes back to the state it was opened from. In State 3 / Full the
  //   value just changes.
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const s2 = stateLayers[2], s2Fx = s2?.querySelector('.s2-fx'), s2Count = s2?.querySelector('.s2-count');
  function particles(fx, toX, toY, duration, spawn, N = 18) {
    for (let k = 0; k < N; k++) {
      const p = document.createElement('i');
      p.className = 'fl-particle';
      const size = 6 + Math.random() * 6;   // 6–12px
      const { x0, y0 } = spawn(k);
      p.style.cssText = `width:${size}px;height:${size}px;left:${x0}px;top:${y0}px`;
      fx.append(p);
      const dx = toX - x0 + (Math.random() - 0.5) * 12, dy = toY - y0 + (Math.random() - 0.5) * 10;
      const lift = (Math.random() - 0.5) * 18;   // slight arc
      const anim = p.animate([
        { transform: 'translate(0, 0) scale(0.4)', opacity: 0 },
        { transform: `translate(${dx * 0.45}px, ${dy * 0.45 + lift}px) scale(1)`, opacity: 1, offset: 0.35 },
        { transform: `translate(${dx}px, ${dy}px) scale(0.6)`, opacity: 0.9, offset: 0.9 },
        { transform: `translate(${dx}px, ${dy}px) scale(0)`, opacity: 0 },
      ], { duration: duration * (0.7 + Math.random() * 0.3), delay: Math.random() * duration * 0.5, easing: 'cubic-bezier(0.4, 0, 0.6, 1)', fill: 'backwards' });
      anim.onfinish = anim.oncancel = () => p.remove();
    }
  }
  const fromMark = () => ({ x0: 6 + Math.random() * 38, y0: 6 + Math.random() * 36 });           // Small: the icon box
  const fromSides = k => ({ x0: k % 2 ? 274 + Math.random() * 130 : -10 + Math.random() * 130,   // State 2: both ends
    y0: Math.random() * 56 });
  // Per promo type: the stat a trigger changes and how
  const EVENTS = {
    raffles: { stat: 'MY TICKETS', action: 'Grant Ticket', next: v => v + 1 },
    trophy: { stat: 'MY POSITION', action: 'Advance Position', next: v => Math.max(1, v - 1), done: v => v <= 1 },
  };
  const cardStat = (id, stat) => [...(document.getElementById(id)?.querySelectorAll('.stats-bar__stat') || [])]
    .find(c => c.querySelector('span')?.textContent.trim() === stat)?.querySelector('strong');
  const S2_PROMO = {   // State 2 background + logo per campaign
    rb: ['assets/promo-banner-bg-2.jpg', 'assets/floating/logo-rewards-burst.svg'],
    zgt: ['assets/promo-banner-bg-1.jpg', 'assets/floating/logo_ZGT.svg'],
  };
  // State 2 shows one promo's number (Figma 5908:195968 is the raffle version; the same layout serves a tournament)
  const syncS2 = () => {
    if (!s2Count) return;
    const card = promos().find(c => c.id === s2.dataset.card), ev = card && EVENTS[card.icon];
    if (!ev) return;
    s2Count.textContent = cardStat(card.id, ev.stat)?.textContent.trim() ?? '';
    const label = card.icon === 'trophy' ? 'POSITION' : 'TICKETS';
    s2.querySelector('.s2-label').textContent = label;
    s2.setAttribute('aria-label', `Open ${card.name}: ${card.icon === 'trophy' ? 'position ' + s2Count.textContent : s2Count.textContent + ' tickets'}`);
  };
  const showS2 = card => {
    s2.dataset.card = card.id;
    const icon = s2.querySelector('.s2-icon');
    if (icon.dataset.icon !== card.icon) { icon.dataset.icon = card.icon; icon.innerHTML = window.monoIcon(card.icon); }
    const [bg, logo] = S2_PROMO[card.promo] || S2_PROMO.rb;
    s2.querySelector('.s2-bg img').src = bg;
    s2.querySelector('.s2-logo img').src = logo;
    syncS2();
  };
  syncS2();
  // The promo's new value, everywhere it shows
  const advance = card => {
    const ev = EVENTS[card.icon], cell = cardStat(card.id, ev.stat);
    if (!cell) return;
    const next = String(ev.next(parseInt(cell.textContent, 10) || 0));
    cell.textContent = next;
    slides.forEach(sl => { if (sl.dataset.card === card.id && sl.dataset.stat === ev.stat) sl.querySelector('strong').textContent = next; });
    syncS2();
    updateLabel();
    syncMsgs();
    renderTriggers();   // a tournament at 1st has nowhere to go
  };
  const FLY = 900;
  const pop = num => num.animate([
    { transform: 'scale(1)' },
    { transform: 'scale(1.35)', offset: 0.4 },
    { transform: 'scale(0.95)', offset: 0.75 },
    { transform: 'scale(1)' },
  ], { duration: 450, easing: 'ease-out' });
  // A summary card's value going up (the basis for every such event): the logo / icon box fades out,
  // particles fly from where it was into the value, inside the card; the value bounces and update()
  // changes it at the top of the bounce; then the box fades back in.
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
    const scale = box.width / fx.offsetWidth || 1;   // the phone screen may be scaled
    particles(fx, (r.left + r.width / 2 - box.left) / scale, (r.top + r.height / 2 - box.top) / scale, FLY, fromMark, 18);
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
    const st = screen.dataset.lpState, floating = lpType() === 'floating';
    if (st === '3' || (floating && !slide)) { advance(card); return; }
    winning = true;
    renderTriggers();   // greyed out until the sequence (incl. the 4s hold) ends
    const update = () => advance(card);
    let shownState, restore = null;
    if (floating) {
      clearTimeout(slideTimer); slideTimer = null;
      const target = slides.indexOf(slide);
      const needsRoll = slideIndex !== target;
      if (needsRoll) showSlide(target);
      if (st === 'hidden') { restore = 'hidden'; setState('small'); }
      await wait(restore ? BOUNCE_MS + 250 : needsRoll ? MOVE_MS + 50 : 0);   // Small open, summary in place
      shownState = 'small';
      await celebrate(slide, update);
    } else {
      // From Hidden the reserved space stays removed (no game resize for a short pop-in)
      if (st === '0') screen.classList.add('lp-no-reserve');
      showS2(card);
      if (st !== '2') { restore = st; setState('2'); await wait(BOUNCE_MS + 250); }   // State 2 open
      shownState = '2';
      s2.classList.add('is-winning');   // winBG fades in
      if (!reduceMotion.matches) {
        const r = s2Count.getBoundingClientRect(), box = s2Fx.getBoundingClientRect();
        const scale = box.width / s2Fx.offsetWidth || 1;   // the phone screen may be scaled
        particles(s2Fx, (r.left + r.width / 2 - box.left) / scale, (r.top + r.height / 2 - box.top) / scale, FLY, fromSides, 24);
        await wait(FLY * 1.25);
        pop(s2Count);
        await wait(180);   // number changes at the top of the bounce
      }
      update();
      await wait(800);
      s2.classList.remove('is-winning');
    }

    await wait(4000);
    winning = false;
    renderTriggers();
    if (restore && screen.dataset.lpState === shownState) setState(restore);
    else if (floating) runSlides();
  }
  // The trigger list: active raffles and tournaments only (status from lp:status, min bet included)
  const triggerList = document.getElementById('trigger-list');
  const statusOf = new Map(promos().map(c => [c.id, window.promoCards.resolveStatus(c, true)]));
  function renderTriggers() {
    if (!triggerList) return;
    triggerList.querySelectorAll(':scope > :not(legend)').forEach(el => el.remove());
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
      if (screen.dataset.lpState === 'small' && !winning) showSlide(slideIndex);   // reopened: logo first again
      runSlides();
    }).observe(screen, { attributes: true, attributeFilter: ['data-lp-state'] });
  }
  flToggle?.addEventListener('click', () => setState(screen.dataset.lpState === 'small' ? 'hidden' : 'small'));
  flOpen?.addEventListener('click', () => {
    const s = slides[slideIndex];
    const card = s === joinSlide ? notJoined()[0]?.id : s?.dataset.card;
    if (card) document.dispatchEvent(new CustomEvent('lp:show-card', { detail: card }));
    setState('3');
  });
  // In-screen navigation: tapping the State 1 strip opens State 3 on the shown message's card; the State 2 banner
  // opens it on the card it shows (data-card, set by the last trigger; Raffles by default); the ✕ in State 3 collapses to State 1.
  stateLayers[1]?.addEventListener('click', () => {
    const card = msgs[msgIndex]?.dataset.card;
    if (card) document.dispatchEvent(new CustomEvent('lp:show-card', { detail: card }));
    setState('3');
  });
  // Dropdown Hidden: the chevron on the State 1 strip hides it; the Hidden tab brings State 1 back
  s1Hide?.addEventListener('click', () => setState('0'));
  stateLayers[0]?.addEventListener('click', () => setState('1'));
  stateLayers[2]?.addEventListener('click', () => {
    document.dispatchEvent(new CustomEvent('lp:show-card', { detail: stateLayers[2].dataset.card }));
    setState('3');
  });

  // Vertical swipe gestures (touch, pen or mouse drag): swipe down on the State 1 strip / State 2
  // banner → State 3. Fires once the gesture passes the threshold and is clearly vertical; the click
  // that ends a swipe is swallowed so it doesn't also open the launchpad.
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
  // State 1 strip: one message per promo card (campaign name + key stat + icon), cycling every 4s while
  // State 1 is shown and resuming where it left off, like the Floating Small summaries. The promo
  // background follows the shown message; tapping opens State 3 on that message's card.
  const s1 = stateLayers[1];
  const msgs = [...(s1?.querySelectorAll('.s1-msg') || [])];
  let msgIndex = 0, msgTimer = null;
  // Cross-fade: the incoming message fades in while the outgoing one fades out (css .s1-msg)
  const showMsg = i => {
    msgs.forEach((m, k) => m.classList.toggle('is-shown', k === i));
    msgIndex = i;
    const m = msgs[i], stat = m.querySelector('.s1-msg__stat');
    s1.dataset.promo = m.dataset.promo || 'none';   // the hint has no campaign: its background fades out
    s1.setAttribute('aria-label', `Open ${m.dataset.name}${stat ? `: ${stat.textContent.trim().toLowerCase()}` : ''}`);
  };
  function syncMsgs() {
    msgs.forEach(m => { if (m.dataset.card) m.querySelector('strong').textContent = statCell(m)?.textContent.trim() ?? ''; });
    if (msgs.length) showMsg(msgIndex);   // refresh the label
  }
  const runMsgs = () => {
    clearInterval(msgTimer); msgTimer = null;
    if (screen.dataset.lpState === '1' && msgs.length > 1) {
      msgTimer = setInterval(() => showMsg((msgIndex + 1) % msgs.length), 4000);
    }
  };
  syncMsgs();
  new MutationObserver(runMsgs).observe(screen, { attributes: true, attributeFilter: ['data-lp-state'] });
  runMsgs();   // page may load straight into State 1 (?state=1)


  const toFull = () => { if (screen.dataset.lpState !== '3') setState('3'); };
  onSwipe(stateLayers[1], 'down', toFull);
  onSwipe(stateLayers[2], 'down', toFull);
  document.querySelectorAll('.card-title__close').forEach(btn => btn.addEventListener('click', () => setState(HOME[lpType()])));
  // Floating + Small by default (user choice); ?type=dropdown for States 1/2/3,
  // ?state=hidden|small|full|3 for Floating
  const startType = params.get('type') === 'dropdown' ? 'dropdown' : 'floating';
  const qs = params.get('state');
  const startState = qs === 'full' ? '3' : qs === 'hidden' && startType === 'dropdown' ? '0' : qs;
  screen.dataset.lpState = STATES[startType].includes(startState) ? startState : HOME[startType];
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

// Promo participation (right-hand prototype panel). "Set participation" opens a table with one
// dropdown per promotion (Not Joined / Joined / Ended / Not Available) and the "Minimum Bet Size met"
// switch. Each change re-renders that card's status slot (js/cards.js promoStatus picks the Join button
// or a status variant); tapping Join on a card sets it to Joined.
(function promoParticipation() {
  const api = window.promoCards;
  const rows = document.getElementById('participation-rows');
  const panel = document.getElementById('participation');
  const openBtn = document.getElementById('participation-btn');
  const minBetBtn = document.getElementById('toggle-minbet');
  if (!api || !rows) return;
  const OPTIONS = [['not-joined', 'Not Joined'], ['joined', 'Joined'], ['ended', 'Ended'], ['not-available', 'Not Available']];
  let minBetMet = true;

  const render = card => {
    const el = document.getElementById(card.id);
    if (!el) return;
    el.querySelector('.promo-status-row').innerHTML = api.promoStatus(card, minBetMet);
    // Let the launchpad summaries follow (Floating Small: LowBet card)
    document.dispatchEvent(new CustomEvent('lp:status', { detail: { card, status: api.resolveStatus(card, minBetMet) } }));
  };
  const set = (card, value) => {
    card.participation = value;
    rows.querySelector(`select[data-card="${card.id}"]`).value = value;
    render(card);
  };

  rows.innerHTML = api.list.map(card => `
    <tr>
      <th scope="row"><label for="part-${card.id}">${card.name}</label></th>
      <td><select class="participation__select" id="part-${card.id}" data-card="${card.id}">
        ${OPTIONS.map(([v, t]) => `<option value="${v}"${v === card.participation ? ' selected' : ''}>${t}</option>`).join('')}
      </select></td>
    </tr>`).join('');
  rows.addEventListener('change', e => {
    const card = api.list.find(c => c.id === e.target.dataset.card);
    if (card) set(card, e.target.value);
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
  // A card's dot is green while its promo isn't joined (participation panel / Join button → lp:status)
  const markDots = () => dots?.querySelectorAll('i').forEach((d, k) => d.classList.toggle('is-not-joined',
    window.promoCards?.list.find(c => c.id === cards[k].id)?.participation === 'not-joined'));
  markDots();
  document.addEventListener('lp:status', markDots);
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
  // State 3 (once the collapse has hidden them).
  function resetCard(c) {
    c.dispatchEvent(new Event('promo:reset'));   // accordion → Main (promoAccordion)
    c.querySelectorAll('*').forEach(el => {
      if (el.scrollTop || el.scrollLeft) el.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    });
  }
  const screen = document.querySelector('.screen');
  let leaveTimer, lastState = screen?.dataset.lpState;
  // Opening Full: the shown card plays the end of the swipe-right landing (coming in from the left, see
  // the deck swipe below), as a hint that the cards swipe. Only that card moves: the deck first jumps
  // to its new layout without transitions (opening on another card would otherwise still be moving it
  // up — narrow, covered — under the landing), then the card lands on its final top-of-deck transform.
  const LAND_FROM = -240, LAND_MS = 320;   // px left of its place (tilted like a swiped card); duration
  let landing = null;
  const land = card => {
    if (!screen.classList.contains('is-ready') || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    landing?.cancel();
    cards.forEach(c => c.classList.add('no-anim'));
    void list.offsetWidth;
    cards.forEach(c => c.classList.remove('no-anim'));
    landing = card.animate([{ transform: offLeft(LAND_FROM) }, { transform: between(0, 0, 0) }],
      { duration: LAND_MS, easing: 'cubic-bezier(0, 0, 0.2, 1)' });   // same curve as .is-incoming.is-flying
  };
  if (screen) new MutationObserver(() => {
    const st = screen.dataset.lpState;
    clearTimeout(leaveTimer);
    if (st !== '3') leaveTimer = setTimeout(() => cards.forEach(resetCard), 400);
    else if (lastState !== '3') land(cards[current]);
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
  // The swiped-away card, left of the deck: tilted, and lowered by the height the tilt lifts its raised top
  // corner (half its width × sin angle), so no part rises above the deck and gets cut off at the top
  const offLeft = x => {
    const deg = x / 33;
    return `translateX(${x}px) translateY(${193 * Math.sin(Math.abs(deg) * Math.PI / 180)}px) rotate(${deg}deg)`;
  };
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
      if (Math.abs(dy) > Math.abs(dx) || cards.length < 4) { deckDrag = null; return; }   // vertical: not a swipe
      d.active = true;
      d.mode = dx < 0 ? 'next' : 'prev';   // direction is fixed for the rest of the drag
      const at = k => cards[(current + k + cards.length) % cards.length];
      d.next = at(1); d.third = at(2);
      if (d.mode === 'next') {
        d.top.classList.add('is-swiping');
        d.next.classList.add('is-revealing');
      } else {
        d.prev = at(-1);
        d.prev.classList.add('is-incoming');
        d.top.classList.add('is-revealing');
      }
      involved(d).forEach(c => c.classList.add('is-following'));
    }
    d.dx = d.mode === 'next' ? Math.min(0, dx) : Math.max(0, dx);
    if (d.mode === 'next') {
      const deg = d.dx / 40;   // same lift as offLeft, for the angle used while dragging
      d.top.style.transform = `translateX(${d.dx}px) translateY(${193 * Math.sin(Math.abs(deg) * Math.PI / 180)}px) rotate(${deg}deg)`;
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
      finish(() => { select((current + 1) % cards.length); resetCard(d.top); });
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
