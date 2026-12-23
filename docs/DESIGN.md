# Design notes

The site follows the Bloody Coconut Design + Impeccable skill: rounded forms, text-only buttons, plain words, no
headings made of two short statements.

## Scanner disposition (22 Nov 2026, `detect.mjs` on `site2/index.html`)

| Finding | Decision |
| --- | --- |
| Border accent on rounded element (`.tc`, 3px top border) | Kept. The red or blue top edge is how a card says which alliance a team is on, and the prep page is read at a glance between matches. Checked in screenshots at 16px radius: it follows the corner cleanly. |
| Overused font (Geist) | Kept. Body text is Geist for legibility at small sizes; the character comes from Big Shoulders Display in headings and numbers. |
| Broken image (`#h-photo`, `#s-photo`) | False positive: both get their `src` from script once a frame is picked. |
| Auto-scrolling marquee (`.ticker`) | Kept for the home page's results ticker. It stops for anyone with reduced motion turned on. |

## Phone layouts chosen (26 Nov)

The owner picked one option per area for phones; laptops keep the original layout (A) until those are decided.
`PHONE_PICK` in main.js holds the picks, and they apply at 640 px wide and below:

- Event prep matches: C (one match at a time, opening on the next one)
- Pick list: C (short rows that open; the table already stays on wider screens)
- Team page and report: C (one page, fold-out sections; the report link opens them all)
- Replay picker: B (team search and event list)
- Frame reader: C (folded behind one button)
- Event list: B (grouped into played and coming up)

options.js now always loads, since phones need it. The switcher button shows only with `?try=1` or an explicit choice,
and `?prep=a` (and so on) forces the original on a phone. Crossing the 640 px line re-renders event prep, the pick list
and the team page in place. The replay picker and frame reader are set when the page loads.
Checked at 390 px and 1360 px: phones get every pick, laptops get none, no script errors and no sideways scrolling.
Narrowing a laptop window swaps the team page to C and back.

## Layout options under trial (26 Nov)

Brief: show every area two or three ways so the owner can choose, cutting repeats and length, mostly on phones.
The current site is always option A. The others live in `site2/js/options.js`, which only loads when the address
has `?prep=b`, `?pick=c`, `?team=c`, `?rp=b`, `?read=c`, `?evpick=b` or `?try=1`. Nobody else sees them. A yellow
"Layout options" button switches between them, and `site2/options.html` shows them side by side with phone pictures.

