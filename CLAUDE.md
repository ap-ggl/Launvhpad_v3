# CLAUDE.md

## Project
HTML test page (prototype) of an in-game lobby for slot games, built from a Figma design. This is the Launchpad v3 prototype. It is a local test page, not a production app.

## Source of truth: Figma
- The Figma design is the source of truth for layout, spacing, typography, colour and assets.
- Use the Figma MCP connection (`figma-desktop` server: `get_design_context`, `get_screenshot`, `get_variable_defs`, `get_metadata`) to read the design. Do not guess values from memory.
- Before calling `get_design_context`, load the `figma:figma-design-to-code` skill.
- `get_design_context` with a screenshot attached hangs/times out on this file. Call it with `excludeScreenshot: true` and take the visual reference from a separate `get_screenshot` call. Large frames come back sparse, so fetch child nodes one section at a time.
- Asset URLs (`http://localhost:3845/assets/...`) only work while Figma desktop is open. Download them into `assets/` and reference local paths.
- Figma image exports are often full source resolution (e.g. 4000px for a 100px tile). Check dimensions after downloading and downscale anything far larger than ~2× its display size. Don't keep the full-size originals (they can be re-exported from Figma).
- Figma output (often React/Tailwind) is a reference only. Translate it into plain HTML/CSS/JS as described below.
- Map Figma variables to CSS custom properties on `:root` (colours, spacing, radii, type scale) instead of hardcoding values.
- When a design detail is ambiguous or missing, ask the user rather than inventing it. Note any deviation from the design in a comment.
- Figma file: **Launchpad v3** is the source of truth from 2026-11-06 — https://www.figma.com/design/2mgT9IbQUUZ95SE1j88e0A/Launchpad-v3?node-id=5908-195947&m=dev (file key `2mgT9IbQUUZ95SE1j88e0A`). Main frame: page "DevReady", "full - promo - raffle" (node `5908:195948`, 402×874 mobile portrait); node ids carried over from v2.
- Launchpad v2 (https://www.figma.com/design/wos5nRuwBuIw7MwJ4GBkZh/Launchpad-v2) is the old file — don't read from or write to it.
- The `figma-desktop` MCP reads whichever file is the active tab in Figma desktop. The online Figma connector (`use_figma`) needs the v3 file key.

## Tech approach
- Plain HTML, CSS and vanilla JS. No framework or build step unless the user asks for one.
- No new dependencies without asking. If one is needed, use the official registry (npm) and flag that it must go through the organisation's vetting process first.
- No CDN scripts or externally hosted assets in the page. Export Figma assets into a local `assets/` folder. Exception (approved by user): Roboto and Inter load from Google Fonts.
- Keep the page runnable by opening `index.html` directly or via a local static server on the user's machine.

## Suggested structure
```
index.html            # lobby page
TODO.md               # the user's to-do list for the prototype (tick items off as they're done)
icons-animation.html  # user-supplied reference for the icon art + animations (not part of the lobby)
css/                  # styles (tokens.css for Figma variables, then component styles)
js/                   # promo cards: mock data + component functions (cards.js), lobby behaviour (lobby.js), promo icons (mono-icons.js)
assets/               # images/icons exported from Figma
```
Adjust as the project grows, and update this section when it changes.

## Icons
- All promo icons are the single-colour "Category Icons - Mono" components (Figma Components page, section 7307:52454: Icon_Raffles_Mono, Icon_Trophy_Mono, Icon_PrizeDrop_Mono), stored as paths in `js/mono-icons.js` with `currentColor` fill. Re-export from Figma to update.
- Cards build theirs with `monoIcon()` (stats bar: gold `--accent-1-mid`). Everywhere else (State 1, State 2, Floating summaries) a `<span class="mono-ico" data-icon="raffles|trophy|box">` is filled on load and shown white.
- The old full-colour art (`icons-animation.html`, `assets/icons/anim-src/`) is no longer used by the lobby; its generated `js/tab-icons*.js` were removed (still on `main`).

## Lobby conventions
- Game data (titles, thumbnails, tags, RTP, etc.) is mocked in local JSON. Do not call real game or backend services.
- Build the lobby from reusable components (game tile, category row, header, filters) that match Figma components one-to-one where possible.
- Card template = Figma "LaunchpadCards_FullSize" (7247:81424, "Promo Card - Raffles" 7247:81472). Cards are rendered by `js/cards.js`: mock data in `CARDS` (one object per card) + one function per Figma component (`cardTitle`, `statsBar`, `countdown`, `promoStatus`, `promoLogo`, `promoInfo`, `sectionHandle`, section bodies, `promoCard`). Add or change cards there, not in index.html. Promo artwork covers the whole card (`.card-bg`, per `PROMOS` entry) under a black fade; black title bar (1–2 lines, centred) with ✕; Main = stats bar (countdown · promo icon · 1 or 2 stats — a single stat fills the space) → status slot (see Promo participation below) → logo → info (main attraction, min bet, optional button); section handles below (PromoInfoHandle 5214:32732: gold "BottomOpen" directly above the open section, "TopOpen" directly below the open panel, grey glass "Closed" for the rest). Full view overlay is 75% black with no blur. Jackpots, Free Games and Mini Games cards were removed (to be rebuilt).
- Promo participation: each card has `participation` in `CARDS` ('not-joined' | 'joined' | 'ended' | 'not-available' = joined but not on this game) plus one page-wide "Minimum Bet Size met" switch. The status slot shows, in order: Ended (Figma promoStatus "Ended") → not joined: "btn - join" (5220:20113; tapping it sets Joined) → Not Available: "UnsupportedGame" → min bet not met: "LowBet" ("Increase bet to <minBet>") → "Active" (`resolveStatus` / `promoStatus` in js/cards.js; promoStatus set 7308:55917). Controlled from the right-hand panel "Promo Participation" → "Set participation" (opens a modal `<dialog>` centred on the page: table of dropdowns + the min bet switch, `promoParticipation` in js/lobby.js).
- Launchpad type (`data-lp-type` on `.screen`, `?type=`, default Floating + Small): **Dropdown** = States 0 (Hidden, `?state=hidden`; the ✕ on State 1 hides, the 38×28 chevron-down tab returns to State 1; the 26px reserved space is dropped so the game moves up)/1/2/3; **Floating** (Figma "launchpad Floating" 7181:18029) = `hidden` / `small` / `3` (Full = State 3). Floating has no timers; chevron toggles Small ↔ Hidden, the rest of Small opens Full, ✕ returns to Small. The `.overlay` element morphs into the floating pill; its content is `.overlay__fl`. Small (Figma "LauchpadCards_Compact_Side" 7307:53119: 135px grey glass pill, no promo background) holds one summary card per promo the player has joined (incl. ended / not available) and, if any promos aren't joined yet, one green "Join more promotions" card after them instead of theirs (`.fl-slide--join`, Figma 7319:75781; tapping it opens Full on the first promo not joined; the rotation follows participation changes) (`.fl-slide`: icon + number copied from the card's `.stats-bar__stat` named in `data-stat`), stacked as a small deck (`data-pos` 0 = shown, 1 = next, its edge peeking 3px out on the right); every 7s the top card slides out left and the next takes its place. A joined promo whose minimum bet isn't met (Promo Participation → min bet switch; `lp:status` event from `promoParticipation`) shows the LowBet summary (Figma 7319:75727: red stroke, "INCREASE BET TO <minBet>" in place of the number, `.is-lowbet`); an ended promo shows the Ended summary (Figma 7319:75953: grey stroke, "ENDED", `.is-ended`) for only 4s (1.5s logo, 1s fade, 1.5s icon). Icons are never greyed for ended promos. Campaign logo and promo icon share one box: the logo shows for the first 3s of each summary, fades into the icon over 1s, and the icon stays 3s (`.is-logo` on the slide); reopening Small starts with the logo again; tapping opens Full on that card (`lp:show-card` event → cardDeck). Prototype "Triggers" (`#trigger-list`, built by `renderTriggers` in js/lobby.js) lists one button per **active** raffle or tournament promo, showing the card's full title with the action under it (status from `lp:status`, so it follows participation and the min bet switch; `EVENTS` maps promo icon → stat and change): "Grant Ticket" = MY TICKETS +1, "Advance Position" = MY POSITION one place closer to 1st (disabled at 1st). `trigger(card)`: in Floating, Small shows that promo's summary (opening from Hidden and closing again after), then `celebrate(slide, update)` plays on it — the base for every "value went up" promo status notification: the logo/icon box (`.fl-open__mark`) fades out and the card gets a gold glow (`.is-collecting`, `.fl-slide::before`), gold particles (`.fl-particle`, WAAPI transform/opacity only) fly from where it was into the number inside the card (`.fl-slide__fx`, clipped to the card), the number bounces and changes on the summary and the card (`advance`), and the box fades back in. In Dropdown the trigger pops in State 2 for that promo (Figma 5908:195968: logo, centred number + label, promo icon, background per campaign — `showS2`, `data-card`; the raffle layout reused for tournaments; winBG `.s2-win`) from Hidden/State 1, particles fly in from both sides, then it returns. In State 3 the value just changes. State 2 has no timer any more (the old 8s auto-peek is gone); tapping it opens State 3 on the card it shows. Dropdown State 1 cycles every 4s through one `.s1-msg` per promo card (campaign name + key stat from the card + icon, promo background via `data-promo`; cross-fade; a "Tap or swipe down to open" hint is last in the rotation), same pattern as the Floating summaries; tapping opens State 3 on that card.
- Full view = vertical card stack (Figma "LaunchpadCards_FullSize" 7247:81470; the only option): the cards form an endless deck (`data-stack` 0 = top, 1–2 peek out 8px lower each, narrower, under a black cover, rest hidden), swipe left to advance (top card flies out, goes to the back), swipe right for the exact reverse (previous card comes back from the left); dots (`.deck-dots`) show the top card (green for promos not joined). Opening Full, the shown card plays the end of the swipe-right landing (from 240px left, tilted, 0.32s, same curve; `land` in cardDeck) as a swipe hint. Driven by `current`/`select()` in `cardDeck` (js/lobby.js), which `lp:show-card` also calls.
- Responsive behaviour should follow the Figma breakpoints/frames. Check both desktop and mobile frames if both exist.
- Accessibility basics: semantic elements, alt text, visible focus states, keyboard navigation for tiles.

## Security and compliance (organisation rules)
- Never hardcode API keys, tokens, passwords or connection strings. If any are needed, keep them in a local `.env` file that is excluded via `.gitignore`.
- Do not suggest public or consumer hosting (Netlify, Vercel, GitHub Pages, etc.). Run locally. For wider internal access, contact the AI Engineering team.
- Install software only from official registries. Check with IT before installing anything on a company device.
- If this folder becomes a git repo, commits made with Claude's help must include the trailer `Co-authored-by: Claude <noreply@anthropic.com>`.

## Working with Claude here
- Compare your result with a Figma screenshot (`get_screenshot`) before calling a component done.
- Make small, focused changes. Do not restructure the whole page for a single-component fix.
- Keep comments sparse and match the existing code style once it exists.
- Update this file when conventions, the Figma link or the structure change.

## Open items
- [ ] Confirm target viewports (desktop / mobile / both)
- [ ] Confirm whether a local dev server or plain file open is preferred
