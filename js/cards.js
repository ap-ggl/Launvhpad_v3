// Promo cards (Figma "LaunchpadCards_FullSize" 7247:81424): mock data + one render function per
// Figma component. Runs before js/lobby.js, which wires up what this builds (accordion, countdowns,
// swap list, game tiles, winners rows, deck). Each function returns an HTML string from its data.

(function promoCards() {
  // ---------- Mock data ----------

  const PROMOS = {
    // fx 'bokeh': gold bokeh dots drifting over the bg artwork (Figma card Background 7247:81476)
    rb: { name: 'Rewards Burst!', bg: 'assets/promo-bg-rewards-burst.jpg', fx: 'bokeh', spin: 'assets/promo-bg-rewards-burst-bokeh.png', logo: 'assets/promo-logo-rewards-burst.png' },
    // A promotion of its own, not part of a campaign: its own logo on the card, no campaign logo in Compact
    // (the summary shows its icon throughout). Artwork supplied by the user (not from Figma).
    // A promo without bg gets a plain gradient (css .card-bg--plain).
    sr: { name: 'Super Raffles', bg: 'assets/promo-bg-super-raffles.jpg', logo: 'assets/promo-logo-super-raffles.png' },
    // Mini Games (Figma "LaunchpadCards_FullSize_MiniGames01" 7390:2516): no logo on the card; the artwork
    // (7390:2566, its exposure −0.54 already in the file) with floating 3D shapes crossing it (fx 'shapes'; in
    // Figma a still layer, 7390:2567). sheet: 4×4 sprites (user-supplied, Figma's exposure −0.37 and blur baked in).
    dw: { name: 'MiniGames', bg: 'assets/promo-bg-mini-games.jpg', fx: 'shapes', sheet: 'assets/mini-games/shapes.png' },
  };

  const RAFFLE_PRIZES = {
    labels: ['Prize', 'Prizes Available'],
    rows: [['€ 10,000', '1 / 1'], ['1000X', '10 / 25'], ['500X', '0 / 50', 'unavailable'], ['100X', '56 / 250'],
      ['20X', '349 / 500'], ['10X', '3,057 / 10,000'], ['5X', '10,998 / 50,000']],
  };
  const TOURNAMENT_PRIZES = {
    labels: ['Rank', 'Prizes'],
    rows: [['1', '€ 10,000'], ['2', '€ 5,000'], ['3', '€ 1,000'], ['4', '€ 500'], ['5 - 20', '€ 50'],
      ['21 - 100', '€ 5'], ['101 - 200', '€ 1']],
  };

  // Participation (set per card; changed from the "Promo Participation" prototype panel, js/lobby.js):
  //   'not-joined' | 'joined' | 'not-available' (joined, but not on this game)
  // Progress is separate: `upcoming` (not started yet: `startsIn` seconds, from the panel's Upcoming button),
  // `ended` (true once the time is up, or from the panel's End button) and the time left, which starts from
  // `countdown` and ticks down on one clock (js/lobby.js promoParticipation).

  // Countdowns start from these values and tick down (js/lobby.js)
  const RUNNING = { d: '00', h: '01', m: '25', s: '36', label: 'Ends: 01.12.30 23:59' };
  const ENDED = { d: '00', h: '00', m: '00', s: '00', label: 'Ended: 01.12.25 23:59' };

  // Rewards Burst runs its tournament weekly and its prize drops monthly: the current one, plus last
  // week's / month's, which has ended (joined, so its Ended summary shows in Compact)
  const TOURNAMENT = {
    promo: 'rb', icon: 'trophy',
    stats: [{ label: 'MY SCORE', value: '1563' }, { label: 'MY POSITION', value: '15' }],
    attraction: { label: 'Prize Pool', value: '€1 000 000.00' }, minBet: '€0.20',
    sections: [
      { key: 'prizes', label: 'Prizes', body: () => prizesSection(TOURNAMENT_PRIZES) },
      { key: 'games', label: 'Games', body: () => gamesSection() },
      { key: 'leaderboard', label: 'Leaderboard', body: () => winnersSection({ ranked: true, me: ['475', 'My Name', '1000'] }) },
      { key: 'rules', label: 'Rules', body: () => rulesSection() },
    ],
  };
  const PRIZE_DROPS = {
    promo: 'rb', icon: 'box',
    stats: [{ label: 'TOP PRIZE', value: '€ 10,000' }, { label: 'PRIZES LEFT', value: '250' }],
    attraction: { label: 'Prize Pool', value: '€1 000 000.00' }, minBet: '€0.20',
    sections: [
      { key: 'prizes', label: 'Prizes', body: () => prizesSection(RAFFLE_PRIZES) },
      { key: 'games', label: 'Games', body: () => gamesSection() },
      { key: 'winners', label: 'Winners', body: () => winnersSection({ ranked: false, me: ['My Name', '1000'] }) },
      { key: 'rules', label: 'Rules', body: () => rulesSection() },
    ],
  };

  const CARDS = [
    {
      id: 'promo-raffles', name: 'Super Raffles', title: 'Super Raffles', promo: 'sr', icon: 'raffles',
    participation: 'joined',
      countdown: RUNNING,
      stats: [{ label: 'MY TICKETS', value: '3' }],
      attraction: { label: 'Top Prize', value: '€10,000.00' }, minBet: '€0.20', cta: 'Swap Tickets for Prizes',
      sections: [
        { key: 'swap', label: 'Swap Tickets', body: () => swapSection(3) },
        { key: 'prizes', label: 'Prizes', body: () => prizesSection(RAFFLE_PRIZES) },
        { key: 'games', label: 'Games', body: () => gamesSection() },
        { key: 'rules', label: 'Rules', body: () => rulesSection() },
      ],
    },
    {
      ...TOURNAMENT, id: 'promo-tournament', name: 'Tournament Week 12', title: 'Rewards Burst - Tournament Week 12',
      participation: 'not-joined', countdown: RUNNING,
    },
    {
      ...TOURNAMENT, id: 'promo-tournament-w11', name: 'Tournament Week 11', title: 'Rewards Burst - Tournament Week 11',
      participation: 'joined', ended: true, countdown: ENDED,
    },
    {
      ...PRIZE_DROPS, id: 'promo-prizedrops', name: 'Prize Drops Month 5', title: 'Rewards Burst - Prize Drops Month 5',
      participation: 'not-available', countdown: RUNNING,
    },
    {
      ...PRIZE_DROPS, id: 'promo-prizedrops-m4', name: 'Prize Drops Month 4', title: 'Rewards Burst - Prize Drops Month 4',
      participation: 'joined', ended: true, countdown: ENDED,
    },
    // MiniGames: three levels, each a mini game, unlocked by spins on the slot (cumulative: `at` spins) and
    // played once each (`played`); shown in place of the logo and main attraction (mgState / progression below).
    // Set from the prototype panel's Mini Games options (js/lobby.js miniGamesOptions).
    {
      id: 'promo-minigames', name: 'MiniGames', title: 'MiniGames', promo: 'dw', icon: 'joystick',
      participation: 'joined', countdown: RUNNING,
      stats: [{ label: 'NEXT PLAY', value: '' }],   // spins toward the next level, or all levels unlocked (nextPlay)
      spins: 0,   // starts fresh: no spins, nothing played
      levels: [
        { name: 'Base', game: 'Wheel', at: 10, cta: 'Spin now', prize: '€5.00', played: false },
        { name: 'Boosted', game: 'Rocket', at: 50, cta: 'Fly now', prize: '€20.00', played: false },
        { name: 'Premium', game: 'Pinball', at: 200, cta: 'Play now', prize: '10 Free Games', played: false },
      ],
      minBet: '€0.20', cta: 'See the Games', ctaPreview: true,   // will open a non-playable preview of the mini games (to come)
      sections: [
        // Figma's column labels; its rows are the raffle prizes (placeholder)
        { key: 'prizes', label: 'My Prizes', body: () => prizesSection({ labels: ['Rank', 'Prize'], rows: RAFFLE_PRIZES.rows }) },
        { key: 'games', label: 'Games', body: () => gamesSection() },
        { key: 'rules', label: 'Rules', body: () => rulesSection() },
      ],
    },
  ];

  // ---------- Components ----------

  // Figma "Title and Close" 7247:81479: black bar, title on 1 or 2 lines (centred), ✕ on the left
  const cardTitle = title => `
    <header class="card-title" data-node-id="7247:81479">
      <button class="card-title__close" type="button" aria-label="Close"><img src="assets/icons/close-16.svg" width="16" height="16" alt=""></button>
      <h2 class="card-title__text">${title}</h2>
    </header>`;

  // Figma "Coountdown": d:h:m:s with dot separators, end date below
  const countdown = c => {
    const sep = '<i class="countdown__sep" aria-hidden="true"><img src="assets/countdown-dot.svg" width="5" height="5" alt=""><img src="assets/countdown-dot.svg" width="5" height="5" alt=""></i>';
    return `
      <div class="countdown">
        <div class="countdown__digits" aria-live="off"><span data-unit="d">${c.d}</span>${sep}<span data-unit="h">${c.h}</span>${sep}<span data-unit="m">${c.m}</span>${sep}<span data-unit="s">${c.s}</span></div>
        <p class="countdown__ends">${c.label}</p>
      </div>`;
  };

  // Figma stats bar 7247:81484: countdown | promo icon | one or two stats (one stat takes the space of two)
  const statsBar = card => `
    <div class="stats-bar" data-node-id="7247:81484">
      <div class="stats-bar__time">${countdown(card.countdown)}</div>
      <span class="stats-bar__icon" aria-hidden="true">${window.promoIcon(card.icon)}</span>
      <div class="stats-bar__stats">${card.stats.map(s =>
        `<div class="stats-bar__stat"><span>${s.label}</span><strong>${s.value}</strong></div>`).join('')}</div>
    </div>`;

  // Which status a card shows, in order: Ended wins; not started yet → Upcoming; not joined → Join button;
  // joined → Not Available (not on this game), else Low Bet (minimum bet not met), else Active.
  const resolveStatus = (card, minBetMet) =>
    card.ended ? 'ended'
      : card.upcoming ? 'upcoming'
      : card.participation === 'not-joined' ? 'join'
        : card.participation === 'not-available' ? 'unsupported'
          : !minBetMet ? 'lowbet'
            : 'active';

  // Figma "btn - join" (5220:20113) or "promoStatus" (7308:55917: Active, Ended, UnsupportedGame, LowBet).
  // Upcoming is my design (not in Figma): the same pill in gold; the countdown counts down to the start.
  const promoStatus = (card, minBetMet) => {
    const blocked = (note) => `<div class="promo-status promo-status--blocked"><span>Not Active</span><small>${note}</small></div>`;
    return {
      join: '<button class="btn btn--join" type="button" data-node-id="5220:20113">Join</button>',
      active: '<div class="promo-status" data-node-id="5220:20112">Active &amp; Joined</div>',
      ended: '<div class="promo-status promo-status--ended" data-node-id="7308:55925">Ended</div>',
      upcoming: '<div class="promo-status promo-status--upcoming">Upcoming</div>',
      unsupported: blocked('Play a participating game to continue'),
      lowbet: blocked(`Increase bet to ${card.minBet}`),
    }[resolveStatus(card, minBetMet)];
  };

  // Figma "PromoBanner" 7247:81515: just the promo logo now (the artwork is the card background)
  const promoLogo = promo => `
    <div class="promo-logo" data-node-id="7247:81515"><img src="${promo.logo}" alt="${promo.name}"></div>`;

  // Figma "info" 7247:81518: main attraction (optional: Mini Games has none), min bet, optional call to action
  // (opens the first section, or the one named in ctaOpens; ctaPreview: MiniGames' preview, to come — opens nothing yet)
  const promoInfo = card => `
    <div class="promo-info" data-node-id="7247:81518">
      ${card.attraction ? `<div class="main-attraction"><span>${card.attraction.label}</span><strong>${card.attraction.value}</strong></div>` : ''}
      <p class="promo-info__min-bet">min bet: ${card.minBet}</p>
      ${card.cta ? `<button class="btn btn--attention" type="button"${card.ctaOpens ? ` data-opens="${card.id}-${card.ctaOpens}"` : ''}${card.ctaPreview ? ' data-preview' : ''}>${card.cta}</button>` : ''}
    </div>`;

  // MiniGames progression from the spins and plays: each level is 'played' (with its prize), 'ready' (reached,
  // not played: a button to play it — still playable once the promo has ended), 'progressing' (the next one to
  // reach: spins of its `at`) or 'locked' (any after that, no count). Spins only count once joined: not joined →
  // none yet; upcoming → everything locked. next = the level being worked toward (all reached: the last one,
  // full); ready = the highest level waiting to be played.
  const mgState = (card, status = resolveStatus(card, true)) => {
    const open = status !== 'join' && status !== 'upcoming';
    const spins = open ? card.spins : 0;
    let next = null;
    const levels = card.levels.map(l => {
      if (status === 'upcoming') return { ...l, state: 'locked' };
      if (open && l.played) return { ...l, state: 'played' };
      if (spins >= l.at) return { ...l, state: 'ready' };
      if (next) return { ...l, state: 'locked' };
      next = { ...l, state: 'progressing', count: spins, total: l.at };
      return next;
    });
    const top = card.levels[card.levels.length - 1];
    if (!next) next = status === 'upcoming' ? { count: 0, total: card.levels[0].at } : { count: top.at, total: top.at };
    const ready = [...levels].reverse().find(l => l.state === 'ready') || null;
    return { levels, next, ready, ended: status === 'ended' };
  };
  // The card's stat: NEXT PLAY = spins toward the next level; once every level is reached, ALL LEVELS / UNLOCKED
  const nextPlay = (card, status) => {
    const top = card.levels[card.levels.length - 1];
    const open = !['join', 'upcoming'].includes(status ?? resolveStatus(card, true));
    if (open && card.spins >= top.at) return { label: 'ALL LEVELS', value: 'UNLOCKED' };
    const { next } = mgState(card, status);
    return { label: 'NEXT PLAY', value: `${next.count}/${next.total} SPINS` };
  };

  // Figma "Progression" 7390:2609 (Mini Games): the levels down a path, each a stop on the line + a card.
  // Played: green, with its prize. Ready: gold button. Progressing: count of total as a ring (Figma 7390:2516,
  // "circle") or a bar under the name (7397:3282, "bar"); both are in the markup, css shows the one picked
  // (data-mg-style on .screen). --p = how far along, 0–1. Locked (my design, not in Figma): a dimmed pill that
  // just says "Locked". Once the promo has ended, levels not reached say "Not reached" (as in the user's mock).
  const levelText = (l, sub = `Game: ${l.game}`) => `<span class="level__text"><strong>${l.name}</strong><span>${sub}</span></span>`;
  const level = (l, ended) => {
    if (l.state === 'played') return `
          <div class="level level--played">
            <span class="level__stop"><img src="assets/mini-games/tick.svg" width="24" height="24" alt=""></span>
            <div class="level__card">${levelText(l)}<strong class="level__prize">Won ${l.prize}</strong></div>
          </div>`;
    if (l.state === 'ready') return `
          <div class="level level--ready">
            <span class="level__stop"><img src="assets/mini-games/stop-ready.svg" alt=""></span>
            <button class="level__card" type="button">${levelText(l)}<span class="level__cta">${l.cta}<img src="assets/mini-games/play.svg" width="33" height="33" alt=""></span></button>
          </div>`;
    if (l.state === 'locked') return `
          <div class="level level--locked">
            <span class="level__stop"><img src="assets/mini-games/stop-locked.svg" alt=""></span>
            <div class="level__card">${levelText(l)}<span class="level__locked">${ended ? 'Not reached' : 'Locked'}</span></div>
          </div>`;
    return `
          <div class="level level--progressing${l.count ? '' : ' is-empty'}" style="--p:${(l.count / l.total).toFixed(3)}">
            <span class="level__stop"><img src="assets/mini-games/stop-locked.svg" alt=""></span>
            <div class="level__card">
              <div class="level__main">
                ${levelText(l, ended ? 'Not reached' : undefined)}
                <span class="level__meter">
                  <svg class="level__ring" viewBox="0 0 56 56" aria-hidden="true">
                    <circle class="level__ring-out" cx="28" cy="28" r="26.78"/><circle class="level__ring-in" cx="28" cy="28" r="24.78"/>
                    <circle class="level__ring-fill" cx="28" cy="28" r="24.78" pathLength="100"/>
                  </svg>
                  <span class="level__count"><span><b>${l.count}</b><small>/${l.total}</small></span><small>SPINS</small></span>
                </span>
              </div>
              <span class="level__bar" aria-hidden="true"><i></i></span>
            </div>
          </div>`;
  };
  const progression = (card, status = resolveStatus(card, true)) => {
    const { levels, ended } = mgState(card, status);
    return `
    <div class="progression" data-node-id="7390:2609">
      <div class="progression__path">${levels.map(l => level(l, ended)).join('')}
      </div>
    </div>`;
  };

  // Figma "PromoInfoHandle": opens the section below it (accordion in js/lobby.js)
  const sectionHandle = (label, sectionId) => `
    <button class="info-handle" type="button" aria-expanded="false" aria-controls="${sectionId}">
      <img src="assets/icons/chevron-up.svg" width="26" height="26" alt=""><span>${label.toUpperCase()}</span><img src="assets/icons/chevron-up.svg" width="26" height="26" alt="">
    </button>`;

  const scrollbar = '<div class="scrollbar" aria-hidden="true"><span class="scrollbar__handle"></span></div>';

  // Section bodies. Lists are filled by js/lobby.js (swapTickets, gamesGrid, winnersList).
  const swapSection = tickets => `
    <div class="swap">
      <div class="swap__count"><span>No. of Tickets:</span><strong>${tickets}</strong></div>
      <div class="swap__scroll"><div class="swap__list" data-scroll></div>${scrollbar}</div>
    </div>`;

  const prizesSection = ({ labels, rows }) => `
    <div class="prizes">
      <div class="prizes__labels"><span>${labels[0]}</span><span>${labels[1]}</span></div>
      ${rows.map(([a, b, flag]) => `<div class="prize-row${flag ? ' is-unavailable' : ''}"><span>${a}</span><span>${b}</span></div>`).join('')}
    </div>`;

  const gamesSection = () => '<div class="games-grid"></div>';

  const winnersSection = ({ ranked, me }) => `
    <div class="winners${ranked ? ' winners--ranked' : ''}">
      <div class="winners__col">
        <div class="prizes__labels">${ranked ? '<span>Rank</span>' : ''}<span>Player ID</span><span>Prizes</span></div>
        <div class="winner-row is-me">${me.map(v => `<span>${v}</span>`).join('')}</div>
        <div class="winners__list" data-scroll${ranked ? ' data-ranked' : ''}></div>
      </div>
      ${scrollbar}
    </div>`;

  const rulesSection = () => `
    <div class="rules">
      <div class="rules__list" data-scroll>
        <h3 class="rules__heading">Ut in purus et odio ullamcorper</h3>
        <div class="rules__row">
          <span class="ico ico--coins rules__icon"><img src="assets/icons/coins.svg" alt=""></span>
          <p class="rules__box">Consectetur adipiscing elit. Sed rutrum, sapien vitae vulputate dignissim, nibh urna posuere risus</p>
        </div>
        <p class="rules__box rules__box--wide">Consectetur adipiscing elit. Sed rutrum, sapien vitae vulputate dignissim, nibh urna posuere risus</p>
        <h3 class="rules__heading">Ut in purus et odio ullamcorper</h3>
        <div class="rules__body">
          <p>Vulputate vel non augue. In tincidunt nunc neque, a egestas dolor cursus vitae. Vulputate vel non augue. In tincidunt nunc neque, a egestas dolor cursus vitae.Vestibulum eget nunc pulvinar Fermentum enim vel, interdum ipsum. In mauris nisl, suscipit quis suscipit et, faucibus et velit. Suspendisse elit arcu, porttitor id dolor sit amet, accumsan gravida purus. Praesent ornare tincidunt neque, quis tincidunt enim volutpat sed. Sed non nibh venenatis, vehicula ante ac, tristique lorem.</p>
          <p>&nbsp;</p>
          <ol start="5">
            <li>Fusce at ullamcorper nibh.<br>Pellentesque volutpat vel ipsum ut fermentum. Ut tempus maximus sollicitudin. Donec tincidunt, lacus vitae fringilla pellentesque, lorem leo viverra nunc, vitae scelerisque quam sem eget metus. Curabitur ut risus fermentum, pretium nisl rhoncus, iaculis elit. Proin feugiat dui turpis, at tristique quam feugiat id. Phasellus blandit, quam eu elementum pharetra, ante ipsum hendrerit justo, facilisis laoreet tortor libero quis orci.</li>
          </ol>
          <p>Vivamus eu mollis purus, sit amet luctus diam. Integer sed consequat velit. Aenean id enim eget lacus feugiat sodales. Aenean lacinia dapibus dui in euismod. Ut tincidunt ex eget lacus finibus ultrices. Nullam in mi vel sapien pulvinar faucibus accumsan sed dolor. Etiam eu est est. Morbi justo turpis, faucibus id mollis vel, hendrerit at neque. Quisque semper aliquet elit, ac ullamcorper justo faucibus eget. Aenean luctus massa vel urna ultrices, ac tristique mi fermentum. Nullam semper quam nisi, sed gravida tortor porttitor vel. Ut porta, diam vitae tempus blandit, quam tortor rutrum orci, sed tincidunt leo leo et purus. Maecenas ac efficitur risus, ac tempus ipsum. Proin sit amet nisi vitae enim euismod laoreet.</p>
        </div>
      </div>
      ${scrollbar}
    </div>`;

  // Card background: the promo artwork, plus an animation over it (PROMOS fx). Bokeh: light dots shooting across
  // the card in straight lines, edge to edge in any direction, jiggling and breathing; each one that has crossed is
  // replaced by a new one (new crossing and look, the animationiteration listener below). css .card-bg--bokeh;
  // transform and opacity only, and only the top card in Full moves. Each dot drifts toward and away from the
  // camera between two looks: small, crisp-edged with a brighter rim and more opaque (in focus), and large,
  // soft-edged and fainter (out of focus), some changing colour (champagne gold / lavender) on the way.
  // The first set is random but seeded, so every render starts the same. Under the dots (and the black fade), a
  // promo can add a transparent bokeh layer that slowly turns (PROMOS spin; Figma 7366:77284, css .card-bg__spin).
  const BOKEH_N = 20;
  const GOLD = '255,212,150', GOLD_RIM = '255,234,196', LAV = '186,140,255', LAV_RIM = '214,186,255';
  // One look (css: 1 = ::before in focus, 2 = ::after out of focus) at depth d (0 = crisp, 1 = soft): edge, rim,
  // strength and colour; lavender is drawn fainter
  const depth = (n, d, lav) => ({
    [`--e${n}`]: `${(97 - d * 55).toFixed(0)}%`, [`--rim${n}`]: (0.95 - d * 0.75).toFixed(2),
    [`--o${n}`]: ((1 - d * 0.65) * (lav ? 0.6 : 1)).toFixed(2),
    [`--c${n}`]: lav ? LAV : GOLD, [`--cr${n}`]: lav ? LAV_RIM : GOLD_RIM,
  });
  // A dot's look: sizes of both looks and their depths; colour on the way (by kind 0–2): gold → lavender,
  // lavender → gold, or gold throughout
  const dotLook = (r, kind) => {
    const dn = r() * 0.35, df = 0.65 + r() * 0.35;   // in-focus and out-of-focus depths
    const small = (10 + dn * 30 + r() * 8) * 2, size = (10 + df * 30 + r() * 8) * 2;   // 20–43px ↔ 59–96px
    const [lavNear, lavFar] = [[false, true], [true, false], [false, false]][kind];
    return { '--s': `${size.toFixed(1)}px`, '--k': (small / size).toFixed(2), ...depth(1, dn, lavNear), ...depth(2, df, lavFar) };
  };
  // A crossing: from a point outside one edge to a point outside another (far enough out for the biggest dot),
  // as % of the card — mostly the opposite edge, else a neighbouring one, both ends then in the halves away from
  // each other, so it never just clips a corner; half at an even speed, half bursting in and slowing on the way out. Sides: 0 left, 1 right, 2 top, 3 bottom
  const crossing = r => {
    const side = Math.floor(r() * 4), opposite = side ^ 1;
    const exit = r() < 0.65 ? opposite : (side < 2 ? 2 : 0) + Math.floor(r() * 2);
    const along = (sd, far) => `${(far ? (sd === 1 || sd === 3 ? 50 + r() * 50 : r() * 50) : r() * 100).toFixed(0)}%`;
    // a point on edge sd; when the other end is on a neighbouring edge, in the half away from it
    const at = (sd, from) => {
      const t = from == null || from === (sd ^ 1) ? along(sd) : along(from ^ 1, true);
      return [['-30%', t], ['130%', t], [t, '-20%'], [t, '120%']][sd];
    };
    const [ax, ay] = at(side, exit), [bx, by] = at(exit, side);
    return { '--ax': ax, '--ay': ay, '--bx': bx, '--by': by, '--ease': r() < 0.5 ? 'linear' : 'cubic-bezier(0.2, 0.6, 0.45, 1)' };
  };
  const seeded = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const vars = v => Object.entries(v).map(([n, x]) => `${n}:${x}`).join(';');
  const bokeh = () => {
    const r = seeded(7);
    const px = a => `${((r() * 2 - 1) * a).toFixed(0)}px`;   // a random offset within ±a
    return Array.from({ length: BOKEH_N }, (_, k) => {
      const trip = 3.5 + r() * 4.5, jig = 10 + r() * 15;   // a crossing's time stays with the dot (see the listener)
      const v = {
        ...dotLook(r, k % 3), ...crossing(r),
        '--trip': `${trip.toFixed(1)}s`, '--at': `${(-r() * trip).toFixed(1)}s`,
        '--drift': `${(4 + r() * 5).toFixed(1)}s`, '--at2': `${(-r() * 9).toFixed(1)}s`,
        '--jig': `${(1.5 + r() * 2).toFixed(1)}s`, '--jx': px(jig), '--jy': px(jig), '--pulse': `${(2.5 + r() * 3).toFixed(1)}s`,
      };
      return `<i style="${vars(v)}"></i>`;
    }).join('');
  };
  // Shapes (fx 'shapes', Mini Games; my design — Figma has them still): 3D shapes from the promo's sprite sheet
  // floating across the card the same way the bokeh dots do (crossing(), new shape and crossing each time one has
  // crossed), but slower and calmer — an even speed or easing in and out — each turning a little on the way;
  // under the black fade, no blur filter (the sheet has it baked in)
  const SHAPES_N = 22, SHEET = 4;   // 4×4 sprites
  const shapeLook = (r, k = Math.floor(r() * SHEET * SHEET)) => {
    const turn = (20 + r() * 50) * (r() < 0.5 ? -1 : 1), from = r() * 360;
    return {
      '--sx': k % SHEET, '--sy': Math.floor(k / SHEET), '--size': `${(90 + r() * 90).toFixed(0)}px`,   // sprite cell 90–180px
      '--r0': `${from.toFixed(0)}deg`, '--r1': `${(from + turn).toFixed(0)}deg`,
    };
  };
  const shapeCross = r => ({ ...crossing(r), '--ease': r() < 0.5 ? 'linear' : 'cubic-bezier(0.37, 0, 0.63, 1)' });
  const shapes = () => {
    const r = seeded(11);
    return Array.from({ length: SHAPES_N }, (_, k) => {
      const trip = 7 + r() * 6;   // 7–13s a crossing
      return `<i style="${vars({ ...shapeLook(r, k % (SHEET * SHEET)), ...shapeCross(r),
        '--trip': `${trip.toFixed(1)}s`, '--at': `${(-r() * trip).toFixed(1)}s` })}"></i>`;
    }).join('');
  };
  const cardBg = promo => (promo.fx === 'bokeh'
    ? `<div class="card-bg card-bg--bokeh" aria-hidden="true"><img src="${promo.bg}" alt="">`
      + `${promo.spin ? `<img class="card-bg__spin" src="${promo.spin}" alt="">` : ''}${bokeh()}</div>`
    : promo.fx === 'shapes'
      // absolute URL: a relative url() in a custom property resolves against the stylesheet that uses it
      ? `<div class="card-bg card-bg--shapes" aria-hidden="true" style="--sheet:url('${new URL(promo.sheet, document.baseURI).href}')"><img src="${promo.bg}" alt="">${shapes()}</div>`
      : promo.bg ? `<div class="card-bg" aria-hidden="true"><img src="${promo.bg}" alt=""></div>`
        : '<div class="card-bg card-bg--plain" aria-hidden="true"></div>');

  // Figma "Promo Card - Raffles" 7247:81472: artwork background, title, then Main + section handles.
  // The body scrolls as a whole when the card is short (data-flow-below, js/lobby.js promoAccordion).
  const promoCard = card => {
    const promo = PROMOS[card.promo];
    return `
    <article class="promo-card" id="${card.id}" aria-label="${card.name}" data-status="${resolveStatus(card, true)}" data-node-id="7247:81472">
      ${cardBg(promo)}
      ${cardTitle(card.title)}
      <div class="promo-card__body" data-flow-below="560">
        <div class="promo-main" data-node-id="7247:81482">
          ${statsBar(card)}
          <div class="promo-status-row">${promoStatus(card, true)}</div>
          ${promo.logo ? promoLogo(promo) : ''}
          ${card.levels ? progression(card) : ''}
          ${promoInfo(card)}
        </div>
        ${card.sections.map(s => {
          const id = `${card.id}-${s.key}`;
          return `${sectionHandle(s.label, id)}
        <section class="promo-section promo-section--${s.key}" id="${id}">${s.body()}</section>`;
        }).join('')}
      </div>
    </article>`;
  };

  CARDS.forEach(c => { if (c.levels) c.stats[0] = nextPlay(c); });
  const list = document.getElementById('promo-list');
  if (list) list.innerHTML = CARDS.map(promoCard).join('');
  // A bokeh dot or shape that has crossed the card comes back as a new one: new crossing and look (its timings
  // stay, so the animation carries on without a jump)
  list?.addEventListener('animationiteration', e => {
    if (e.animationName !== 'bg-cross') return;
    const r = Math.random;
    const v = e.target.parentElement.classList.contains('card-bg--shapes') ? { ...shapeLook(r), ...shapeCross(r) }
      : { ...dotLook(r, Math.floor(r() * 3)), ...crossing(r) };
    Object.entries(v).forEach(([n, x]) => e.target.style.setProperty(n, x));
  });

  // For the participation controls (js/lobby.js): the cards' data, the status component and MiniGames' progression
  window.promoCards = { list: CARDS, promoStatus, resolveStatus, mgState, progression, nextPlay, levelHtml: level };
})();