- **main.js changes made for this:** the event page is split into `evHeader`, `evMatches`, `evPick` and `matchView`, the
  report into `reportParts` (one set of sections that every team-page layout uses), and the CSV export reads team
  order from `data-pick-n` so any pick-list layout can be exported. With no switch the output is byte-for-byte the
  same text as before (checked on 2360A's event, team and report pages).
- **Once options are chosen:** move the chosen code into main.js and its CSS into index.html, then delete
  options.js, options.html and `site2/options/`.
- **Scanner:** index.html shows the same findings as before, and options.html has only "Overused font (Geist)", kept for
  the same reason. The CSS injected by options.js isn't seen by the scanner. Its only accent border is the alliance
  colour on the left of `.who` rows in event prep B, used on purpose the same way as `.tc`.
- **Checks:** every option at 390 px and 1360 px: no script errors and no sideways scrolling. Prep C prints every match,
  not just the one on screen. No independent reviewer was used.

## Team page and report on phones (25 Nov)

Brief, from a friend testing on his phone: the deeper pages repeated the same things, some matches seemed to go
missing, and it wasn't clear which matches a report used.

- **Team page is the overview, the report is the detail.** The team page keeps official results, notes, a short
  scouting card (tags, up to three "watch for" lines, one button to the report) and one list of matches. The maps, tiles
  and summary sentences moved to the report, which no longer repeats the official results or the notes box.
- **One match list.** The 3D replay buttons and the YouTube rows were two lists of the same matches. Now each match is one
  row under its event heading, with side, partner, opponents, "3D replay" and "YouTube". It shows six and folds the rest
  behind "Show all N matches". Rows we couldn't use say why ("Couldn't tell which robot was…", "Too unclear to use").
- **Where the numbers come from.** Both pages show the same three counts (played this season, on video, used for
  scouting) and one sentence that accounts for every match left out: not filmed, on YouTube but not read yet, robot not
  identified, or too unclear. On the report this sits right under the team name, with the used matches folded into a
  `<details>` list grouped by event. Each report section says how many matches it is from.
- **Each sentence said once.** The summary list is gone; each sentence now opens the section it describes (Autonomous,
  Which Goals, What it carries, Driver control, The robot). The autonomous lead says how often Route A runs rather than
  restating the route, and the "keeps going back to" caption under the Goals was dropped because the sentence says it.
- **One number per stat.** Distance and time on the other side come from the report's own averages everywhere. The
  quals vs elims table was dropped; the summary already says whether the team plays differently in eliminations.
- **Mobile layout.** Official results rows stack into a four-figure grid. Match-by-match is a list of cards instead of a
  seven-column table. Route chips name the event when a team has more than one.
- **Sideways scrolling.** Tables in `.scroll` had no overflow rule, and a screen-reader label inside the event pick list
  escaped its box, which widened the whole page to about 860 px on a phone. `.scroll` now scrolls on its own and is
  positioned, and the page width stays at the screen width (checked at 390 px: scroll width 390).
- **Checks:** 390 px and 1360 px screenshots of 2360A, 1862A (two events), 2145Y (30 matches) and 4189R (no robot
  identified yet); the event prep page still renders; no script errors. Scanner rerun: the same four findings as the
  table above, nothing new. No independent reviewer was used.

## Added 22 Nov

- **Match plan picture** on each prep-page match: the four most-run autons on one field, your side bottom left. Colours are
  per team (gold you, green partner, pink and violet opponents) because two red or two blue lines would be hard to tell apart.
- **Pick list sort** as a row of text toggle buttons (pill shaped, pressed state filled), and a "With you" column with a
  small green or pink pill.
- **Your notes**: a rounded text box on reports and team pages, saved on the device only; a note shows as a soft gold strip
  on that team's prep-page card.
- **"From N matches on video"** under each card, so a read from one match isn't mistaken for a habit.
- **Match strip**: your matches as pill buttons in one horizontally scrolling row that sticks under the menu while the match
  cards are on screen and lets go after the last one. Results are a small green W or pink L; the next unplayed match is
  filled gold, the one place gold fills a control on this page. Jumps respect reduced motion.
- **Your mix** panel: a rounded panel of six sliders in a responsive grid, label left and its current word ("Off", "A
  little", "Some", "A lot") right, slider full width under them; gold accent to match the rest of the page. Words rather
  than numbers, because the weights only matter relative to each other.
- **Download the pick list** and **Copy my notes**: ghost buttons, text only, placed under the thing they act on.
- Scanner rerun on the rendered event page with the mix panel open: the same three findings as above, nothing new.
- **Mark picked**: a small text pill at the end of each pick-list row. A picked row dims, its number is struck through and
  it drops to the bottom, so the best teams left are always at the top during alliance selection. "Clear picks" is a
  plain underlined text button next to the one-line help, shown only when something is marked. Your own team has no
  button.
- **Print**: event pages and reports switch to a light sheet (white, dark text, light borders), with the menu, forms,
  sliders, strip and buttons hidden. The field drawings keep their dark background so the coloured routes stay visible.

## The Toggle fight on the site (6 Dec)

Brief: for 2360A's drive team and scouts, make the buzzer-time Toggle fight visible wherever they already look: a team's report, a replay, and each match in event prep. Same dark panels, gold accent and Big Shoulders numbers as the rest of the site; the new colour roles are fixed everywhere so they read the same on every page.

- Colour roles: gold = the other alliance's Toggles and trips to them (what you take); warm grey = your own Toggles; rose (#ef6b8a) = opponents coming for you; green/red only for "helps / costs" in the league charts. Red and blue stay reserved for alliances.
- Field drawings are always from the team's own side (own Toggles bottom and left), matching the existing auton maps.
- **Report → The Toggle fight**: role strip (locker / guard / raider / scorer per match), facts list, a field with trip paths whose thickness is trips per match, a raid timeline (one row per match, dot per trip, median line), and "Playing against it" tips written from thresholds in `fightTips`.
- **Replay → Toggles strip**: one bar per readable wall, white notches for steals, a list of steals that jumps the replay to 4 s before each one; on the 3D field the Toggle bar shows its current colour and its quadrant flashes in the new owner's colour for 1.6 s (off with reduced motion).
- **Event prep → Toggle plan**: sits beside the auton map (stacked under 1100 px). Risk line from `strategy.json` "risk", four steps, and a timing bar (Auton 15 / Score 75 / Raid 25 / Off 5, proportional to the 2:00 match).
- **How it's won** (new home section, `js/strategy.js`, loaded near the viewport): one authored animation (a late raid flips red's left Toggle, the three yellow halves change owner, the score swings), with a Replay button and a static end state under reduced motion; then the league charts and a "compare your team" panel.
- Scanner/verification: rendered at 1360 and 390 wide with Playwright (swiftshader) and checked by eye; `tests/site_check.py` passes. No new scanner run this round.
- Scanner (`detect.mjs`, 6 Dec): the contrast warnings pair screen text with print-only colours (the print stylesheet switches `:root` to light) and the static scan can't tell them apart; checked on screen, they don't occur. "Card inside card (figure)" is the raid timeline `figure` inside the report's Toggle fight card: it has no surface of its own, just a chart, so it stays. Ticker, Geist and the empty `<img>` findings were already dispositioned above.

## Last-seconds planner (How it's won), Dec 6
- Brief: a drive team sets up the field as it stands late in a match and sees which use of its free robots most often leaves it ahead. Inputs are laid out like the field from your driver station (their bottom Toggle on the far wall, their left on the right wall, Midfield in the middle) so nobody has to translate between a form and the field.
- Each quadrant card's border says who owns its Toggle: gold for yours, a lighter grey fill for theirs, dashed for neither. Not colour alone: the pressed button names it too.
- Plans are ranked by chance to be ahead, shown as a bar plus the number; the line under each gives the margin if everything works and on average, so a long shot with a big payoff reads differently from a safe small one. Percentages are capped at "99%+" and "<1%" because the model can't support certainty.
- The other alliance's best move if you don't answer sits in a red-tinted note under the plans, kept separate so it reads as a warning, not an option.
- Phones: the field cards stack in one column (their Toggles, Midfield, yours), since the three-way state switch doesn't fit in half a phone width.
- Scanner (detect.mjs on index.html): 30 findings, unchanged in kind. "Card inside card (figure)" is the quadrant cards inside the planner's panel: intentional, they're places on a field, not nested content panels. Low-contrast hits pair print colours (#fff, #111, #555) with screen backgrounds; the scanner reads both stylesheets at once. The rest were already recorded above.
- Verification: rendered at 1360 and 390 wide and checked by eye; site_check now clicks a Toggle state and confirms the plan list updates.

## Overnight additions, Dec 6 (second half)
- Planner: example setups as chips above the controls, so a first-time visitor sees useful answers in one tap. "Copy a link to this setup" puts the whole field in `?eg=` so a drive team can pass a setup around. Shared links open with the planner in view.
- Planner: the field column stays in view on laptops while the plans scroll. Gold on the field marks where your best plan acts and red where their best reply hits; a two-item legend sits under the field. Screen readers get one live line ("Best: …, ahead N% of the time") instead of the whole list being re-announced.
- Rules of thumb: six numbered rules in two columns, with a "Print for the drive team" button. It prints only the rules, black on white, in one column, on one page.
- How it's won: a row of jump links under the animated example. New charts reuse existing patterns: "Late steals stick" uses the risk-ladder bars in gold; "Midfield count" uses the buzzer rows with points-vs-rating on the right.
- Animated example: score changes float out of the score pills in green (+) or red (−) for 1.4 s. Off with reduced motion.
- Replay: Midfield count chip bottom-left of the stage, with the border taking the leader's colour in the Endgame. Compact (no ownership line) on phones so it doesn't cover the field. A gold-ruled line under the replay title says how the buzzer counted.
- Verification: each rendered at 1360 and 390 wide and checked by eye; the drive-team print checked as a PDF; site_check passes.
- Scanner pass after these: the gold glow on the planner's active cards was flagged as a "dark glow". Replaced with a solid inner border and a darker gold fill (red for their reply, plus an outline ring when both). Gold is now kept only for "your best plan acts"; a Toggle that shows your colour no longer gets a gold border, so the legend means one thing. 29 findings remain, all recorded above.

## Game plan tab, Dec 6
- Replaces How it's won, which Sagar found too big for the page. One job: given four teams, what should we do. Four labelled inputs in a row (two per row on phones) with team-number suggestions, plus a dropdown of your own matches, newest event first, so the usual case is one tap.
- Result: a title with the season-rating odds, the Toggle plan on the left (the same component as Event prep), opponent cards on the right with a red left edge and the partner card with gold, then the last-seconds rules in a collapsible box, then print and copy-link. Prints as one column with the form hidden.
- Scanner: 29 findings, the same set recorded earlier. Rendered at 1360 and 390 wide; site_check builds a plan and checks the page width.

## Game plan: the calls, Dec 6 afternoon
- "The calls" opens the plan because it answers the question Sagar asked first: go for their Toggle or not. Same row layout as "What to score where" (label left, verdict in bold then reasons), so the two read as one sheet. The count-at-0:45 checklist sits in a darker inset so it can be read on its own from the pit.
- "Speed check" tops the side column: a five-column table with numbers right-aligned and tabular, your row in gold and theirs in red, then one plain-language line. Stays inside the card at 390 wide.
- "Robots like yours" sits last in the side column: two lists of ways of playing with the margin against ratings (gold when 2+ better, red when 2+ worse), and a collapsed "New robot? Use its numbers" form. Teams not on video get the form open.
- Rendered at 1300 and 390 wide; the title drops to 28px on phones so four team numbers fit. Scanner: 29, the same set as before.

## Dec 18: calls wording
- The calls' verdicts now have three steps: go, close call (with the count to look for at 0:45), not worth it. The small print says the yellow counts are halves the camera can see, with a few more usually hidden inside Goals and Cups. No layout changes.

## Dec 19: when a team scores
- Report, "What it scores": a thin rounded strip split four ways (autonomous, first 45 s of driver, next 30 s, last 30 s), with a key underneath giving each share. One gold ramp from dim to full gold, so later in the match reads brighter, matching the site's gold-as-emphasis rule; autonomous is a neutral grey because it reads low on video (robots hide the Goals while they score), and the caption says so. Checked at 1280 px and 390 px; the key wraps to two lines on phones.
- The calls, "When to go": one extra sentence only when the opponents' late share is clearly high (28%+) or low (12% or less). No new row, so the sheet stays the same length.
- Scanner: still the same 29 findings as before; nothing new from these changes. Removed 272 dead selectors left from How it's won; full-page screenshots of the main views were identical before and after apart from the moving video.
- Replay "Pins scored" panel reuses the Toggle strip's card, row and jump-button styles so the two read as one timeline block. Dots are the only new mark: Pin colour fill, a thin ring in the bar colour so close dots stay apart, size 6 to 14 px by halves. Checked at 1280 and 390 px.

## Dec 19: views and laptop density
- One view per menu item instead of one long scroll: the first thing on screen is always the thing the menu item promised. Hero and replay are the home view.
- Event prep: one match open at a time (option C, decided for all screens). Pick list: numbers in columns (Auton, Pins, Trips) so rows are one line tall and comparable down the column; play style is a single tag.
- Laptop-height media query (≤950 px tall, wider than phones): section padding about half, h2 to 60 px max, event title 64 px, team number 120 px.
- Checked at 1366×768, 1440×900 and 390×844. Scanner (fresh install) reports 6 findings, all pre-existing patterns (two side borders, Geist font note, hero image, the ticker loop); none from these changes.

## Dec 19 evening
- Game plan leads with one card of six labelled lines (gold labels, 150 px label column, one line each); detail cards keep their decisions but hide the reasoning behind a pill "Show the numbers" in each card's title row. Print shows all of it.
- Pick list "Still there": a pill whose gold fill scales with the chance; under 3% it reads "Gone" in muted text so the column isn't a wall of 0%.
- Teams page: two-column list (team, name, rating, one play tag) under the search, one row per team, no cards.
- Scanner: same 6 pre-existing findings, nothing new.

## Dec 20: overnight critic rounds 31-64
- Home: the words show at once for returning visitors (intro plays once per browser), and on slow connections after 2.5 s. Headline now says it's a scouting tool. Menu turns solid as soon as you scroll; on phones the menu row fades at both ends.
- Phones, Game plan and Event prep: once something is showing, the form folds into one chip ("Change teams or match", "Change event or team") so the plan starts on the first screen. Laptops keep the form.
- Team page: "Open every section" chip under the summary; "Plan a match against" as a ghost button under the name; two new folds, "How its losses went" (one row per loss: result, what happened to its Toggles, a Watch button) and "Against 2360A". Printing opens the folds.
- Game plan side column: "Played before" card (same list style as the losses rows, green/red result words). Hidden in the one-page print.
- Pick list: notes and "Partners before" sit under the team name / in the "With you" cell as 12 px lines, no new columns.
- Replay: field height capped to the screen on laptops; on phones the broadcast corner is a third of the width, tap to enlarge.
- Fixed a style clash: a generic `.bar` progress style squashed the Read a frame view switch; now `span.bar`.
- Scanner: same 6 pre-existing findings, nothing new. Checked at 1280×800, 1366×768, 1440×900 and 390×844.

## Dec 20: rounds 65-106
- Pick list: "Shortlist" as a quiet outline pill beside "Mark picked"; on, it fills gold ("On your list") and the row gets a faint gold wash (table) or a gold left edge (phone rows). Phone rows keep only "Mark picked" in the summary; Shortlist moves into the opened row. Below 900 px the pick list is the phone's row list; 900-1180 px stacks the two pills.
- Team page: "Shortlist for <next event>" ghost button beside "Plan a match against"; filled gold when on.
- Replay: "Share this moment" chip in the play bar (text only, says "Link copied"); keyboard Space/arrows, named in the Play button's tooltip.
- Phone menu and match tabs fade at the scrolling edge.
- Loading and failure states are a single muted sentence where the content will go, never an empty card.
- Heading levels step down evenly under each page title (aria-level on h3/h4).
- Scanner: same 6 pre-existing findings. axe: no issues on team, plan, event, Teams pages.

## Dec 20: rounds 107-174
- Home: "At an event, in order" under the four tiles: a 30 px Big Shoulders heading and four numbered steps (gold numerals, thin top rule, muted text with one bold lead-in), 4 columns, 2 below 900 px, 1 on phones. Home only.
- Compare page (#compare-A-B…): a plain table, team numbers as 26 px Big Shoulders column heads with the name underneath, muted row labels; on phones it scrolls sideways with the row names sticky and a fade on the right. Reached from "Compare your shortlist side by side" (gold link above the pick list) or by typing "499R vs 355V" in Teams search.
- Event prep cards: "Add a note" / "Your note" as a gold text summary that opens the note box and quick-note pills in place.
- Ranking numbers on report bars read "beats 24%" (tiny muted "beats" over the number).
- Field team labels use a deeper red (#cf2a35) and blue (#2c62d4) behind white text for contrast; the field's own colours are unchanged.
- Replay field: always full width, height capped to the screen (min 240 px).
- Scanner: 5 findings, all older choices. axe: clean on the main pages at phone and laptop sizes.

## Dec 20 (evening): one flow, plus Labs
- Brief from Sagar: the best and most useful design, no feature overload, a strong core plus experimental features developed on the side, the app flowing as a whole. Don't dumb it down: impressive and practical.
- Main bar in match-day order: Event prep, Game plan, Teams, Replay, Labs. The home cards use the same order. The front page marks no tab as current.
- First visit: the hero's main button is "Get ready for your event", and right under it is "Which team are you?". Once set: "You're X. Next: <event>, <date>" with a link straight into Event prep.
- Labs holds the experimental tools, each with an "Experimental" pill and a plain line on what it's based on: Robots like yours (moved from Game plan, where a pointer stays), Title odds by partner (new), Auton clock (new), Read a frame (moved from the main bar). Each tool sits in a rounded panel; a row of chips at the top jumps between them.
- Phones: all five tabs fit from 360 px up (tighter chips; no fade mask when they fit). The auton clock's route grid scrolls inside its own box.
- Scanner: the same five findings as before (side-tab, border-accent-on-rounded, Geist, s-photo without src until shown, ticker marquee), all decided earlier. Nothing new.

## Dec 20, late: Robot Lab replaces "Robots like yours" in Labs

- First, a model check (tools/lab/model_check.py; results are in model_check.json). On 246 teams with 6+ tracked matches, what the video measures (speed, time between Goals, visits, autons, trips, parking) explains about 29% of season-rating differences on held-out teams. That's real, but small.
- Its weights mix cause and effect: parking in the Midfield and playing on their side look "bad" only because weaker teams do them more. So the tool never uses those weights.
- What it does instead: compares the robot with teams rated 5–20 points higher (or the top 15 if there aren't enough above it), on six measures: Pin points, Goal visits, points per visit, seconds between Goals, top speed, and time moving.
- Targets are the measures where you're below three quarters of that group, up to 3. Points are shown only where the arithmetic is direct (visits × points per visit). Speed and time moving get a plain explanation, no points.
- Strategy (Toggle trips, parking) stays in Game plan. The old analysis lives on under a "How robots like X's play" disclosure.
- Left out on purpose, to keep it simple: the "what do you struggle with" tap, CAD/Onshape, and the talk box.
- Later the same night, Robot Lab opens with "What decided your losses". For each loss on video it shows the points riding on the buzzer: own Toggles that ended in the other colour (20 points of margin per yellow half on them) and the Midfield count (the Center Goal's yellow). Then which would have won more of those losses: winning the buzzer, or the biggest robot target. The yellow counts come from the stack reader and are now kept per match in index.json (`bz.y`, tools/buzzer.py). Checked against official scores: margin rises about 0.84 points per point predicted, on 144 matches with 2+ quadrants read. Where a quadrant wasn't read it uses the team's usual count and says so. A 0-point score is called out as a likely DQ or dead robot, not counted as flippable.
- Track record ("How often it's right", front page, plus one line under the Game plan odds). The win odds are checked using ratings from before each event (official.json `pre`), across 3,236 played matches: said 53% → won 54%, 65 → 65, 75 → 70, 84 → 84, 93 → 93. Also shown: the Toggle-points check (84%, 144 matches), the 94/94 Toggle eye check, and the replay count.
- Checked but not shown, because it isn't good enough to claim: predicting a team's next auton from its most common route so far is right only 40% of the time (start spot 45%; 1,326 held-out predictions, 267 teams). The Auton clock now says plainly that teams change autons, so check every route.
- Noted: the odds that come with the official data (`p`) pick the winner 67.5% of the time against our 64.3% from pre-event ratings (Brier 0.212 vs 0.218). Worth looking into whether they can be used for scheduled matches.
- The buzzer points now show wherever a match is looked back on, not only in Robot Lab: one helper (`buzzPts`) feeds the Event prep recap for a played match ("That cost about 30 points; you lost by 21, so holding the buzzer would have won it", or for a win, whether the buzzer decided it), each loss on a team's scouting report, and Robot Lab. Held opponent Toggles and a won Midfield count as points your way.
- Looked into the odds in the official data (`p`): they get sharper later in an event (early quals 66%, late 68%) while pre-event ratings stay flat, so they look like live in-event odds, not hindsight. Our Game plan odds already use current season ratings, refreshed about every 20 minutes during an event, so they're live too. No switch.

## Dec 20, night: design pass (critique first, then fixes)

Owner said the UI could be better: design and efficiency. Judged the rendered pages at 390 px and 1360 px before changing anything. What was wrong, and what changed:

- **Plan lines were paragraphs.** The drive team reads the plan in the seconds before a match, but each line was 2–4 sentences at the same weight. Now every line puts the decision first in bold (Run your best routine, Watch your left Toggle, Into the Midfield at 0:05) with the reason under it in a quieter colour (`doWhy` in main.js). It splits at the first colon outside brackets, never a clock time, and otherwise after the first sentence. Same on Event prep and Game plan.
- **Cards inside cards on Event prep.** The match was a card holding the plan card and the Toggle plan card. The match is now an open section with a top rule, so the plan is the only box. On a phone that gives the text about 34 px more width, and the plan now starts inside the first screen.
- **Event prep on phones.** Removed the field-picture note above the match tabs (the same note sits beside the picture). Tighter top spacing. The result (Won 128–30) sits on the same line as the match name.
- **The track record was a second row of four same-size cards** (big number, small label) straight after the four feature cards. Now: a calibration chart (said vs won, dots sized by match count, a dashed line for right-on) beside a short list of the other three checks. The chart is the actual proof, not a stat tile.
- **Robot Lab.** Headings no longer uppercase, matching every other heading on the site. Targets are a divided list, not cards inside the Lab card. Text and the table are capped at 820 px so numbers sit near their labels. Each loss reads: match and result, then the verdict (gold when holding the buzzer would have won it), then the details in a quieter colour.
- **Team page on laptops.** Fold-out sections are one line each (title, summary, +), with less gap between them.
- **Game plan odds line** shortened to "Odds like these came true 70% of the time in 608 past matches." The range is in its tooltip.

Scanner: the same 5 known findings, no new ones. Site check passes, including the no-WebGL pass. No independent reviewer was used; this was judged from screenshots by the builder.

## Dec 20, late night: real game-piece shapes, and the Auton clock table

- **People said the 3D pieces didn't look like Override at all, and they were right.** Pins were drawn as traffic cones and Toggles as a black bar with two pegs. Rebuilt from the game manual's glossary and compared with real broadcast frames:
  - **Pin:** two eight-sided cones joined at a collar, 165 mm long, each half red, blue or yellow (red/blue, red/yellow, blue/yellow, yellow/yellow).
  - **Cup:** an open hourglass, 80 mm across the ends and 165 mm tall, one grey half and one clear half.
  - **Goals:** octagonal red, blue or black bases at the manual's heights (Center 223 mm, neutral 147 mm, Alliance 83 mm).
  - **Stacks:** alternate Pin, Cup, Pin. Each Pin's lower half sits in the Goal or the Cup below.
  - **Toggle:** a 656 mm triangular bar with red, blue and yellow faces, on top of the perimeter. It turns to show its owner, and the replay now turns it to match the colour read from video. Unknown is grey.
  - Robots carry a Pin instead of a cone. The stacks and loose pieces are still placed for looks, not read from each match.
- **Auton clock table:** rounded squares with gaps instead of a ruled grid, three colours (likely collision or same start, close, clear) with a key, column and row labels that say whose routes they are and how often each route ran, and the chosen pair outlined in gold. "Same start" replaces the time in the square, rather than adding a third line.
- **Replay stacks now come from the match.** The replay field starts with empty Goals (`stacks: false`). Every Pin half read at a Goal (the placement events) is added as the match plays, two halves to a Pin (bottom, top), with a Cup between Pins, capped at 7 Pins. The still-frame fields (front page, Read a frame) keep the decorative stacks. Loose pieces on the tiles are still for looks.
- **Replay Toggles came in late.** The camera's readings of a wall only settle once robots move away from it, so on their own they could show a change seconds after it happened, and walls the camera never read steadily stayed grey even when it saw a robot flip them. Checked: 4% of the flips it saw had the Toggle colour change more than 10 s later; 161 never showed; 271 were on walls with no steady readings at all. On a checked example (Cornfield SF 2-1), the broadcast stills show the flip at 1:03 and the data says 1:02.5, so the timing itself is right; the lag was in how the readings are shown. Now the seen flips go into each wall's colour timeline: the colour changes at the flip, readings that only confirm it are dropped, and flip-only walls show their flips. A first reading in the wall's own alliance colour, with no flip before it, is shown from the end of autonomous however late the camera first got a clear look (only that alliance can reach it then).
- **Video with data** (the old "Real video" button). The YouTube video replaces the 3D view, and the data rides on top of it: a tag over each tracked robot (placed with the same broadcast camera the corner picture uses), each Toggle's owner, the Midfield count, a "Toggled" flag on the robot that flips one, and a banner when a Toggle is stolen. Everything follows the video's own clock through YouTube's player API, so pausing or scrubbing the video moves the data with it. Until the API answers, the clock is estimated from the start time. The 3D replay stays as it was, one tap away ("Back to 3D"). Clock offset: stills.abs − stills.t0 when known, else the old s0 + 3.
- **Video with data everywhere a match is watched**, not only on the replay: every Watch button (steals, autons, losses, the Event prep recap, Robot Lab) now opens the real video with the data on top when the match has a YouTube video. Match lists show "Video with data" next to "3D replay" (the plain YouTube link stays only where there's no replay). The choice sticks: switch back to 3D once and Watch buttons open 3D from then on (`vv-rpmode` in localStorage).

## Dec 23: overlay check, real auton collision check

- **Video with data lines up.** Checked by putting the broadcast stills (same moments) under the overlay in two Signature matches, at 4 + 2 moments from auton to late driver: every robot tag sits just above its robot. The YouTube player API was faked in the test so the clock could be set exactly; the real video can't play in the test browser.
- **The plan's auton line now says how close the partner autons actually get**, using the same tracked routes as the Auton clock, instead of "both go to the same Goal, check they won't collide". E.g. "2360A's and 2360C's usual autons come within 0.1 m of each other 12.0 s in: a likely collision." When the usual pair collides, it names a clear pair from routes each team has run at least twice, or says none exists. Falls back to the old Goal-overlap wording when a team's routes aren't tracked. Shows everywhere `autonClash` is used: Game plan, Event prep match plans and partner cards.
- **Video with data on phones.** The phone stage is square, so the 16:9 video leaves black space above and below it. The Toggle/Midfield strip now sits in the space below the video, and the steal banner in the space above, instead of covering a quarter of the picture. On laptops (no spare space) they stay in the video's top corner.
- **The replay's own controls work the video.** In video mode the scrubber, the Toggle timeline and the steal "jump" buttons now seek the YouTube video (the data follows its clock). Play, speed and "Where they drove" are hidden there, since YouTube has its own play button and the trails don't show on the video.
- **Slow-wifi check (1.6 Mbit/s, phone, cold cache, live site):** front page 0.5 s to the start button, Event prep 5.4 s, Game plan 4.6 s, team page 4.6 s, Labs 4.4 s (was 8.4 s). Labs had been pulling in the 3D library and Read a frame's photos at once; Read a frame now loads when it's nearly on screen, and the 3D warm-up on other pages waits for the page's own per-team files. Event prep is about 0.8 s slower than on Dec 20 because official.json and reports_lite.json grew with December's events (each ~215 KB gzipped, loaded in parallel). Splitting official.json per event would save at most ~90 KB on Event prep, but pick list, "met before", loss counts and the track record read every event, so it isn't worth the risk now.
- **Pick list "Fits with you"** uses the same route check when both teams' routes are loaded: a team is marked "Autons collide" or "Same start spot" only when the usual pair clashes and no other pair of routes each has run twice stays clear; otherwise it falls back to the old Goal/start-tile comparison. At Cornfield this flags 6 teams for 2360A (e.g. 2360C, 2827S, 3695A collide; 499R, 355V, 355P share the start spot). A softer "fits if one of you runs another route" was tried and dropped: it applied to almost every team, which made it noise.
