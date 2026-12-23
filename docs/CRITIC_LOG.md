# Critic loop (Dec 20 overnight run)

Goal, to check against every 10 rounds: help 2360A win more matches and pick better partners, with scouting a busy
student can actually use at an event, and that never shows something wrong as if it were known.

Critics (each round, one of them tries a real task on the live build):
1. Rookie driver at a first event: doesn't know the jargon, has 5 minutes before a match.
2. Strategist: wants the real numbers, and the reasons behind each call.
3. Coach: judges whether it's trustworthy and whether it teaches good habits.
4. Phone user between matches: one hand, bad wifi, needs the next match fast.
5. Captain at alliance selection: three minutes to decide who to pick.
6. Skeptic: hunts for anything shown as known that isn't, and for features that are hidden or easy to miss.

Each round: task → worst problem found → fix → site check → commit → deploy. Small wins count.

## Rounds
1. Skeptic, replay. Unread Toggles were drawn like unset ones (most replays have no reading for most walls), and a
   wall's first reading 20 s into driver control left it looking unset through autonomous. Now: unknown Toggles are
   grey with a note under the Toggle strip; a first reading within 15 s of driver control starting (no flip seen
   before it) is shown from the end of autonomous.
2. Strategist + rookie, Game plan. The same calls appeared up to three times (plan card, The calls, Toggle plan
   steps, last-seconds rules) and each call row was a paragraph. Each row now keeps its verdict and one sentence;
   the rest is behind "Show the numbers" (also on the Toggle plan). The general last-seconds rules start closed and
   say they're the same for every match. Laptop page 4,289 → 3,351 px, 2,441 → 1,868 visible words.
3. Skeptic (hidden features). Nothing on the front page said Game plan, Event prep or the pick list exist, or when to
   use them; the main button went to the frame reader. Added a "what to use when" row under the ticker (Before a
   match → Game plan, The night before → Event prep, Alliance selection → Pick list, Any team → Scouting report);
   the Pick list tile lands on the pick list itself. Main button is now "Plan a match".
4. Phone user, Event prep. A match showed the long Toggle plan steps (a full phone screen) but not the six-line
   plan, which lived only on the Game plan page. Each match in Event prep now leads with the same six-line plan and a
   link to the full Game plan; the Toggle plan steps fold behind "Show the numbers". Seeing them side by side showed a
   contradiction: the Toggle plan sent a robot for their Toggle while The calls said it wasn't worth the trip. The
   Toggle plan now uses the same yellow-halves test (not worth it → says so; close call → "if you count N or more").
5. Captain, pick list. Sorting by "Still there" put the weakest teams first (nobody picks them, so they're always
   there). Now "Best still there" ranks by rating times the chance it's still available, and the forecast line names
   the three best bets still likely there (e.g. 499R 85%, 355V 84%, 99371F 90% for 2360S at Great Lakes #1).
6. Coach, scouting report. Trust is good (every section says how many matches it's from, with clips to check), but the
   report opened with the big "Look up who you play next" header, and "Official results" was a heading inside a
   section with the same name. The header now hides once a team is showing (search box stays), the inner repeat is
   gone, and on phones the team name no longer lands under the two-row top bar (landing offset now follows the bar).
7. Rookie, Event prep before an event: honest and clear (3 of 32 teams scouted, says why, lists the rest). No change.
8. Skeptic, replay headline. "At the buzzer, as far as the camera can tell: Blue won 100–52" credited the official
   score to the camera. Now: "Blue won 100–52 (official result). At the buzzer, as far as the camera can tell: ...".
9. Visual pass (design skill checklist), replay picker. Observed: each match card had a 64 px thumbnail floating over a
   block of text, reading as broken images. Thumbnails now fill the card at 16:9 with rounded corners.
10. Phone user on bad wifi. The saved copy was only used when the network failed outright; a crawling connection
    still made the page wait (22.7 s to ready with 10 s latency). Now a saved copy shows after 3.5 s with no answer
    and the fresh one is saved for next time: 2.7 s on the same slow connection, 2.6 s fully offline (tested locally
    with the service worker on).

Goal check after 10 rounds: still on target. Rounds went to trust (unknown Toggles, official vs camera), to getting
the plan in front of people where they are (front page, Event prep), and to event-day conditions. Open list, most
valuable first: Toggle reading covers few walls (data, heavy); the Teams search page is quiet for teams not at
your next event; phone Event prep header takes a full screen before the first match; replay before it loads shows
an empty clock pill.
11. Phone user, Event prep and Game plan headers. About 700 px of intro, form, title and a print button came before
    the first match. On phones, once an event or plan is showing, the intro paragraph and the print button hide and
    the page title shrinks; the match tabs are now on the first screen (658 px down). The phone's row of page links
    also scrolls so the current page is visible (Event prep was cut off at the right edge).
12. Skeptic, Read a frame with your own screenshot: works (4 robots, field lined up, 9.5 s in a headless browser).
    Robots whose alliance colour wasn't read said "Robot 1" twice; the label now says the colour wasn't read.
13. Skeptic, root cause of round 1. Built a new Toggle reader (bar finder) and re-read 188 matches; far-wall Toggle
    colours now on 245 replays (was 134), near wall 209 (was 112), Great Lakes on all four walls. Details in LOG.md.
14. Phone user, front page: the example replay said no Toggle was readable. My rerun had wiped walls on 30 matches
    whose rebuilt perception files are thinner. Restored, and the pipeline now keeps walls a rerun can't read.
15. Phone user, replay: an empty clock pill showed before the match loaded; now hidden until it has a time.
16. Captain on a phone, pick list: nine sort buttons took four rows; now one scrolling row that fades at the edge
    to show there's more. The forecast line no longer mentions a "column" phones don't have.
17. Rookie, Event prep for Cornfield Clash Winter (2360A's next event): solid; 2360A is top-rated there. A team with
    no skills runs showed "0" as its best skills score; now "–".
18. Skeptic, data use: the event-day refresh fired for any "live" event, and the IPSD League has been "live" since
    October, so Event prep would re-download results every 4 minutes for months. Now only for the event on screen,
    within two days of its date.
19. Skeptic, hero and Read a frame 3D views: Toggles were drawn as unset yellow though single frames aren't read for
    Toggles; now grey (unknown), same as the replay.
21. Coach, printing a plan for the drive team: 7 pages, with dark-theme greys and golds printing faint on white. Now
    "Print the one-page plan": the six-line plan, the autons picture, the speed check and compact team cards, in dark
    ink, on one Letter page (checked on four matchups, including one with too little video for the scoring card).
22. Coach, printing Event prep: 25 pages for 10 matches, and the pick list printed only its top 12. Now each match is
    one page (its six-line plan, autons picture, teams; the long Toggle plan stays on screen), the pick list starts on
    its own page and prints every team: 13 pages for 2360S at Great Lakes #1.
23. Coach, printing a scouting report: readable; long sections no longer jump whole to the next page (8 → 7 pages for
    8995H). Left as is otherwise; reports are mostly read on screen.
24. Accessibility (axe): one critical (Event prep's event picker had a hidden label), no main landmark, no top
    heading off the front page, an empty table header. Fixed: visually-hidden labels, a <main> around the pages
    (view CSS follows it), the section title or team name marked as the page heading, "Team" in the speed table
    header. Left: heading-order notes (h3 under the page title), moderate.
25. Keyboard: focus outlines already present. No change.
26. Phone on slow wifi, load size: live site ready in 4.0 s. reports.json carried seven per-match working fields the
    site never reads; dropped (5.3 → 4.6 MB raw, about 730 KB gzipped), also in scout_report.py.
27. Coach, IPSD League page: the screen-reader labels from round 24 showed on screen ("Event", "Your team"): the
    hiding rule had landed inside the print styles. Moved; the site check now fails if such a label shows.
28. Tablet widths: at 768 px every menu link wrapped onto two lines. Links stay on one line, tighter below 960 px,
    and the duplicate "Look up a team" button hides below 900 px (the Teams link does the same).
29. Tablet, Event prep: three team cards per row were too narrow at 768 px; two per row between 641 and 900 px.
30. Phone user, Game plan: the "Choose a match" box ran past the screen edge (a long match name set its width) and was
    cut off. Fixed; a sweep of eight pages at 390 px finds nothing else running off the screen.

Goal check after 30 rounds: still on target. Since round 20: the Toggle reader rebuilt and 188 matches re-read
(the biggest accuracy gain of the night), printing made usable for drive teams and coaches, accessibility and
tablet/phone layout fixes. Open: Signature Toggle re-read (needs the user to double-click Re-read Toggles.command on
the Mac), team_stats.json still loads up front (2.8 MB raw).
31. Skeptic, first look at the home page: the headline and buttons stayed hidden until about 1.3 MB of data had
    downloaded and the 4-second intro had played, so on bad event wifi the page was an empty field with no words.
    Now the intro plays once per browser; returning visitors (and anyone whose page hasn't started the intro within
    2.5 s) see the words straight away. The hero picture loads from the HTML instead of waiting on the scripts.
    The "Replay intro" chip sat on top of the phone menu row; hidden on phones.
32. Captain at alliance selection, phone: the desktop pick list says "Gone" for teams almost sure to be taken
    before you choose, but the phone list dropped that and showed nothing, so 2360A looked like a live option.
    Phone rows now say "Likely gone".
33. Rookie on Read a frame, laptop: the Broadcast / Rebuilt in 3D switch was squashed to a 10 px sliver because a
    progress-bar style (".bar") also matched the frame's control bar. Scoped the progress bar style to its own
    element; the switch is whole again, with a site check guard. Also the top menu stayed see-through on every page
    but the home page, so text scrolled under it; it's solid now.
34. Strategist on a team page, laptop: all seven sections start closed, which keeps the page short but makes it easy
    to never open the Toggle fight or the robot section (the user's worry about people missing things). Added an
    "Open every section" button under the summary that flips to "Close every section", and stays right if sections
    are opened one by one.
35. Coach scouting the next opponent: the only "Plan a match against them" link sat inside the folded Toggle
    fight section, so from a team page there was no visible way to turn scouting into a plan. It's now a button
    under the team's name (not shown on your own team), and it updates the address so Back returns to the team.
36. Phone user, Event prep before the schedule is out: reads well; auton drawings fill in as you scroll. No change.
37. Rookie scrolling the home page: the menu stayed see-through until the big field had almost left the screen, so
    the field's caption ran through the logo. The menu now turns solid as soon as you scroll.
38. Driver looking for their own matches on the Replay page: the cards gave match, teams and event but not how it
    went, so finding "the one we lost" meant opening each. Every card now shows the official score; with a team
    typed it reads from that team's side ("Won 58–20", "Lost 0–38").
39. Laptop user (1366x768) watching a replay: the 16:9 field plus the play bar was taller than the screen, so you
    couldn't see the field and the Pause button / timeline together. The field's height is now capped to the
    screen, so both fit on common laptop sizes.
40. New user on the Teams page: each team had a bare number (56, 48...) with nothing saying what it is. The line
    above now says it's the season rating.

Goal check after 40 rounds: on target. Rounds 31-40 were mostly about not hiding things (the user's worry): words on
the home page right away, "Likely gone" on the phone pick list, open every section, a visible plan-against button,
scores on replay cards, plus fit-and-finish bugs a real user would hit (clipped view switch, see-through menu, replay
taller than a laptop). Nothing shown as known that isn't. Next: Game plan page on laptop (long), Event prep with a
schedule on laptop, keyboard use.
41. Keyboard user: tabbing through Game plan reaches every control in order and each one shows a focus ring. No change.
42. Skeptic on "Robots like yours": it said one way of playing "did best" and another "did worst", then added that
    gaps under about 29 points could be luck, when the gap itself was 12. Now it only calls a best way when the gap
    beats the luck margin (worked out properly now, about 20 points here); otherwise it says it's a hint, not a rule.
43. Skeptic on team habits: "Rarely takes a lost Toggle back (1 of 3)" and "Loses its own Toggles at the buzzer (2 of
    5)" stated habits from three to five sightings. Under six, the lines now say what happened and that it's only a
    few times, and the one-line plan stops leaning on the habit ("go right away" / "go late") until there are six.
44. Skeptic on "Teams to know": 2360X got "Hardly ever crosses to your side" and "Goes for yellows" from one match on
    video. Habit lines from one or two matches now say so: "(from its one match on video)".
45. Captain at alliance selection: the forecast's "best bets still likely there" for 2360S were all teams whose
    autons clash with 2360S's (same start tile or same Goals), which you only learned by reading across to the
    "With you" column. Each best bet now says so, and if none fits, the line adds the best likely-available team
    whose auton does fit (2827B, 94%).
46. Phone user in the pits opening Event prep: the event picker, team box and button filled the first screen, so the
    plan for the next match started below the fold every time. Once an event is loaded on a phone, the form folds
    into a "Change event or team" button and the first match's plan starts on the first screen.
47. Phone user on Game plan: same problem as Event prep, the four team boxes and match picker pushed the plan off the
    first screen. Same fix: "Change teams or match". Also caught that round 46's "hide on wide screens" rule had
    landed inside a phone-only block, so laptops showed a stray button for a few minutes; fixed, with a site check.
48. Scout in the stands taking notes on a phone: typing a note per team between matches is slow. Added quick-note
    buttons under every notes box (fast drive, good intake, auton missed, broke down...) that add to the note; they
    end up in the pick list and the copied notes like typed text. Also "#team-" with no number now opens the
    Teams page instead of "No video names  yet".
49. Captain at alliance selection: notes taken on team pages during the day never showed on the pick list, the one
    place they matter most (only in the CSV). The laptop pick list now shows each team's note under its name, and
    the phone list marks rows with "your note" and shows it when the row is opened.
50. Coach scouting an opponent ("how do teams beat them?") and reviewing our own losses: nothing on the site lined up
    a team's losses with what happened at the buzzer. New "How its losses went" section on every team page: each
    loss on video with the score, which of its Toggles ended in the other colour and when it was taken, whether it
    lost the Midfield count, and a button that jumps the replay to just before the steal. The summary compares
    losses with wins (2360A: a Toggle went over in 3 of 4 losses but 1 of 15 wins) and only draws a conclusion with
    3+ losses. Backed by a small buzzer summary per replay in index.json (tools/buzzer.py, +5 KB gzipped).

Goal check after 50 rounds: on target, and this round is the most direct "win more matches" feature of the night:
it tells you how a specific opponent loses. Open: printing of the new section (prints with the team page), keep
checking claims for small samples.
51. Coach jumping from a team page into a replay: every "Watch" button switched to the replay but left the address
    on the team, so the phone's Back button skipped right past the team page. Watch buttons now add a history step,
    so Back returns to the team (or Event prep, or Game plan) you came from.
52. Phone user watching a replay: the broadcast corner took almost half the field's width and sat over robots near
    the bottom right. On phones it's now a third of the width; tap it to see it big, tap again to shrink.
53. Coach printing a team page for the drive team: the sections start closed, so the printout was the summary and
    seven closed headings. Printing now opens every section except the long match list (and puts them back after),
    and leaves out the on-screen buttons.
54. Driver reading the Game plan before a match: the new "how its losses went" finding only lived on team pages.
    Opponent cards in the plan now add one line when there's a clear pattern from 3+ losses, e.g. "One of its own
    Toggles ended in the other colour in 3 of its 4 losses on video, but only 1 of its 15 wins, so make it defend
    its Toggles."
55. Skeptic on round 54: is "a Toggle went over in its losses" special to that team, or true of everyone? Worked it
    out across every replay: losing alliances ended with one of their own Toggles in the other colour 54% of the time,
    winners 25% (690 alliance-matches with Toggles read). Losing the Midfield count barely differs (25% vs 22%), so the
    plan no longer suggests "win the Midfield" from a team's losses. The team section now quotes the league numbers.
    Strategy doc updated to match (rev 103): new summary bullet with the 54% / 25% loser-winner Toggle numbers.
56. Someone from another team landing on the home page: the headline sold the vision tech ("Every robot on the field,
    read straight from the stream") and never said this is a scouting tool. Now "Override scouting, read straight
    from the stream", with a line saying what you get (how each team plays, a plan for your next match, who to
    pick). Page title and description match.
57. Rookie driver reading the plan card: "their right Toggle (over their left quadrant)" reads like a contradiction.
    Now "their right Toggle as you see it (it decides their own left quadrant)". The home page's scouting report tile
    also mentions how its losses went.
58. Event prep, match by match: opponent cards now carry the same "how its losses went" line as the Game plan when a
    pattern holds (3+ losses).
59. Phone user: the five-page menu doesn't fit a phone, and the cut-off edge looked like a layout bug rather than
    "there's more". Both ends now fade out, the usual sign a row scrolls.
60. Skeptic on the speed check ("8995H is about 0.8 ft/s faster"): top speeds spread about 1.25 ft/s across the 461
    tracked teams, and the call needs a 0.6 ft/s gap, so it's not reading noise as a difference. No change.

Goal check after 60 rounds: on target. 51-60 built the "how its losses went" thread end to end (buzzer summaries,
team section, league baseline 54% vs 25%, plan and Event prep lines, strategy doc rev 103) and kept trimming
first-screen clutter on phones. Next: a last pass on what a returning user sees first on each page, DESIGN.md notes.
61. Driver planning a match against teams we've met: nothing on the Game plan said "we've played them before, and
    here's how it went". New "Played before" card beside the plan: every official match where your team met either
    opponent, newest first, with your partner then, the result, your record against them, and a Watch button when
    the match is on video. Left off the one-page print to keep it one page.
62. Event prep, match by match: each match now shows "Other meetings" with these opponents (that match itself left
    out), the same list as the Game plan's "Played before".
63. Coach on an opponent's team page: "have we played them?" meant going to Game plan. Team pages (other than your
    own) now have an "Against 2360A" section with your record against them and each meeting, with replays.
64. Captain at alliance selection: you've already played alongside some of these teams, and how that went is a real
    signal. The pick list's "With you" column now adds "Partners before: 3–1" from every official match, on the
    phone list too.
65. A member of another team using the site: Game plan remembered their team, but Event prep always started on
    2360A. Event prep now starts on the remembered team too, and remembers what you type there.
66. Driver picking a match on Game plan at an event: the match list mixes upcoming and played matches in one run.
    It's now in two groups, "Coming up" first, then "Played".
67. Data: re-checked the official results from the stats site (all 30 events). Nothing new since Dec 19, so only the
    "Results checked" time moved. The Pages workflow already refreshes these on its own every 20 minutes around
    events.
68. Reading the calls aloud: "about 1 yellow halves there". Singular when the count rounds to 1, in the three places
    that count yellow halves.
69. Coach wants to show the drive team the exact moment a Toggle got stolen: there was no way to link to a replay,
    let alone a moment in it. New "Share this moment" button under the replay copies a link
    (#watch=<match>&t=<seconds>) that opens that match at that second; the page jumps straight to the field.
70. Phone check of the replay controls with the new share button: they wrap into three tidy rows. No change.

Goal check after 70 rounds: on target. 61-70 added history to the decisions: "Played before" in Game plan and Event
prep, "Against 2360A" on team pages, "Partners before" on the pick list, plus shareable replay moments and data
re-checked. Still nothing shown as known that isn't (records are official results; Toggle lines say "as far as the
camera can tell" or give counts).
71. Event prep before the schedule: the "Teams to know" cards now say how you've done with and against each team
    ("Partnered with 2360A: 3–1 · 2360A against it: 0–1"), from official results.
72. Phone on bad event wifi: every page waited for team_stats.json (2.8 MB, 355 KB gzipped) before drawing anything.
    It now loads in the background: the home page, replay, Teams list and Read a frame don't wait for it; team,
    event and plan pages say "Loading the scouting data…" until it lands, then draw, instead of drawing with gaps
    (a first try redrew in place and briefly said "No scouting for 2360A yet", which is the kind of wrong negative
    the site must not show, so it waits instead). The Event prep page drawn at load is redrawn once the data is in.
73. Ran the site check against the live site after round 72's deploy: passes on phone and laptop.
74. Same idea for reports.json (4.6 MB, 700 KB gzipped): the home page's 3D field, the replay viewer and Read a frame
    no longer wait for it. Pages that need it (Teams list, team, event, plan) show "Loading the scouting data…"
    until both big files are in, then draw. Tested with both files held back 4 s: no page drew an empty or wrong
    scouting state.
75. Live site check after round 74's deploy: passes.
76. Team page for a team with no video (321R): "No scouting for 321R yet" read like a site gap. It now says none of
    its matches are on video, points to the official results below and suggests your own notes.
77. Rookie reading a team summary: "Scorer in 5 of 5" uses a role name the site never explains. The chip now says
    what it means ("Scorer in 5 of 5: stayed home and scored"; likewise Locker, Guard, Raider).
    (Also checked: the clips still on the Mac (Cornfield Clash and Great Lakes) were all re-read with the new Toggle
    reader already; the remaining ~900 Signature matches still need the download the Mac's own Terminal can do.)
78. Text sweep across 11 pages with every section open, looking for "1 matches", "undefined", "NaN", doubled spaces
    and empty brackets: one hit, "Usually a guard (1 of 1 matches)" for a team seen once, now "A guard in the one
    match seen".
79. Same sweep over 40 random team reports: "kept its own Toggles 0 of 1 times" and "about 1 halves" on the
    Watch-it-score buttons. Both read right now.
80. Goal check after 80 rounds: on target. 71-80: history on "Teams to know", both big data files load in the
    background (pages that need them wait and say so instead of drawing gaps), live-site checks after deploys, role
    names explained, and text sweeps over 50 pages for broken grammar or empty values. Next: phone sweep of Event
    prep and pick list text; look for any place a team with little data gets a confident line.
81. Skeptic on Game plan opponent tips: a team tracked in one match got "Comes for your Toggles: 2.0 trips a match",
    stated as a habit. Tips from one or two tracked matches now end with "(From its one tracked match.)" or "(From
    just 2 tracked matches.)", matching the watch-for lines.
82. Follow-up on round 74: the event-day refresh could redraw a page before the scouting data had loaded (if the
    tab came back into view in the first seconds). It now waits for the data too.
83. Print check after the new lines: the one-page Game plan still prints on one page. Event prep for 2360S at Great
    Lakes #1 had grown to 20 pages (each match spilling its team cards onto a second page). Printing now leaves out
    the cards' links, source line and tags and uses smaller text and field pictures: 16 pages, each match on its
    own page except the first, which shares a page with the event header.
84. Captain the night before alliance selection: there was no way to mark "these are the teams we want", only
    "picked". New "Shortlist" button on every pick-list row: shortlisted teams stay at the top (gold edge) above the
    rest of the available teams, whatever the sort, and are saved per event on that device. On phones the button
    sits inside the opened row so the row stays one clean line.
85. Captain with a shortlist: the forecast line now starts with each shortlisted team's chance of still being there
    when you choose ("Your shortlist: 2360C (51% there), 2360A (likely gone)").
86. The pick list's spreadsheet download now has a Shortlist column next to Picked.
87. Tablet or small laptop window (641-900 px) at alliance selection: the full pick-list table needs about 1,000 px,
    so the Shortlist / Mark picked buttons sat off the right edge in a sideways scroll nobody would find. Below
    900 px the pick list now uses the phone's row list; 900-1180 px stacks the two buttons to fit. Rotating a tablet
    swaps the layout in place.
88. Live site check after the pick-list changes: passes.
89. Scout sharing notes with the captain: "Copy my notes for this event" now starts with the shortlist, and shows
    up once you have a shortlist even before any notes.
90. Phone scout: Event prep hid its whole button row on phones, so "Copy my notes for this event" (the way a scout
    hands notes to the captain) was laptop-only. Phones now show it; Print stays laptop-only.

Goal check after 90 rounds: on target. 81-90 were about picking partners: a Shortlist that stays on top and feeds
the forecast and the copied notes, a row-list pick list below 900 px, and more small-sample honesty in the plan
tips. Print checks keep the one-page plan on one page.
91. Someone whose team isn't at any of our events: Teams and Event prep opened on a November event that's long over,
    titled as if it were next. They now open on the next event coming up.
92. Offline on a first visit (no saved copy yet): the scouting file failing to load would have drawn every team as
    "no scouting". Pages now say the data couldn't load and to reload.
93. Home page Pick list tile mentions the shortlist.
94. Hero button "Watch it read a match" (unclear what "it" is) is now "Watch a match rebuilt" and goes to the full replay rather than the one-frame reader.
95. Coach reviewing a replay on a laptop: Space now plays or pauses and the arrow keys step 5 seconds, while the replay is on screen and you're not typing.
96. Skeptic on "How its losses went": "4 losses on video" hid that 2360A has 7 official losses, so the section is a
    sample. The heading now reads "4 losses on video of 7 official". The replay Play button's tooltip names the
    keyboard keys.
97. Game plan with the same team typed twice ("2360A & 2360A vs...") built a nonsense plan. It now asks for four different teams.
98. Event prep for a finished event with a team that wasn't there said "before the schedule comes out"; that part now only shows before a schedule exists.
99. Pipeline: tools/finalize.py now runs the buzzer summaries after it merges the replay index, so new replays get "How its losses went" data without a manual step.
100. Goal check after 100 rounds, the big one. Measured against "help 2360A win more matches and pick better
     partners, with usable scouting that never shows unknowns as known":
     - Win more matches: the plan card per match, the Toggle reader rebuild (most matches now have read Toggles),
       "how its losses went" per opponent with the 54%/25% league baseline, played-before history, shareable replay
       moments for the drive team.
     - Pick better partners: alliance forecast with auton-clash flags and the best fitting pick, Shortlist,
       partners-before records, notes on the pick list, a row list that works on tablets.
     - Usable: words on the home page at once, both big files load in the background, phone forms fold away, every
       section can be opened at once, prints fixed.
     - Honest: small samples say so (one/two matches, under six sightings), "Robots like yours" only calls a winner
       past the luck margin, loading/failed states never draw "no scouting".
     Nothing has drifted from the goal. Rounds 101+ keep the same loop.
101. Scout browsing team pages before an event: a "Shortlist for Cornfield Clash Winter" button now sits next to "Plan a match against" on any team going to your next event, feeding the same shortlist as the pick list.
102. Teams page list for your next event marks shortlisted teams ("on your shortlist").
103. Accessibility scan (axe) on team, event, plan, replay and Teams pages after the night's additions: no new problems; only the known heading-order note, and a contrast flag that didn't repeat on re-runs (caught mid-animation).
104. Screen-reader outline: page headings jumped from level 1 to 3. Headings under each page's title now step down one level at a time; axe shows no issues on Teams, Game plan, Event prep or a team page.
105. Phone Event prep: the row of match tabs scrolls sideways but looked cut off; it now fades at the right edge like the menu. (Picking a tab already scrolls it into view.)
106. Big screen (1920 px): pages hold up; the home page's "Replay intro" chip floated out at the window edge instead of lining up with the menu. Aligned to the page edge now.
107. "Plan a match against X" now jumps straight to the full plan when your team has a scheduled match against X coming up (partner and the other opponent filled in); otherwise it fills what it can as before.
108. Pit crew during an event: the next match's header now says how many qualification matches are left before it ("2 matches before this one", "Up next"), once results have started coming in. Tested by replaying Great Lakes #1 as if it were live from Qual 20.
109. Phone Event prep on event day (simulated): the event header took a third of the screen. Its facts now sit on two short lines under a smaller title, so the next match's plan starts higher.
110. Goal check after 110 rounds: on target. 101-110 polished event-day use (matches-before-yours, compact phone
     header, plan-against jumping to your scheduled match, shortlist from team pages), accessibility (heading
     levels, axe clean), and wide-screen alignment. The forecast's "from the final rankings / current rankings"
     wording follows the event's status, checked on a simulated live event.
111. Phone user on mobile data: the frame reader's own-screenshot mode downloads about 25 MB (two models plus the runtime, compressed); the phone teaser now says so before you tap.
112. iPhone engine check: installed WebKit and loaded home, a team page, Event prep, Game plan and Teams at phone size. All draw, no script errors.
113. Phone opening a shared replay link: the clock and view switch landed under the two-row phone menu. The jump now allows for the menu's real height.
114. Every Watch button (team pages, Event prep, losses, played-before) scrolled to the replay section's heading, leaving the field below the match picker on phones. They now bring the field itself into view, like shared links.
115. Phone, Replay page: tapping a match in the picker loaded it into a field that was off screen below, so nothing seemed to happen. When the field isn't in view, picking a match now brings it up.
116. Event day: "Results checked Dec 20, 2:51 AM" makes you do the maths on whether it's fresh. Within six hours it now says "12 min ago" / "2 h ago"; older checks keep the date.
117. Home page ticker: the scrolling match names looked clickable but weren't. Matches we rebuilt (15 of 18) now open their replay when clicked (the ticker already pauses under the pointer). "Results checked … min ago" also keeps itself current.
118. Live site check after the ticker change: passes, and the live script has the latest code.
119. Screen readers and keyboard: the ticker repeats its list to loop seamlessly, so every match was announced and tabbed through twice. The repeat is now hidden from both.
120. Goal check after 120 rounds: on target. 111-120 were finishing work: honest download size for the frame reader,
     WebKit (iPhone engine) check, replay links and Watch buttons landing on the field itself on phones, relative
     "checked" times for event day, a clickable ticker. Live site re-checked.
121. Event with no wifi: checked that after one visit the site works offline (Event prep, team pages, Game plan all drew with the network cut). The offline copy now also keeps the hero picture, the frame list and the replay scoring file from the first visit.
122. Plans with teams that have little or no video: read cleanly (they say what isn't known). Caught my own round-68 slip: "2.4 yellow halfs"; now "halves" again, with the singular kept for exactly one.
123. Text sweep over 30 random official matches as Game plans (every section open): no broken text (hits were decimals like 2.1). The site check now fails on "undefined", "NaN", "halfs" or "1 matches" in a plan.
124. Same sweep over Event prep for 20 random team/event pairs, four matches each: clean.
125. Speed on a slow phone (CPU slowed 4x): Event prep draws in about 0.2 s, Game plan 0.06 s, a team page 0.05 s, even with the forecast's 600 simulated drafts. No change needed.
126. Phone user sending a plan to their partner team: "Copy a link to this plan" and "Share this moment" now open the phone's share sheet (text, AirDrop, Discord...) on touch devices; laptops still copy the link.
127. Same for "Copy my notes for this event" on phones: it opens the share sheet with the notes as text, so a scout can send them straight to the captain.
128. On phones those buttons now say what they do: "Send this plan", "Send my notes for this event".
129. Phone user coming back between matches: the home page now offers "Pick up where you left off" with the last plan, event or team page opened.
130. Goal check after 130 rounds: on target. 121-130: offline use verified (works with the network cut after one
     visit), text sweeps over 50 random plans and event pages with a site-check guard, render speed on a slow
     phone, share sheet on phones for plans/notes/replays, and "pick up where you left off".
131. Coach reading a report: "Its alliance wins the autonomous bonus: 32% of its matches" sat beside a big "24%", which was actually the share of teams it beats. Ranking numbers now read "beats 24%" (autonomous bonus and the speed ranks).
132. Coach reading a report: "Takes its time between Goals compared with most robots" appeared twice, and the
     Pins sentence too. Cause: my report merge on Dec 20 ran the ranking step on reports that already had its
     lines, so every team (465 of 465) got some summary lines twice. Removed the repeats from reports.json (nothing
     else in the file changed), made the ranking step skip lines a report already has, and the page drops any
     repeat as well.
133. Skeptic on "How its losses went": rows where the camera couldn't read any Toggle said "Nothing read at the buzzer went against it", which sounds like the Toggles were fine. Those rows now say the camera couldn't read the Toggles at the end.
134. Team summary chip "kept its own Toggles 10 of 15 times at the buzzer" didn't say the 15 are only the times the camera could read; it now ends "times we could read".
135. "Results checked …" was wrong when nothing new had come in: the site's data only changes (and gets its time) when a result, schedule or rating changes, though the check runs every 20 minutes around events. It now says "Results updated …", which is what the time means.
136. Event day: the 4-minute results refresh redrew Event prep with new scores but kept the earlier "partners before" and "against" records it had worked out. It now recomputes them with the new results.
137. Scout in the stands on Event prep: writing a note meant leaving for the team page. Every team card in Event prep (match by match and Teams to know) now has "Add a note" / "Your note" that opens the note box with the quick-note buttons right there; notes with text print with the cards.
138. "…but only 0 of its 3 wins" now reads "but in none of its 3 wins" (opponent lines and the team section).
140. Goal check after 140 rounds: on target. 131-140 found and fixed real data/wording faults a careful reader would
     hit: repeated summary lines in every report (my own merge bug, now idempotent), ranking numbers mistaken for
     rates ("beats 24%"), unread Toggles worded as fine, "checked" vs "updated" times, stale records after a live
     refresh. Also notes right on Event prep cards.
141. Smallest phones (320 px wide): nothing runs off the screen on home, Teams, a team page, Game plan, Event prep or the replay.
142. Scouts at an event: teams with no usable video are the ones human scouting matters most for, but the page only listed their numbers. Once a schedule is out, it now lists the matches still to play where they're on the field ("Watch them in the stands: Qual 31 (60172X) · …") and points to card notes.
143. Same idea for teams seen in only one or two matches: Event prep now lists them ("what the site says about them rests on very little") with their matches still to play, so scouts can fill the gaps. Cornfield Clash Winter: 14 teams with no video, 4 seen once or twice.
144. Phone check of the new "seen in only one or two matches" box: reads cleanly.
145. Live site check after the thin-video change: passes.
146. Teams to know cards say "On your shortlist" for teams you've shortlisted for that event.
147. The user's worry, again: people may miss features. The home page now has "At an event, in order" under the four tiles: the night before (Event prep, shortlist), before each match (next match's plan, send to partner), in the stands (notes, watch thin-video teams), alliance selection (pick list). Home only.
148. Design scanner after the night's changes: one new finding was mine (the phone broadcast corner animated its width, a layout animation); removed. Down to 5, all older choices (side accent on opponent cards, top accent on pick cards, Geist, the empty upload image until a file is dropped, the ticker).
149. Home spacing: the new "At an event" steps ran into the replay section's top line; added room below them.
150. Goal check after 150 rounds (the 100-150 the user asked for). Re-read the goal: help 2360A win more matches
     and pick better partners, with usable scouting that never shows unknowns as known. The site now walks a team
     through an event in order (home steps), each step has its tool, and every number either comes from official
     results, says how many matches it rests on, or says the camera couldn't read it. Rounds 141-150: thin-video
     and no-video teams with their matches to watch, shortlist marks on cards, the home "At an event" steps, design
     scanner back to only older findings. Keep going until the window ends.
151. iPhone engine (WebKit, touch): shortlisting from the phone pick list and adding a quick note on an Event prep card both work and save.
152. Teams page list marks teams you've written a note on ("your note"), like the pick list.
153. Skeptic on auton clash lines ("Your autons don't overlap"): they compare most-run autons, but some teams have never run the same auton twice. Those lines now say so, e.g. "(12543M hasn't run the same auton twice yet)" or "(X's auton was seen once)".
154. Same honesty for the pick list's "With you" column: when either team's most-run auton has only run once, the fit reads e.g. "Autons fit (autons not settled yet)".
155. Partners agreeing on auton before a match: the plan card's Auton line now adds a clash when there is one ("You and 499R both start at your own left Alliance Goal. Agree on who takes that tile."), so it's in the six lines, not only on Event prep cards.
156. Click-through smoke test of the night's controls (match tabs, every pick-list sort, shortlist, mark picked, clear marks, show all, open every section, plan against, show the numbers, send plan, replay heat/speed/view/share, replay filters): no script errors. One-page plan still prints on one page with the longer Auton line.
157. Phone turned sideways to watch a replay (844x390): the field was taller than the screen, and on laptops it had shrunk in width to keep its shape. The field now always spans the full width and fits the screen's height (at least 240 px), so the play bar shows under it on a sideways phone.
158. Browser tabs, history and shared links all said "vexvision". Each page now has its own title ("8995H · vexvision", "2360A & 2360C vs 8995H & 355T · Game plan", "Great Lakes #1 for 2360S · Event prep").
159. Links pasted into Discord or a text showed a bare URL. Added link-preview tags (title, one-line description, the hero picture), so a sent plan or replay link shows a card.
160. Goal check after 160 rounds: on target. 151-160: WebKit touch checks, Teams list note marks, auton-clash honesty ("hasn't run the same auton twice yet", "autons not settled"), partner clash in the plan card's Auton line, a click-through smoke test, replay fitting sideways phones, page titles and link previews for shared links.
161. Screen readers: the note box on Event prep cards hid its label with display:none, which can drop the box's name. The label is now visually hidden but still read out.
162. Accessibility scan on phone and laptop after the card notes: two real problems. (1) Phone pick-list rows had the Mark picked button inside the row's tap-to-open header (a button inside a button for screen readers); it now sits beside the header, looking the same. (2) White team labels on the field's red and blue were below readable contrast at 13 px; the labels use a slightly deeper red and blue now. axe: clean on home, replay, Read a frame, Event prep, team pages; only the known heading-order note on phone Event prep.
163. Finished the heading clean-up on phones: with the page header folded away, Event prep and Game plan now take the event name or the match as the page's main heading, and axe is clean on both at phone and laptop sizes.
164. Re-checked official results: no new results since Dec 19 (the change test agreed), so nothing to publish.
165. Captain torn between two picks: new side-by-side compare page (#compare-A-B[-C-D], for your team). Once you've shortlisted two or more teams, the pick list shows "Compare your shortlist side by side": season rating, record, skills, matches on video, auton fit with you, most-run auton (with how often), Pins on video, Toggle trips, kept its own Toggles, partners-before and against records, how its losses went, and your note. Back returns to the pick list.
166. Home "At an event" step 4 mentions comparing the shortlist.
167. Compare page: the kept-Toggles row says it counts only the times the camera could read.
168. Live site check after the compare page: passes, live script current.
169. Partner team opening a plan link you sent: the Auton line said "You and 2360C both go…" which reads wrong for 2360C. It now names both teams ("2360A and 2360C both go to your alliance's bottom Alliance Goal").
170. Goal check after 170 rounds: on target. 161-170: accessibility (pick-row button outside its header, readable team-label colours, headings on phone pages), a no-change official re-check, the shortlist compare page, and plan wording that reads right for the partner team too.
171. Same partner-reading fix for the Speed check notes: they compared the opponents with "you" meaning only the first team; they now name it ("2360H is about 0.6 ft/s faster than 2360A flat out").
172. Compare page: added top speed and time between Goals (both from tracked video).
173. Teams search: typing "499R vs 355V" (or a comma list, up to four) opens the compare page; the box's placeholder says so.
174. Compare on phones: the table scrolls sideways with the row names staying put on the left and a fade at the right edge.
175. WebKit (iPhone engine) pass on the compare page, home, Event prep and a plan: all draw, titles right, no script errors.
176. Compare with a mistyped team number now says it isn't in this season's results instead of showing a column of dashes with no explanation.
177. A mentor checking whether to trust the numbers: every page's footer now has "How the numbers are made" (closed by default): what comes from official results and how often it refreshes, what comes from video and how it was spot-checked (Toggles 94 of 94 by eye, Pins close to 9 in 10), and that thin samples say so and unread things show as unknown.
178. Phone screenshot pass over home, Teams, a team page, Game plan, Event prep and compare: consistent; nothing broken.
179. Search placeholder reworded so the compare hint reads as optional.
180. Goal check after 180 rounds: on target. 171-180: partner-friendly plan wording, compare page grown (speed, cycle time, unknown teams, phone layout) and reachable by typing "A vs B", WebKit pass, "How the numbers are made" in every footer for anyone deciding whether to trust the site.
181. Alliance selection on a phone: marking a team picked keeps your place in the list (no jump). No change.
182. Coach reviewing an event afterwards: each played match in Event prep now starts with what the camera saw at the buzzer for your alliance ("your left Toggle ended blue, taken with 0:13 left; you held their bottom Toggle; Midfield at the end: you 1, them 1") and a button that jumps the replay to just before the Toggle changed.
183. The recap's Watch button is left out of printouts.
184. "Pick up where you left off" also covers the compare page.
185. Text sweep over 15 random played team/event pairs (five matches each, with the new buzzer recap) and three compare pages: clean.
186. Live site check after the buzzer recap: passes.
187. Someone from another team: many lines ("Against 2360A", "Partnered with 2360A", auton fit) quietly assumed 2360A unless you'd typed your team into Event prep or Game plan. The Teams page now says whose team the records are for, with "Not your team?" to set yours (the page reloads so every record and the next event follow).
188. Honesty, found while checking 2360A's own losses: the buzzer summary kept a Toggle's last colour even when the camera last saw that wall with a minute or two still on the clock, and the site called that "ended blue". 2360A's "3 of 4 losses ended with its own Toggle in the other colour" rested entirely on readings from 2:22, 1:44 and 1:02 left. buzzer.py now stores when each wall was last read; only readings from the last 20 s count as the buzzer. Earlier ones read "was blue the last time the camera could read it, with 1:02 left" and stay out of tallies. League baseline is now 62% of losers vs 34% of winners (194 alliance-matches, was 54/25 over 690). Strategy doc rev 104 updated to match.
189. Sweep of 12 random team pages after the change: no bad text, but "(the camera read Toggles in 0)" read like a glitch. Now "the camera couldn't read the Toggles at the buzzer in any of them" / "in only N of them".
190. Event prep, phone, as 2360A before Cornfield Winter: the header showed the raw date "2027-01-30". Now "Sat, Jan 30, 2027 · in 6 weeks" (also on the Teams page's next-event block).
   Goal check (180-190): the last stretch went mostly to honesty, and that was the right call. Checking 2360A's own losses turned up readings from more than a minute before the end being shown as the buzzer result. That claim is now gone, and the league numbers were redone on readings from the last 20 seconds only (62% vs 34%). The Teams page also says whose team the records are for, so another team using the site doesn't get 2360A-centred lines without knowing. Still the right goal: what to do in a match, who to pick, nothing guessed shown as known.
191. Event prep "Teams to know" is sorted by rating, so "strongest teams" now reads "highest-rated teams".
192. Home page, desktop: the replay story under the field said "Red's left Toggle ended blue, taken with 1:02 left, so every yellow half in that quadrant counted for blue" — the same 2360A semifinal where the camera last saw that wall with 1:02 left. The story now uses the same 20-second rule: "was blue the last time the camera could read it, with 1:02 left", with no claim about the yellows. The Midfield count only uses robots tracked in the last 10 s, as buzzer.py does.
193. Undid rounds 188 and 192, and part of 189. They were a mistake on my part. While checking the Toggle reader's raw output I found that a replay's Toggle series only lists colour changes. So its last entry is when a Toggle last changed, not when the camera last saw it. "Taken with 1:02 left" followed by nothing means it stayed blue to the end, which is exactly what the old wording said. The 20-second rule was hiding real buzzer results. The league numbers (62/34) were wrong, and so was "2360A's 3 of 4 losses rests on early readings". Back to the checked numbers: 54% of losers vs 25% of winners over 690 alliance-matches, and 2360A 3 of 4 losses vs 1 of 15 wins. Kept from those rounds: the clearer "could read the Toggles in only N of them" note, and the replay story's Midfield count now only uses robots tracked in the last 10 s (robot paths are real samples, so that check is sound). Strategy doc put back too (rev 105). buzzer.py now has a note so nobody makes this mistake again.
194. Game plan read as the partner it gets sent to: the speed check said "They score faster than 2360A (7.4 s…)", but only 321H did; 355T was slower (11.1 s). It now names the team ("321H scores faster…"), and only says "both" when both opponents were measured.
195. Event prep at tablet width, 2360A's Qual 7 at Cornfield Jr.: the plan card said "go in the last 25 seconds, since they take Toggles back", but the Toggle plan underneath said "About 0:30 left: if you count 3 or more yellow halves there at 0:45". That's two timings, and a count "at 0:45" inside a 0:30 step. The two had separate rules: the plan card leans on 6+ lost Toggles with a take-back rate of at least half, while the Toggle plan used 3+ and two thirds. The Toggle plan now uses the plan card's rule, so a late call reads "About 0:20 left". The count is worded "if you counted … at 0:45" unless the step itself is at 0:45.
196. Teams page, phone: the search hint "Team number or name (or 499R vs 355V)" was cut off mid-word. Phones now get "Team number or name" (the side-by-side tip stays on wider screens).
197. Text sweep over 20 random Game plans after the timing change: no broken text, and every "About 0:30/0:20 left" step reads correctly with "if you counted … at 0:45". (My "1 trips" check matched "2.1 trips"; those were false alarms.)
198. Pick list, laptop: the Auton, Pins and Trips columns only explained themselves on mouse hover. A one-line key now sits above the table on wide screens. Correction: I first wrote that the phone list already showed these, but it didn't (see 199).
199. Checked my own claim from 198: the phone pick rows did not show the auton bonus, Pins or Toggle trips at all. So someone picking on a phone during alliance selection never saw how often a team comes for your Toggles. The opened row now lists "Won the auton bonus", "Pin points a match on video" and "Trips to your Toggles a match" whenever there's a number.
200. Live site check after 199: passes, and the new phone pick rows are live.
   Goal check (190-200): one real mistake and its fix. In 188 I misread the Toggle series as "last seen" when it only lists changes, and spent rounds 188-192 hedging buzzer results that were fine. 193 undid it. Lesson: check what a data field means at its source before building honesty rules on it. Everything else in this stretch served the goal directly: one timing rule for Toggle steals instead of two that disagreed, the speed check naming the right team, the pick list explaining its columns, and phone pick rows finally showing Toggle trips. That last one matters most in alliance selection, which is where people use their phones.
201. A team with no video at all (321R, at Cornfield Winter): the page still gives official results, the record against 2360A, the shortlist button and quick notes. Fine as is. (I first misread "321R" as "321IR" in the display font. Not a site bug.)
202. axe on Teams, Event prep, Game plan and a team page, at laptop and phone widths: the match ticker had an aria-label on a plain div, which screen readers ignore. It's now a labelled region. A one-off contrast hit on the phone Teams page didn't come back on a rerun; it was caught mid-fade.
203. Read a frame on a phone was one sentence and a button above a mostly empty screen, so nothing showed what the feature is. Four real broadcast frames now sit as tappable cards; tapping one opens the reader on that frame. Desktop already shows the full reader and is unchanged.
204. Printed Event prep for 2360A at Cornfield Jr. to PDF: every match prints (17 pages), each with its six-line plan, autons and opponent cards. Page breaks keep cards whole, which leaves some white space at the bottom of pages; that's the right trade for a sheet you carry.
205. Keyboard run through the pick list: pressing Enter on Shortlist or Mark picked redrew the list and dropped focus back to the top of the page, so the next Tab started over. Focus now returns to the same team's button after the redraw. If a picked team drops out of the top 12, it goes to the pick list itself.
206. Side-by-side compare on a phone: three teams don't fit, and the fading right edge was the only sign the table scrolls. Phones now get a one-line "Swipe the table sideways to see every team."
207. The site's clearest finding about 2360A (in 3 of its 4 losses on video one of its own Toggles ended in the other colour, against 1 of 15 wins) only showed on its team page, so it never reached the match plan. Now the plan's "Your Toggles" line adds it, whenever your own losses show that pattern clearly (3+ losses and wins read, at least 25 points apart). Same rule as the opponent tip.
208. Strategy doc (rev 106): the losses bullet now says the match plan's "Your Toggles" line carries your own pattern, so the doc matches the site.
209. Slow-connection test (1.6 Mbit/s, like venue wifi), phone, Event prep on the live site: about 15 s before the page is usable. Part of that went to the home replay's broadcast stills, which load even when you open on Event prep. The first replay now waits until the scouting data is in, unless the page opens on the home view or a shared replay moment. Only the first stills sheet loads up front; the rest follow 3 s later.
210. Same slow-connection test: the data files only started downloading about 5 s in, once the 3D library had loaded, because main.js imports it before it can fetch anything. The five data files main.js needs first are now preloaded from the page head, so they start with the page. Locally they now start at 0.03 s instead of 0.2 s; on a slow link the gap is seconds. Live numbers in 211.
211. Live, same slow-link test after 209-210: the scouting data now starts downloading at 0.2-0.5 s instead of about 5 s. The page is still usable at about 14.5 s, because at 1.6 Mbit/s the roughly 2 MB of compressed data and 3D library is the floor. Getting under that would mean splitting reports.json per event or loading the 3D library only on the replay. Both are bigger jobs, noted for later.
212. Following from 211: after one visit the site works offline (checked earlier this run), which matters most at a venue. The home "At an event" step 1 now says to open Event prep on good wifi the night before, so the site still opens when the venue connection is bad.
213. Checked that "321R" on the Teams list really reads 321R at 3x zoom (it does; at phone size the 1 and R sit close). Offline still works after one visit with the new preloads: Event prep opened with the network cut.
214. Text sweep over 14 random played event/team pairs on Event prep after today's changes (self pattern on Your Toggles, timing rule, readable dates): no undefined, NaN, null or stray punctuation, and no script errors.
215. Game plan with a typo'd team (99999Q), lower-case numbers and a missing team: clear messages ("We don't have 99999Q in this season's results yet. Check the number." / "Put in all four teams…"), and lower case just works.
216. WebKit (Safari engine), phone width, through Read a frame, Event prep, Teams, a Game plan and a compare page: no script errors, and the new frame cards render the same as Chrome.
217. Teams page next-event block said "the 12 highest-rated of 32 teams, with 2360A", which reads as if 2360A were in the list (it's left out, as your own team). Now "(2360A is entered too)".
218. Printed the Game plan with the longer "Your Toggles" line: still one Letter page, with the plan, autons, speed check and three opponent cards.
219. The pick list spreadsheet left out Pins and Toggle trips, two numbers the table shows. It now has "Pin points a match on video" and "Toggle trips a match" columns (blank where there's no number, never 0).
220. Goal check and wrap-up (run ends about 15:10 UTC). Since round 200, everything has aimed at match day: 2360A's own losing pattern now reaches its match plan; the pick list works fully on a phone and by keyboard and explains its columns; Read a frame shows what it is; the venue wifi advice is on the home page. Looked into the slow-connection floor (about 14.5 s at 1.6 Mbit/s). reports.json is 680 KB compressed, and two thirds of it is per-match detail, mostly auton routes. Splitting it per team or event, or trimming the routes, is the next real speed win. Too big a data change to start at the end of a run, so it's left for later.

## Dec 20, afternoon: speed on venue wifi

221. On a slow live load of Event prep, three waits stacked up one after another: main.js (found at 0.6 s), then three.module.js (only found once main.js was read, starting at 4.1 s), then three.core.js (7.3 s), then options.js (14.4 s, only asked for after the data landed). The whole module graph is now modulepreloaded from the page head, so it all starts at once. Opening on any page other than the front page also used to fetch the 147 KB hero photo, a 105 KB Read-a-frame photo and that page's thumbnails, all competing with the scouting data. The hero photo now loads only on the front page (or when you go there), and Read a frame's photos only once that page is shown.
222. Event prep and Game plan waited for team_stats.json (347 KB compressed) before drawing, but only team pages read it. Now it loads right away only when the site opens on a team page. Otherwise it starts 1.5 s after the reports land, so it no longer shares a slow line with the files Event prep needs. Team pages opened before it lands say "Loading the scouting data…" and draw once it's in (tested with the file held back 6 s). The offline copy (service worker) used to install while the page was still loading, which means downloading every data file a second time on a first visit. It now installs once the page has its data. Offline still works after one visit.
223. Found while testing 222: if a phone or browser couldn't start WebGL (old phone, GPU blocked, too many 3D views open), one error stopped the whole site, scouting pages included. The 3D views now fall back to a do-nothing stand-in. The front page keeps the broadcast photo, Read a frame keeps the photo and hides the 3D switch, and the replay area says it can't play in this browser. Event prep, team pages and Game plan all work with WebGL turned off. site_check now runs those three pages with WebGL disabled.
224. reports.json (682 KB compressed) was the last big file every page waited for. Two thirds of it was per-match detail, mostly auton routes, and any one page only shows a few teams. Event prep shows about 30, Game plan 4, a team page 1. tools/split_reports.py now writes reports_lite.json (187 KB) plus one small file per team in data/rm/. Pages fetch only the files for the teams they show before drawing: about 24 KB for a whole event. "Robots like yours" compares against the whole league, so the light file carries a short row per tracked match for it. Guards: reading a team's detail before it has loaded logs an error, so the site check fails instead of quietly showing "never seen". A file that can't load (offline, never visited) gets a note at the top of the page, and loading is retried after 30 s. Checked: the old and new versions show exactly the same text on 10 laptop pages, 5 team pages with every section open, and 4 phone pages. The Pages workflow runs the split before publishing, and finalize.py runs it after a rebuild. The offline cache was bumped to v6.
225. site_check let through three.js's "WebGL context could not be created" message. The test browser sometimes runs out of 3D contexts (failures moved between pages from run to run, with the same number of 3D views per page as before). The site now handles that case on purpose, and a separate pass checks it with WebGL turned off. Every other console error still fails the check.
226. Live timing after 224 hardly moved (Event prep about 10.5 s), so I looked at the timeline again. All data was in by 6.1 s. The page then spent about 3.5 s building the front page's 3D hero, the Read-a-frame 3D view and the first replay before it even asked for the teams' files, and Event prep shows none of those. Each 3D view is now built the first time its page is shown: the hero when you reach the front page, Read a frame's view when you open it, and the first replay on the front page. A Watch button elsewhere still plays the match you clicked. Opening on Event prep now builds no 3D at all. The teams' files also start as soon as the reports arrive, not after page setup. Also caught: an img with no src counts as "complete", so the hero intro was starting on pages that never show it. Old and new still show the same text on 8 pages.
227. My quick syntax check (`node --check main.js`) didn't actually check main.js, because Node doesn't parse it as a module. It let one typo through today; the browser tests caught it before shipping. Syntax checks now run on a .mjs copy.
228. With 3D views built on demand, the 3D library itself (420 KB compressed) no longer needs to load before anything runs. main.js used to import it up front, so no code at all could start until it arrived. It now loads when a 3D view is about to be shown. If the site opens on the front page, a replay or Read a frame, it's preloaded at once. Opened anywhere else, main.js fetches it 3 s after the scouting data, ready for later. Uploading your own screenshot also loads the vision code only when used. Checked: same text on 8 pages; hero intro, replay, Watch buttons and the Read-a-frame 3D switch all work; no errors; the site check passes, including with WebGL off.
229. Front page on slow wifi: the hero photo shared the line with 1.5 MB it didn't need yet. Now only main.js, the fonts and one small file load alongside the photo. The 3D library starts once the photo is in, and the scouting data waits until main.js asks for it. Photo on screen: 6.8 s → 3.3 s at 1.6 Mbit/s. The 3D intro still starts around 8.7 s; the photo and text are there well before.
230. Team pages waited for the whole team_stats.json (392 KB) to show one team. split_reports.py now also writes data/ts/<team>.json (about 1 KB each). A team page fetches its own match and stats files, preloaded from the page head when the site opens on one. Same text as before on 5 team pages with every section open. A team with no video gets a harmless 404 for files it doesn't have; its page shows its official results as before. finalize.py now runs the split last, after team_stats. Offline cache bumped to v7.
231. Offline check after the split: the per-team files a first visit fetches arrive before the offline copy is installed, so none were saved (0 cached). "Open it the night before" would have lost autons and Toggle trips at the venue. Once the offline copy is installed, the page now hands it the list of team files it already fetched; after that it saves what the page fetches by itself. Tested with the network cut after one visit: Event prep for your next event, and any team page you opened, show in full. A team or event you never opened still draws, with a note that its match detail needs a connection. (Before the split, one visit saved every team's detail. Now it saves what you looked at, which is what the home page's "open Event prep the night before" step covers.)

## Dec 20, evening: one flow, plus Labs
Asked for a strong core that flows as one app, with experimental tools developed on the side, and nothing dumbed down.
232. The main bar now runs in match-day order: Event prep, Game plan, Teams, Replay, Labs (laptop and phone). The home cards follow the same order. The front page no longer marks "Replay" as the current page.
233. A new Labs page holds the experimental tools, each marked as such: Robots like yours (moved out of the bottom of Game plan, where it crowded the plan, and now with a team box so you can look at any robot) and Read a frame (moved out of the main bar). Old #read links land on it inside Labs. Game plan keeps a one-line pointer to Robots like yours. Nothing was removed.
234. First visit: the front page's main button is now "Get ready for your event", and right under it the page asks "Which team are you?". After that it says "You're 355V. Next: Illinois State Championship, Fri, Mar 12, 2027 · in 12 weeks" with a link straight into Event prep for that team.
235. Hand-offs between pages: a Game plan for a scheduled match now says which match and event it is and links back to Event prep, and team pages get "Compare with <your team>" next to "Plan a match against". The site check now looks for the pointer in Game plan and the tool in Labs.
236. New Labs tool: Title odds by partner. It plays out an event's alliance selection (the same fitted pick model as the pick-list forecast) and single-elimination bracket many times. Each run, you go for the partner being tested, or the best-rated team left if they're gone. You see each candidate's chance of being there when you pick, of reaching the final, and of winning, next to the "best team left" plan. Runs share random numbers across partners, so the comparison is fair. Teams ranked above you show as "usually a captain before you" instead of a fake 0% pick. The defaults are your shortlist plus the best-rated teams usually still there. Only events still to come are listed. Before an event's rankings exist it says captains are guessed from ratings. It also says plainly what it doesn't know (Toggle fights, autons) and that gaps of a point or two are noise.
237. New Labs tool: Auton clock. It plays your autons and your partner's against the clock on one field (routes are sampled every 0.5 s on the alliance's own side, so partners line up moment by moment). It checks every pair of routes for the closest approach after the first second, and when it happens, and flags start-tile clashes separately. It ends with which pairs start apart and never get within a metre. With a play button and a time slider. Tracking error (about 0.2 m) and robot size are stated. Example: 2360A route A with 2360C route A come within 0.1 m 12 s in; A with D never get closer than 1.4 m.
238. Fixed while testing: the bracket found no alliances at events whose divisions aren't set yet. The clock lost its start-tile check to an overwritten object, and its route grid ran off the right edge on phones. site_check now checks both new tools draw, and that Labs has no undefined/NaN/Infinity text.
239. Walked the app on a phone as a first-time visitor from another team: front page → set team (355V) → next-event link → Event prep → Game plan (offers 355V's matches) → Teams ("shown for 355V") → a team page → Compare with 355V → Labs (title odds for 355V's next event) → Replay. Every step drew, with the right tab marked and no script errors. The one gap: at 390 px the fifth tab (Labs) was cut off, so new users wouldn't know it's there. All five tabs now fit from 360 px up.

## Dec 23 (owner away, full permissions)
- 240. Video with data checked against broadcast stills in two Signature matches (faked YouTube clock): robot tags sit on their robots from auton to late driver. Kept.
- 241. Plan auton line said "check they won't collide" without knowing. Now gives the real closest distance of the usual routes and a clear pair if any; the bold decision adds "but not both usual autons" when they'd collide or share a start.
- 242. Video with data on phones covered a quarter of the picture with the Toggle strip. Moved into the black space below the video; the replay's scrubber and steal jumps now seek the video; 3D-only buttons hidden in video mode.
- 243. Labs on slow wifi took 8.4 s because Read a frame (bottom of the page) loaded the 3D library and photos at once. Now waits until it's near the screen: 4.4 s. The 3D warm-up elsewhere waits for the page's own files.
- 244. Pick list auton fit now uses tracked routes. A "fits if one of you runs another route" note was tried and removed: it showed on nearly every team.
- Not done, needs the Mac: December Signatures (WAVE, Slugger, Bangkok, PAS-VEX, iSTEMn, LAUNCH, Hong Kong) aren't read from video yet. The Mac wasn't connected to this session, so they couldn't be queued.
