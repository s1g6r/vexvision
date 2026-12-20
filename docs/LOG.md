# Work log and decisions

## 2026-11-19 (night)

### Data
- **Override-only catalog** (`tools/catalog.py` → `data/catalog.json`): 266 Override videos and 189 teams.
  - Breakdown: 97 single matches with both alliances, 73 robot or pit videos, 19 skills runs and 35 event recaps.
  - The earlier "982 videos / 671 teams" count was wrong. Robot Stats titles like "Sugar Rush Sig" or "Mecha Mayhem Sig" don't name the game, and those events were last season (High Stakes).
  - This was checked by running the goal detector on frames from every video: those events essentially never show Override goals.
  - The old site's numbers were corrected.
- **Full match videos:** downloaded through Sagar's Mac (folder `vexvisionstuff`), 65 so far, 720p.
  - The cloud machine can't download from YouTube.
  - Background jobs on the Mac's shell stop when each call ends, so all heavy processing runs in the cloud.

### Models
- **Robot detector round 3:** 91 training frames and 316 boxes, about 4× round 2.
  - **Labelling:** round 2 proposed boxes on 432 Override frames. I reviewed 131 candidates by eye on contact sheets, kept 89 frames, and dropped wrong boxes (people, refs, the monitor).
  - **Held-out test set:** 24 frames from 15 videos that no training frame comes from (`data/robots_test.json`).
  - **Known bias:** the test boxes came from round 2's own predictions, which I only accepted or rejected. That favors round 2, especially on box-tightness metrics.

  | Model on the test set | Precision | Recall | mAP50 | mAP50-95 |
  |---|---|---|---|---|
  | robots r1 (old site) | 0.88 | 0.81 | 0.909 | 0.653 |
  | robots r2 | 0.91 | 0.92 | 0.972 | 0.929 (biased) |
  | **robots r3 (adopted)** | **0.96** | **0.99** | **0.992** | 0.769 |

- **Goal detector:** round 3 is in use. On a geometry-labelled test set (21 frames, 11 videos) it scores mAP50 0.686.
  - **Round 4 dataset:** 141 frames, built from calibrations that passed the tape check (fit ≥ 0.7, ≥ 5 goals agreeing) and were reviewed on sheets.
  - It isn't trained yet: the CPU is busy with match tracking.

### Tracking full matches
- **Bugs fixed**
  - Local video now decodes through ffmpeg, because OpenCV can't decode AV1, which most of the downloads are.
  - Calibration is now checked on every frame. Frames that don't match the field, like close-ups, replays or the results card, are skipped and the tracks coast through them. Before, robots jumped across the field after camera cuts.
  - Plate reading used the wrong robot list (an index mismatch once out-of-field detections were dropped).
- **Logging:** the calibration for every frame and each tracked robot's box once a second are now saved. The boxes are for training an alliance-colour model later.
- **Speed:** about 6–7 minutes per match on the cloud machine (2 cores).
  - The overlay and plate OCR now run every 2 s instead of every 1 s, since OCR was a third of the time.
- **Quality check:** `tools/track_check.py` draws every track back onto sampled frames.
  - Qual 19 (Great Planes): all four tracks stay on their robots for the whole match, with brief wobbles in collisions.
  - Speedway Final 1-1 (low camera, purple light, a monitor blocking part of the field) is looser.

### Site (new 3D site)
- **Replay:** a full match on the 3D field, with the broadcast stills in the corner carrying the same robots marked.
  - Controls: play, scrub and 1×/2×/4× speed.
  - Views: the broadcast camera, or orbit.
  - "Where they drove" shows a heatmap of each alliance.
- **Replay data:** the replay picker lists only matches with ≥ 60% of frames calibrated and robots seen ≥ 60% of the time.
- **Stills:** packed 48 to a sprite sheet, so each replay is about 5 files.
- **Scoring:** the model's own scoring isn't shown, because it isn't accurate enough yet. Qual 19's final score (73–55) comes from the broadcast's results card.
- **Screenshot analyzer:** the same detectors run in the browser (onnxruntime-web). The field is lined up and the screenshot is rebuilt in 3D from its own camera.
- **Team pages:** "Scouted by vexvision" shows distance driven per match, share of driver control on the opponent's side and in the Midfield, autonomous movement, and a heatmap, from every tracked match of that team.
  - Top speed is computed but not shown: at 3 frames/s with smoothing it reads low.

### Nov 20: tracker rewrite and honest names
- **What was wrong.** Drawing each track's robot crops over a match showed red tracks ending up on blue robots, and paths flying off the field.
  - The detector wasn't the cause. In Highlander R16 2-1 it finds all four robots in 90% of frames at 0.85–0.92 confidence.
  - The old tracker assumed 6 cm of floor-point noise and gentle acceleration. A robot that reversed fell outside its gate, coasted on its old velocity (sometimes out of the field) and then grabbed whatever detection was nearest.
- **New tracker** (`vexvision/track.py`):
  - A detection can only go to a robot that could have driven there since it was last seen: 35 cm of noise plus 2.3 m/s.
  - Distance is measured from the better of the predicted spot and the last sighting.
  - A lost robot slows to a stop where it was, and is clamped inside the walls.
  - Two boxes on one robot are merged.
  - Each box also gets a red-vs-blue reading, and there is a whole-match pass that exchanges a red and a blue track if, after they met, each kept reading as the other alliance. **Both are switched off.**
    - Checked by eye on Highlander Final 1-1, the repair pass moved the red robot (its 12125A plate is readable in the crops) onto a blue track for a minute. Without it, the red track keeps that robot.
    - The reading is a plain red/blue pixel count, and it mostly measures the cones a robot is carrying and its own red parts, not its alliance plate.
    - A proper plate-colour classifier could turn this back on.
- **Results** (new tracker, colour reading off)

  | Match | Robots seen (old → new) | Jumps over 2.5 m/s (old → new) |
  |---|---|---|
  | Highlander R16 2-1 | 0.93 → 0.97 | 8 → 0 |
  | Highlander Final 1-1 | 0.85 → 0.95 | 27 → 4 |
  | Highlander Final 1-3 | 0.81 → 0.81 | 25 → 3 |
  | Speedway Final 1-1 | 0.76 → 0.83 | 30 → 15 |

  - At Speedway, robots are hidden behind a monitor stand and people in front of the field, so fewer are seen there.
- **Perception logs.** The video pass now saves everything the models saw (`raw/<id>.perc.json`): every robot box with its floor point, colour reading and appearance, plus plate reads, goal and toggle reads, and the overlay.
  - `tools/retrack.py` redoes tracking, names, events and the replay export from those logs in seconds.
- **Replays.**
  - While a robot is hidden, it is drawn moving straight from where it was last seen to where it was found again.
  - Speed is capped at 7.5 ft/s, so a robot that was lost glides rather than teleports.
- **Names.** Which of an alliance's two robots is which team was a coin flip in every match except Qual 19 and two alliances whose plates were read.
  - On these streams the plates can't be read: OCR on 720p crops returned nothing, and on a 1080p download it still returned nothing.
  - Robots are now named only when plate reads decide it (confidence ≥ 0.75). Otherwise they show as Red 1 / Red 2, and their card says "20850G or 3150Z".
  - Team driving stats only count named matches. A team without any says so and still links to its replays.

### Nov 20: driver-control timing, autonomous routes, 2360A at Cornfield Clash
- **Driver control starts late.** There is a 15–75 s pause between autonomous and driver control while the field is reset and scored.
  - Replays had assumed 120 s straight and were cutting off the end of every match.
  - Driver-control start is now read off the broadcast clock (median of all "driver" clock reads), and playback skips the pause.
  - Videos that begin in driver control count back from the clock and mark autonomous as not seen.
- **Bugs found while the batch ran**
  - The score-series reader crashed whenever the overlay showed a score (read the wrong columns). Fixed. Analysis now keeps the perception log even if reasoning fails, so nothing has to be re-read from video.
  - Video ids starting with "-" broke the export call.
- **Team pages**
  - Every named match adds its 15-second autonomous path to a mini field.
  - Maps are turned so a team's own side is always the same corner, so red and blue matches add up.
- **2360A (Cornfield Clash Jr., Nov 7 2026).** No single-match uploads exist, only the 7.4-hour livestream.
  - Read the team panel of one 480p frame every 30 s (887 frames, fetched through the Mac in parallel bursts), and found 2360A in 10 matches: Quals 13, 26, 34, 40, 44, 50, two earlier quals, QF 3-1 and SF 2-1.
  - Cut those 10 stretches at 720p (in 30 s pieces, 20+ at a time, because YouTube throttles each connection) and tracked them like any other match (`tools/cc_run.py`).
  - **Naming 2360A.** The robot is black and purple, the only one like that at the event. A per-track "dark" score (share of very dark pixels in its boxes, during the match only) picks it: it led its partner by 1.4–3.5× in every match checked, and crop sheets confirm it.
  - Team pages list these matches and link to the right minute of the stream.
- **Hosting limit.** The site holds at most 512 files, so each match's broadcast stills are now one 8×24 sheet of 320×180 tiles (under iOS's 16.7 MP image limit) instead of 3–4 sheets.

### Nov 20 — deeper scouting reports

- **Autonomous routes** are grouped. Two matches count as the same route when the paths stay within 0.45 m of each other on average over the 15 s. Each route is written out step by step: where it starts, where it stops (a stop is at least 1 s below 0.25 m/s), where it ends, and whether it crosses the Autonomous Line. Places are named from the team's own side, for example "its own left Alliance Goal". The most-run route is listed first. For 2360A it was run in 4 of 6 matches.
- **Goals worked** counts a Goal visit when the robot is near a Goal for at least 1 s, after being away for at least 2 s. The report shows visits per match, which kind of Goal (own, neutral, Center, the other alliance's), the favourites, and the median time between visits.
- **Cone colours** come from the robot's box during driver control. For each colour (yellow, red, blue) we take the share of strongly coloured pixels above that robot's own quietest level (the 15th percentile), which removes its own paint. It is labelled rough on the site: alliance plates and flags still add a little of the robot's own colour. We are not using the placement events for this yet, because most of them have no team attached.
- **Speed** is the 95th percentile of frame-to-frame speed, using only frames where the robot was seen at both ends. The absolute numbers come out low (a median of about 2.3 ft/s), probably because of the 3 fps sampling and the tracker smoothing, so the site only shows each team's rank against all 61 tracked teams and never quotes ft/s.

### Nov 20 — official results, event prep, naming across matches

- **Official results.** The stats site (VexPredict) already publishes every Override event as JSON, so we read those files (`data/official/ev_<id>.json`, fetched from stats.2360arachnid.com through the Mac) and don't call the VEX API again. `tools/official.py` joins them to our matches: 68 of 74 matched. The other 6 come from events or matches the stats site doesn't list (Blank.'s Beginnings, and two matches named only "Finals").
- **The schedule beat the video titles.** Three matches had red and blue swapped in the YouTube titles: Mall of America Q56 and Q62, and Smoky Mountain Q77. Retracking now always takes team lists and scores from the official schedule.
- **Video score vs the real score** (67 matches): our score is off by 48 points per alliance on average (median 45), and too low by about 30. It picks the right winner 72% of the time, and the correlation with the real red score is 0.43. That is not good enough to show anywhere. Reading the Goals properly needs its own model trained on labelled stacks; that is still open.
- **Naming robots across a whole event** (`tools/event_names.py`). A robot looks the same in every match at one event. We embed crops of each robot with DINOv2-small (`tools/reid.py`, 112 px crops, about 30 per robot per match). Then, for every alliance, we pick the robot-to-team assignment that keeps each team's look most consistent across all its matches. The confidence check also tries swapping two partners everywhere they played together, so a pair that always played together stays unsure.
  - Hide-and-recover test: we hide one known name at a time and check whether the solver gets it back. At Cornfield it recovered 2360A in 7 of 8 matches. The eighth, Qual 16 with 2360V, is disputed: the crops show the tracker jumping between robots in that match.
  - On elimination-only streams it got about as many wrong as right, because partners never change there. So names from this step are only applied at events with at least 8 qualification matches on video, and only at confidence 0.9 or higher. Robots named for sure went from 84 to 94 of 292.
  - The real limit is the tracker. Crops show it sometimes following the wrong robot for a stretch, including a robot of the other colour. A per-frame look check inside the tracker is the next fix.
- **The Cornfield stream, mapped** (`data/cc_stream_titles.json`). Reading the match title in the corner every 30 s found all 54 qualifications and 11 elimination matches. A 50-minute stretch in the middle replays earlier matches (same frames); it is skipped. `tools/mac/fetch_clips.sh` with `data/cc_todo.txt` downloads the 55 matches we don't have yet, about 5 hours of video. It runs on the Mac.
- **Event prep page.** Pick an event and your team. It shows each of your matches with partner and opponent cards (official rank, record, points a match, skills, our tags and their most-run auton) and the stats site's pre-match chance to win. Under that is a pick list of every team at the event, ordered by rating and tagged by how it plays.
- **Report tags** (Plays defence, Stays home, Toggle runner, which Goals, Ends in Midfield, Auton crosses over). The thresholds were set from where teams fall: Toggle runner is the top 30% for time at Toggles. The summary thresholds were raised to match, because "Goes after Toggles" used to fire for almost everyone.

### Nov 20–21 — two whole events, the Mac and the PC

- **Cornfield Clash Fall (all 65 matches) and Great Lakes #1 (all 78).** The Cornfield clips were cut from the stream by match title (`data/cc_stream_titles.json`). The Great Lakes streams only open with YouTube's Android client, which gives 360p. Detection and calibration still work at that size (calibrated about 0.99).
- **The M4 Pro Mac did most of the reading.** `tools/mac/mac_perceive.py` plus a one-click start file run on macOS with the Apple GPU: 3 workers, about 6 minutes per match each, about 18 matches an hour. This machine did the rest from the other end of the list. The bridge shell on the Mac can't run anything longer than 3 minutes, so the Mac job runs in a normal Terminal window that Sagar started.
- **The gaming PC is a scout station** (`tools/pc/`, `docs/PC_TASK.md`). A Claude session on the PC set it up. It pushes results to the `pc-results` branch, and `ingest` pulls them here. So far it has read 5 Lake Park single-match uploads and part of the Speedway day-1 stream. Its matches have no replay stills, because we don't keep its video; they're flagged `replay: false` and only feed the reports.
- **Bug: wrong crops on 360p video.** The look-matching step cut robot crops using box coordinates from the 1280×720 frames we analyse, straight out of 360p video. Every Great Lakes crop was off. `tools/reid.py` now scales the boxes, and the Great Lakes looks were redone.
- **Naming across whole events, tested again** by hiding each known name and checking it comes back:
  - **Great Lakes:** at confidence 0.9 or higher, 8 of 9 came back right; the miss was a plate read the looks disagree with. 2360A came back right in 7 of 8 overall.
  - **Cornfield:** about 16 of 19 at 0.9 or higher.
  - Names are applied only at 0.9 or higher. Robots named for sure went from 94 of 292 to 436 of 844.
- **Duplicates:** the same match filmed twice (a single-match upload and a stream) is now kept once, the copy where the robots were seen best (`tools/merge_index.py`).
- **Artifact size cap:** one version can hold at most 256 MiB. The replay still sheets are now scaled to 3/4 and saved at JPEG quality 42, about 0.8 MB a sheet, for roughly 225 MiB in all. The picture in the corner of the replay is small, so this barely shows.
- **Result:** 213 matches, 117 teams with a report (up from 69). 2360A's report now covers 15 matches at Cornfield and Great Lakes; its most-run auton was run in 7 of 12.

### Nov 21–22 — Speedway day 1, Niles, and the move to GitHub Pages

- **Speedway day 1, all of it.** The day-1 stream (7.7 hours) was mapped by reading the match title on a frame every 30 s, which found 94 of the 96 qualifications. Each match was downloaded on the Mac as four pieces at once, because YouTube slows each connection to about real time, then read by the Mac job. Robots were named across the event from their looks: 276 of 376 named for sure. Qual 37 was dropped (its timing came out wrong and nothing could be placed) and Qual 68 failed to read.
- **The Mac job now waits for clips** that are still downloading instead of skipping them, so reading and downloading can run at the same time.
- **Niles (21 Nov).** No stream. The official schedule and results come straight from the stats site, which this machine can now reach, so `tools/fetch_official.py` refreshes them without the Mac. Hawks Robotics posted four phone videos; only Qual 22 had a steady enough view (calibrated 0.84, all four robots named). The other three were left out.
- **Upcoming Illinois events** are in the event list: Niles, Glenbrook South, Great Lakes #2 and #3, Cornfield Clash Winter, State. Before a schedule is out, the page shows "Teams to know": the strongest entrants we have on video, with their autons. Partner and opponent cards note auton clashes (same start tile, same Goals, races for a neutral or Center Goal).
- **GitHub Pages.** The site moved to https://s1g6r.github.io/vexvision/ (workflow `.github/workflows/pages.yml`, publishes `site2/` on every push to `main`). That removed the artifact host's 256 MiB and 512-file caps. Replay data is bundled into packs of up to 12 matches per event (`tools/pack_replays.py`); a replay loads its pack once.
- **Replays without stills** are allowed (the corner picture hides), for matches whose video we don't keep. Picker thumbnails now come from each replay's own stills (`tools/thumbs_from_stills.py`).
- **Result:** 307 matches tracked, 305 with a replay, 201 teams with a report.

### Nov 22 (overnight) — lighter, offline, and more for the scout in the stands

- **First visit is about 1.5 MB over the wire** (was about 10 MB). Picker thumbnails load only when scrolled into view, and a service worker (`site2/sw.js`) keeps the site working offline once it has loaded.
- **Match plan:** each of your matches on the event page draws all four robots' most-run autons on one field, opponents turned to their side.
- **Match strip:** a row of your matches that stays under the menu while you scroll them, with W/L marked and the first unplayed match marked "next". A 0–0 match before later played ones counts as replayed, not next.
- **Pick list:** sorts by rating, points, skills, matches on video, fit with your auton, or "Your mix": six sliders (rating, points, skills, speed, Goals worked, time on the other side), each scored as a percentile against the other teams at that event. Teams without video drop the video sliders and get a *. The sliders are saved on the device. The list downloads as a CSV with your notes.
- **Notes:** a box on every team page (including teams with results but no video), on reports and as a strip on cards, saved on the device; "Copy my notes for this event" puts them all on the clipboard.
- **Find teams by name** as well as number; teams with no video show up as "no video yet".
- **Results freshness:** `tools/fetch_official.py` writes `data/official/fetched.txt`; the event page says "Results checked …" in the reader's time.
- **Niles final re-read:** with the new video it calibrated (0.88) but the camera is behind the drivers: robots seen 42% of the time, none named for sure, no auton. Kept out.
- **Video for Illinois teams is used up.** The Hawks Robotics channel's Override uploads are all read; its other Niles and Lake Park uploads are from last season. Lake Park has only those 5 single-match uploads, IPSD and Glenbrook South have no video. More Illinois coverage now needs new video (a stream at Glenbrook South, or teams uploading), not more reading.
- **Checks on the live site:** every team page, every report and every event (with sample teams, every pick-list sort) loads with no errors or bad text (948 pages); all replays open.

### Nov 22 (morning) — quick reading, corrections, printing

- **Quick reading** (`analyze(..., quick=True)`, on by default in `mac_perceive.py` and `cc_run.py`; `VV_QUICK=0` turns it off). Once the overlay can be read, frames before autonomous are thinned to one in three (only in the first 120 s, in case the clock never shows), and after the driver clock runs out only the overlay is read, plus 8 s for the final Goals. The end time is the latest one any clock read gives, so a misread can only make it later.
  - **Speedway Qual 11 (stream clip, 330 s):** 490 frames instead of 996. Same t_start and driver start; robot paths differ by a median 9–50 mm; seen share and distance driven the same.
  - **Cornfield Qual 1 (single upload):** 677 frames instead of 720 (the match fills the clip). Paths differ by a median 1–11 mm; distance driven is about 10% lower because driving after the buzzer is no longer counted.
  - First try had a bug: a "driver 0:00" left on screen from the previous match ended the reading before it started. The end time now only comes from driver clocks after autonomous.
- **"Wrong team on a robot? Tell us"** under each replay opens a GitHub issue with the match and what the replay shows. Fixes go in `data/name_fixes.json` and are applied by `tools/event_names.py` as certain (`docs/NAME_FIXES.md`).
- **Print:** event pages and reports print as light sheets without the rest of the site.
- **Pick list "Mark picked"** for alliance selection: picked teams drop to the bottom and lose their number, so the best teams left stay on top. Saved per event on the device; "Clear picks" resets.
- **Speedway day 2** (stream KiElXboeVVc, 9 h): 1,089 frames grabbed on the Mac's shell in under 3 minutes; 117 qualification titles found, all matching the schedule. Clips came down from the Mac in about a minute each and were read here with quick reading by two workers (`tools/cloud_worker.sh`), about 6–7 matches an hour, ordered so matches with Illinois teams and thinly covered teams came first. 54 were read and published by midday (Qual 174 found no field); Speedway Qual 68 (day 1) was re-downloaded and read too. Speedway robots named for sure: 255 of 330 alliances. Speedway reports went from a median of 3 matches per team to 5. The other 62 windows are in `work/sw2/windows_todo.txt`, and `macjob/jobs_sw2.txt` is ready for the Mac job.
- Checked on the live site after the last batch: 948 team, report and event pages with no errors, all 54 day-2 replays open.

### Nov 22 (evening) — team plates from 1080p video

- **Why:** every match was read at 720p, where team plates are a few pixels tall; the old plate reader found almost nothing. At 1080p plates are readable whenever a robot is close to the camera.
- **How (`tools/plate_pass.py`):** download a 1080p cut of each match (`hd_fetch.sh` on the Mac), line it up with the first reading by the on-screen match clock (median of matched clock reads, 30–50 pairs a match), reuse the first reading's robot boxes and tracks, find red or blue plate-shaped patches inside each box, enlarge them 3× and read them. Boxes that overlap another robot are skipped. Reads are votes: a read only counts if it clearly matches one of the four teams in the match, and an alliance is settled when at least 2 reads agree and they outnumber the others 3 to 1 (`teams.plate_votes`).
- **Speed:** about 7 minutes a match here, about 10 minutes per worker on the Mac with 6 workers (`macjob/plates/`). All 147 Speedway matches done in about 5 hours, most of it on the Mac.
- **What it found:** plates settled 113 of Speedway's alliances. Where they did, the earlier names were right about 85% of the time; the rest were swapped (Qual 35, both alliances; Qual 63 blue; Qual 4 blue; and others).
- **Naming rule, tested:** hiding half of the plate-settled alliances, naming from plates plus looks alone got 77% right; keeping earlier names as anchors got 85%. So plates correct the alliances they can read and earlier names anchor the rest. Speedway now has 286 of 332 alliances named for sure (was 255) and a median of 6 matches per report (was 5).
- **Where it doesn't help:** Cornfield's camera looks straight down, so plates on robot sides barely show (1 read in a whole match). Great Lakes is 360p.
- **Also:** the "Gambler" tag (yellows are a big share of the cone colour on the robot, top sixth of teams, 2+ matches); plainer words ("Goal stops" instead of "Goals worked", "Mostly neutral Goals", "drawn with its own side at the bottom left"); team names under the numbers on replay cards.

### Nov 23 — the rest of Speedway day 2

- **All 117 day-2 qualification matches are in** (the last 61 read overnight and this morning). Your Mac read most of them (3 workers, 6–12 minutes a match), and the cloud worked from the other end of the list (2 workers, about 17 minutes a match). Each finished reading came here for tracking, robot looks and naming, and the Mac read team plates from the 1080p cuts right after.
- **Two downloads were broken** (Qual 138 and Qual 199: the file had no index, one only 4 MB). They were found by checking every clip with `ffprobe`, then downloaded again and read. A broken clip fails quietly (the reading just finds no field), so run that check before a batch.
- **The overnight gap:** the work only moves while Claude's turn is running, and the turn ended last night, so nothing was fed to the Mac for several hours. The morning run caught up.
- **Results:** Speedway now has 228 matches with replays, 395 of 450 alliances named for sure, and a median of 7 matches per team report (was 6). Every replay links to the YouTube stream at autonomous (421 of 421).
- **Checked live:** all 117 day-2 replays open with no errors.

### Nov 23 — Toggles: count real flips, not time nearby

- **Removed** everything built on time spent near a Toggle (the "Near a Toggle" meters, the Toggles % column, "Spends a lot of time at the Toggles"). A robot parked by a Toggle is usually defending it or scoring on the Goal next to it.
- **A flip** (`tools/toggle_flips.py`): the Toggle is seen changing colour during the match, a robot is touching it (within half a metre, from 2 s before to half a second after), and the new colour stays once robots move away. Changes under 4 s apart are one flip. The closest touching robot gets the credit.
- **Checked by eye** against match video, 4 frames per moment (3 s before to 4 s after):
  - single-match uploads (Highlander, Harbor Havoc, Blank's, some Speedway): 19 real of the 20 that could be judged, 3 couldn't be judged;
  - Speedway stream (1080p cuts): 20 of 20 real;
  - moments the rule throws out: 7 of 12 correctly thrown out, 3 real flips missed (two quick flips in a row, a flip to yellow, a lost robot — the first two are now handled).
  - A looser version (new colour just read twice) found 76 more but only about 13 of 17 judgeable were real, so it was not used.
- **Coverage:** the camera sees one or two of the four Toggles, so flips are a floor. 280 flips in 156 of 423 matches. The site never says a team "doesn't toggle".
- **Toggle runner** now means: at least 3 matches, 3+ flips seen, in 3+ different matches or in at least half of its matches. 13 teams (was 44, and 22 of those 44 were never seen flipping once).
- **Comes for your Toggles:** 2+ flips seen on the other alliance's Toggles. **Late:** most flips in the last 30 seconds.
- **Replay:** a seen flip lights that Toggle in the flipper's colour for about 2.5 s, the robot's label says "Toggled", and the play bar gets a mark.
- **Open question for Sagar:** the Toggle shows two colours from above (top face and the face toward the field). Which one is its set colour? Until that is answered the replay shows flips only, not which colour a Toggle is on.
- The old colour-change events in the replays (which also fired before and after the match during field reset) are replaced by these flips.

### Nov 23 (evening) — half-turned Toggles don't count

- Sagar: a Toggle only counts when the side facing the field is all one colour; a two-colour (half-turned) Toggle counts for no one.
- The Toggle reader already looks at the field-facing side and measures how much of it is one colour. A set Toggle reads 90–100%; half-turned ones read 50–70% (checked on the crops). Under 80% is now "split".
- **Old flips re-checked on video:** frames 3, 5 and 7 s after each flip, for the 175 flips whose video I could get (Speedway streams from the Mac, single-match uploads here). 143 ended fully set, 13 ended half turned and were dropped (`data/toggle_split.json`), 3 changed again, the rest couldn't be read. 267 flips remain.
- **Not re-checked:** the 105 Great Lakes flips. Their YouTube videos embed fine but would not download, and the downloader setting that might work was refused here, so they keep the earlier rule.
- **Future readings** store "split" instead of a colour (`readers.toggle_state`), and a change ending split is never a flip; the end-of-match Toggle owner also ignores split.
- **Replay:** after a seen flip the Toggle stays in the colour it was set to (red, blue or yellow) until the next seen change; Toggles never seen fully set keep the plain look.
- Toggle runner is still 13 teams (the dropped half-turns did not change who has it).
- **Half turns as a scouting signal** (Sagar's point: a team that leaves Toggles half turned can't control its toggling). Each "half" is kept per robot (`type: "half"` in the replays and `data/toggle_flips.json`). A report says "Has trouble controlling Toggles: left N of its M Toggle tries half turned" once N is at least 2 and at least a third of its tries. Today no team reaches that: the 13 half turns found so far are 13 different teams. Readings from now on record every half turn on a visible Toggle, so this will fill in.

### Nov 23–24 (overnight) — Highlander Summit from its two-day stream

- **What's in:** 177 Highlander matches now have replays from the stream (109 from day 1, 68 from day 2), on top of the single-match uploads that were already there. Where the same elimination match exists both ways, the site keeps the copy where the robots were seen best. Highlander has 310 of 375 alliances named for sure.
- **How:** the same steps as Speedway. Clips cut from the stream on the Mac, read on the Mac (a queue that picks up new matches as they're added), finished here (tracking, robot looks, naming), then team plates read on the Mac from 1080p cuts. All 193 windows got plates (177 of 188 tracked matches have plate reads).
- **Every replay links to the stream at autonomous** (Highlander added to `data/yt_starts.json`). Checked by hand on Qual 2, Qual 90 and Qual 150: each lands at 0:13–0:14 of autonomous.
- **Stream cut between fields.** In some windows the broadcast showed another field's match while this one was being played. A reading is kept only if, during its 2 minutes, the overlay names this match at least 60% of the time. Dropped: Qual 1, 6, 9, 17, 28, 36, 50 (and Round of 16 3-1, which has a single-match upload anyway). Tried again for Qual 36 and 50 with a fix that ignores other matches' clocks (`own_reads` in `vexvision/analyze.py`): Qual 36's autonomous was never shown, and Qual 50 only has driver control on screen with a score that doesn't match the official one, so both stay out.
- **Broken downloads:** three day-1 clips (Qual 38, 73, 87) came down incomplete because the Mac started reading a file while it was still being copied. Fixed by writing to a hidden `.part` file and renaming it when done (`fetch.sh`, `fetchc.sh`, `hd_fetch.sh`); all three were downloaded again and read.
- **Not in:** Finals 1-1 to 1-3 and Qual 137 (no window found in the stream).
- **Toggle flips:** 473 flips in 261 of 615 matches (201 of them from the Highlander stream). Spot check of 8 random Highlander flips on the stream video: all 8 are real changes. 6 of 8 clearly end in the colour the site says. The other 2 are on the Toggle nearest the camera, where you see two faces in two colours, so the colour is unclear. That's the same open question as before (which face is the set colour). Toggle runner is now 39 teams (was 13 before Highlander), because Highlander adds a lot of matches where the camera sees the Toggles well.
- **Mac disk:** 15 GB free of 461 GB. Highlander clips and 1080p cuts were deleted once done.
- **Team pages for stream-only teams:** a team seen only in event streams (no YouTube video with its number in the title) used to show "No Override video names this team yet" on its team page even when it had a scouting report and replays. Those team pages now show the report, the heat maps and the replay buttons. This affected many Speedway and Highlander teams.

### Nov 24 — Great Planes, GHOST Halloween, and the IPSD pilot

- **IPSD pilot (Sagar's next event).** The IPSD league has 21 teams (2360s, 8995s, 8780s). 12 already have scouting reports from Cornfield, Great Lakes and Lake Park video. The other 9 (8995M, R, S, Z; 8780B, C, D, F; 2360D) have only played at IPSD, which isn't streamed or uploaded anywhere. Plan: film the next IPSD night ourselves (one phone, high, whole field, one clip per match named by match number) and read it here. Illinois events in general are not livestreamed: only scattered single-match uploads exist (Niles West and Lake Park matches from 321H, for example).
- **Great Planes Signature (2-day stream):** 155 match windows found, all matching the official schedule. 140 replays are live after the other-field check. 258 of 278 alliances are named for sure (93%), the best of any event so far. A few matches were dropped because their autonomous was never labelled on the overlay (Qual 1, 20, 31, 50, 78, 104).
- **GHOST Halloween @ UT Austin (1-day stream, two fields, top-down camera):** 81 windows. The eliminations were read first (here on the cloud machine, from the end of the list), and the Mac reads the qualifications. The straight-down camera calibrates fine (about 0.9), but robots are rarely named for sure, because there are no readable plates from above. No plate reading for this event.
- **Smoky Mountain Forge:** its stream uses a low, wide camera with the field small in frame. Skipped for now.
- **Highlander half-turn re-check:** 199 Highlander flips were read before the half-turn rule reached the Mac. I re-checked them on stream frames 3, 5 and 7 s after each flip. The far Toggle (N) and the side ones read cleanly: 70 set, 0 half turned. The near Toggle (S) shows two faces to this camera, so its share can't separate "half turned" from "set". So the half-turn rule can't be applied to the near Toggle at Highlander, and nothing was dropped. This is the same open question as before (which face is the set colour).
- **Mac:** the reading code on the Mac was behind (half-turn rule, other-field clock fix). It's synced now, and the queue runs for 3 days instead of 12 hours. Stream addresses are refreshed after 4 hours (an expired one silently stopped the 1080p downloads for a while).
- **Feeding script** `vexvisionstuff/feed.sh` now feeds several events at once (event folders with `prefix`, `windowsN.txt`, `streamN.txt`, `noplates`), and `newids.sh` lists finished Mac readings. On this side, `work/ev_finish.sh DIR PREFIX` finishes them and runs the other-field check, which now also covers cloud readings.

### Nov 25 — Aiming at Worlds: the Signature events

- **The goal is Worlds.** Most Worlds teams play Signature events, and those are almost always streamed, so the plan is to read every Signature event with a stream. Upcoming Signature events are already in `tools/official.py` and `tools/catalog.py` (WAVE at WPI, Slugger, St. Andrews Bangkok, iSTEMn, PAS-VEX, LAUNCH, Sunshine Showdown, Sugar Rush), so each one can be read as soon as its stream goes up.
- **One World Signature @ UC Berkeley (Nov 21, 64 teams):** both days read, and 133 replays are live. The camera calibrates well (about 0.99), but its robots are small and far away, so plates almost never read (98 of 140 matches had none). Naming leans on looks: 138 of 266 alliances are named for sure. Dropped by the other-field check: Qual 10, 38, 58, 114; R16 3-1, 7-1, 8-1. The Final isn't in the stream window.
- **GHOST Halloween:** all 81 windows read, about 70 live.
- **Great Planes:** all readings in. The day-2 plates were stuck for a while (an expired stream address and the 1080p fetches losing their turn to newer events) and are being read now.
- **Not available:** Mall of America only has partial fan restreams, Harbor Havoc's stream is gone, and Smoky Mountain Forge's camera is low and far. Hong Kong may be in a "Hong Kong Open" stream (not checked yet).
- **Site now:** 952 replays, 421 teams with scouting reports.

### Nov 25 — Team pages and reports reworked for phones

- A friend tried the site on his phone and said the "go deeper" pages repeated the same things, some data seemed to be missing, and it wasn't clear which matches were used. The team page is now a short overview with one list of matches, and the report opens with what it's based on: matches played, on video and used, plus a line explaining every match left out. Each fact is said once, in the section it belongs to. Details in `docs/DESIGN.md`.
- Fixed a long-standing phone bug: the page could be dragged sideways because a table on the event prep page pushed the page wider than the screen.

### Nov 26 — Layout options to choose from

- Every area of the site was looked at for repeats and length on a phone. Six areas got other versions: event prep matches (each team once / one match at a time), the pick list (cards / short rows on phones), the team page (tabs / fold-out sections), the replay picker (search by team and event instead of a strip of 901), the frame reader (plainer robot list / folded away) and the event list (grouped). They're only switched on by the address (`?prep=c` and so on), so the normal site is unchanged. Comparison page: `options.html`.
- Left alone on purpose: the top of the home page, the ticker, the menu, the replay controls, the official results card, the notes box and the print layout.

### Nov 26 — Smoky Mountain Forge Signature read

- Both days of the stream (Alchemy Global STEM Institute, 720p only) were scanned: 218 of the event's 219 matches were found on the overlay, and 211 were read on the Mac queue in about 6 hours.
- 123 replays are live. The stream cuts between two fields, and one of them is filmed from a low camera with referees standing in front, so many matches on that field don't calibrate well enough (below 0.6) and stay off the site. The other-field check dropped nothing.
- No plate reading: the stream has no 1080p version. Naming relies on looks: 199 of 360 alliances named for sure.
- Qual 125 appears at the end of day 1 and again at the start of day 2; only the day 1 window is used.
- Hong Kong Signature has only short finals videos on YouTube (no full stream), so it stays out for now.

### Nov 26 — Phone layouts switched on

- Phones now use the chosen layouts: one match at a time in event prep, short pick-list rows, fold-out sections on the team page, a search for replays, the frame reader folded away and a grouped event list. Laptops are unchanged for now, and options.html shows which option each device uses.

### Nov 27 — Automations

- **Results refresh:** `.github/workflows/pages.yml` now wakes every 20 minutes. Around a tracked event (the day before it starts through two days after) it refreshes the official results from stats.2360arachnid.com every time; otherwise four times a day. It only commits and publishes when a result, schedule or rating actually changed (`tools/refresh_due.py`, `tools/results_changed.py`). Those commits come from github-actions[bot], so pull before pushing (post.sh does).
- **Site check before every publish:** `tests/site_check.py` opens the home page, an event prep page, a team page and a report on phone and laptop sizes, and stops the deploy on a script error, sideways scrolling, an empty page, or a drop of more than 2% in replays or scouting reports compared with the live site. Put `[allow-drop]` in the commit message when a drop is intended.
- **Always-on reading queue on the Mac:** `macjob/Install always-on queue.command` installs a background service (`com.vexvision.queue`, running `queue_service.sh`). It starts at login, restarts workers that stop, and keeps the Mac awake only while a match is waiting (`pending.py`). `Stop always-on queue.command` removes it. `Start queue.command` now does nothing if the service is installed.

### Dec 5 — Strategy study, and the Mac nudges the results refresh

- **What wins:** `tools/strategy_study.py` (alliance level) and `tools/strategy_teams.py` (each team compared with itself, judged against season ratings) match what robots did on video with official scores. Output in `data/strategy/`. Write-up: the doc "What wins in Override: strategies, teams and 2360A". Main findings: the higher-rated alliance wins 73% of matches. Beyond that, Center Goal time (+9 points per extra 10% of driver control), Toggle flips on the other side (+11 per flip) and time at the other alliance's Goals (+3) help, and camping your own Goals costs points (−2). 2360A does almost none of the helpful ones.
- **Results refresh nudge:** GitHub's 20-minute schedule was firing only a few times a day. The Mac's always-on queue now runs `macjob/nudge.sh` every 20 minutes, which starts the workflow with `source=mac`. A nudge refreshes only when `refresh_due.py` says so, and publishes only when results changed. A hand-started run still refreshes and publishes every time. Needs a fine-grained token (s1g6r/vexvision, Actions: Read and write) saved once with `macjob/Save GitHub token.command`; without it the nudge does nothing. Log: `macjob/nudge_log.txt`.

### Dec 6 — Deeper strategy study: the Toggle fight

- Rebuilt the analysis around how matches are scored at the buzzer. Main findings: losing your own Toggle at the end costs about 40 points beyond ratings (Signature and Cornfield agree); 46% of the steals that stick come in the last 20 s; full-time Toggle guards cost points; trips that reach a far Toggle add about 3 points each (about 8 late at local events). 2827S/2827A's Cornfield wins were checked frame by frame.
- Found that `tools/toggle_flips.py` only looks 122 s past the start of autonomous, so on streams with a long scoring pause it misses late flips, and `late` (t >= 90) is on the wrong clock. `tools/timeline.py` puts everything on the match clock. The site's flip counts still use the old window; fixing toggle_flips is a to-do.
- Toggle colour is read wrong on some walls of some streams (the camera sees the back of the Toggle). Those walls are now detected and skipped in the study (see tools/strategy/common.py). The site's Toggle facts don't skip them yet.
- The old scouting report's Midfield ending (average position over the last 10 s) misses robots that arrive late. 2360A parked in 3 of 7 Great Lakes matches.

### Dec 6 (overnight) — The Toggle fight on the site

- `tools/toggle_flips.py`: reads the whole match (it stopped 122 s after autonomous started, so late flips on streams with a scoring pause were lost), drops readings while a robot is within 70 cm of the Toggle, finds walls the camera reads backwards (impossible colours in autonomous) and skips them, takes Cornfield's top-down Toggle reads (`data/strategy/toggles_topdown/`), and writes each replay's Toggle colours over time (`toggles`).
- `tools/scout_report.py`: per match the robot's role (locker/guard/raider/scorer), trips to the far Toggles with start/end times, where it is at the buzzer (last 2 s, not the old 10-s average), its own Toggles in autonomous and at the buzzer, which trips took the Toggle, and when its own Toggles were taken and taken back. Per team in `sections.fight`.
- `tools/strategy_site.py` writes `site2/data/strategy.json` (league numbers for How it's won and the match-plan risk line). Added to rebuild.sh after scout_report.
- Site: Toggle fight section on reports (and the phone fold-out), Toggle strip + steal list + quadrant flash in replays, Toggle plan per match in event prep, Toggle trips sort in the pick list, and the new How it's won section.

### Dec 6, early morning: last-seconds planner
- How it's won now has a planner: set each Toggle (yours, theirs, neither), the yellow halves in each quadrant, the Center Goal and who's parked, the score and the time left. It tries every way to use your free robots and gives the chance each leaves you ahead, plus the other alliance's best move if you don't answer.
- Rates come from tracked matches: a trip to the other Toggle took it 21% of the time with 0:25 to 1:00 left (66% of those held) and 9% in the last 25 s (78% held).
- New number in strategy.json, `retakes`: once a Toggle changes hands, it came back 62% of the time with more than 0:45 left, 48% between 0:45 and 0:20, and only 10% in the last 20 s (476 changes).
- Model limits written on the page: every free robot on both sides is assumed to keep scoring at the rate you set; a spread of 6 + 0.3 × seconds left stands in for the usual back-and-forth; parking assumes the robot gets in.
- Planner, second pass: a switch for whether the other alliance just keeps scoring or answers with the move that hurts each plan most (their moves land after yours, so a retake beats a steal). The default field now starts with nobody parked. The scoring default comes from the median alliance score (70 a match, so about 9 points per robot in 30 s). When a parking plan comes out on top, the note says tracked matches only show about +2 points for ending parked, so the setup is worth checking.
- Toggle plan in Event prep: step 3 now says the robot that stays home should be scoring near your Toggle by 0:25, because late steals rarely come back.
- Planner, third pass: four example setups to try, and the field cards light up gold where the best plan acts and red where the other alliance's best reply hits. Rules of thumb under it came from `tools/strategy/planner_sweep.py` (same model in Python, swept over margin, time, Center Goal yellows and quadrant loads). Parking comes out on top in most close setups because it's near-certain. Tracked matches show parking nets only about +2, about the same as a late trip (+2.2), so the rule says so.
- Toggle plan step 4: how often each opponent ended parked, and what that means for the Midfield count.
- Replay: a live Midfield count in the corner of the stage (robot middles inside the taped square), with who would get the Center Goal's yellows. The square tints in the leader's colour from 0:25 left. Rules checked against the official Override page: 8 points per robot in the Midfield, and the Center Goal's yellows go to the alliance with more robots there.
- Fix: trip success counted trips to a Toggle that already showed the raider's colour, which can't take it. Those are now left out of the attempts. Overall 140 of 546 trips took the Toggle (26%, was 21%); in the last 25 seconds 18 of 140 (13%, was 9%). Held-to-buzzer counts didn't change. Planner and charts read the new numbers; the rule of thumb now says about 1 time in 8.
- Fix in `tools/strategy_site.py`: the win-curve slope was named `k`, and later loops reused `k` as a counter, so every "ratings expected" figure computed after them (the Toggle-at-the-buzzer chart) used the wrong slope. Renamed to `kfit`. Kept: expected 55% (was shown as 60%); lost: expected 43% (was 40%). Points-vs-rating numbers didn't change, since they use the points-per-rating fit.
- How it's won: two new charts. "Late steals stick" (how often a Toggle came back, by time left when taken). "Winning the Midfield count" (alliances with more robots there at the buzzer beat their ratings by about 3 points; fewer, by about −3).
- Local vs Signature, Toggle fight: late trips work about twice as well at local events. In the last 25 seconds, 10 of 52 local trips took the Toggle and 8 held (15%), against 8 of 88 at Signatures (6 held, 7%). Local teams also take stolen Toggles back less: 57/42/6% by time left, against 65/52/12% at Signatures. `strategy.json` now has `trip_success.by_level` and `retakes_level`, and the planner has a "Rates from: Local / Signature / All" switch (default local). Local samples are small (52 late trips, 36 late steals).
- `tests/planner_check.py`: checks the site's planner against `tools/strategy/planner_sweep.py` on six setups (both must pick the same plan with the same chance). Passes.
- Event prep print: match cards may now break across pages (their plans, team cards and headers still don't), and a match header never sits alone at the bottom of a page. Cornfield prep for 2360A went from 23 printed pages to 18.
- Planner: a "Parking works: every time / 4 in 5 / 3 in 5" switch (both sides), saved in shared links. Swept again with parking at 80% and 60%: parking still wins close matches; with 60% and a lead of 20+, scoring is as good. Rule 1 now says so.
- Guarding, measured: for a Toggle an alliance still had with 0:25 left, when the other alliance came near it (1 s within 1 m), it was lost at the buzzer 22% of the time with nobody of its own near it, and 12% with one of its robots near it for 5 s or more (105 and 121 cases). With no threat, guarded Toggles were lost a little more often (16% vs 6%, small samples), so guard only when a steal is coming. In `strategy.json` as `guard`.
- Planner: "Guard your … Toggle" is now a move (a robot that doesn't score, and their steal on that Toggle works about half as often, from the numbers above). It only matters when the other alliance answers; the sweep picks it when you're up 20+ with loaded quadrants. The Python sweep has the same move and the check still agrees. Rule 3 now says when to guard. In answer mode, "ends about" is now the case where your moves work and theirs miss.

### Dec 6, morning: parking is the last move (Sagar's correction)
- Sagar pointed out parking is a last-5-to-2-seconds move, not a last-15-seconds job: a Toggle over five yellow halves swings 100 points, so the Toggle fight comes first and robots drive into the Midfield at the very end.
- Planner now gives each robot a job (score, flip, take back, guard) and then lets any robot that isn't guarding also park in the last 5 seconds, costing only those seconds of scoring. "Keeps scoring" became "Plays like most teams": scores, and parks as often as tracked robots do (15%). The Python sweep got the same changes; the planner check still agrees on all six setups.
- Rules of thumb rewritten: Toggles first and park last; behind against a team that answers, go for Toggles and then park; ahead, keep scoring and park at the end. Event prep step 4 is now "Last 5 to 2 seconds".

### Dec 6, morning: How it's won comes off, Game plan goes in (Sagar's call)
- Sagar felt How it's won took too much space. Removed the section, its nav link and `js/strategy.js` (in git history if wanted). The smaller Toggle features stay: replay Toggle strip and Midfield count, the Toggle fight on reports, the Toggle plan in Event prep. `strategy.json` stays, since those use it.
- New "Game plan" tab (`#plan`): put in your team, partner and two opponents, or pick one of your matches from the list. It shows the Toggle plan, each opponent's Toggle habits with the top tips for playing them, your partner's line, the season-rating odds, the six last-seconds rules, print and a copy-link button. Links: `#plan-ME-PARTNER-OPP1-OPP2`. Each Event prep match has a "Game plan" link, and a report's "Plan a match against X" fills in that opponent.
- `strategy.json` now carries `win_slope` (the season-rating win curve) for the odds line.
- Leftover CSS for How it's won is still in index.html; it styles nothing now and can be cleared later. (Cleared Dec 19: 272 selectors that only matched removed markup, about 18 KB. Full-page screenshots of the main views match before and after.)

### Dec 6, midday: what to score where (research)
- Rules read (manual v2.2, Q&A 3175, 3179): every Pin has two coloured halves and each visible half scores (5 for your colour, 10 for an owned yellow half). A half nested in a Cup's gray half doesn't count, so each Cup between two Pins hides one half. The pin set is 20 red/yellow, 20 blue/yellow, 19 yellow/yellow and 4 red/blue. Neutral Goals can be added to by either side but never emptied; Alliance Goals can't be touched by the other side. No placing on the Midfield Goal in the Endgame. A robot counts in the Midfield if any part is over the taped square (our tracker uses robot middles, so it undercounts).
- From tracked matches: own Toggles at the buzzer were kept 60%, lost 31% and neutral 9%. By opponents' combined trips: kept/lost 73/14% (under 2 trips), 70/22% (2–3), 58/35% (3–4), 45/44% (4+). So a yellow half in your own quadrant is worth 6.0, 4.8, 2.3 and 0.1 points. With a guard when they come: 7.2, 6.8, 5.6 and 4.2. Against most opponents, your colour's sure 5 beats yellow unless you guard.
- Game plan now opens with "What to score where" (your quadrants, Center Goal, their quadrants, neutral Goals), with Cup-side instructions, and shows the autonomous routes. `strategy.json` risk rows now carry `kept` and `neutral`.
- Outside views: 471B (Speedway winners) say fighting for Toggles is a losing game and they stack instead; a public strategy simulator says contesting the late flips wins at every level. Our data sides with the Toggle fight overall, but the colour finding shows why stacking your colour is safer than stacking yellow.

### Dec 6, afternoon: reading what's on the Goals, and the calls (Sagar's ask)
- Sagar: strategy depends on whether the other side stacks yellow. If they do, score your colour and go for their Toggle late; and compare robots by speed and build so we know when to switch plans.
- New `tools/goal_colours.py` reads which Pin colours show on each Goal in the 4 seconds after the buzzer, from the local top-down streams (Cornfield and Great Lakes, 142 matches). It looks along the line a stack leans in each stream (measured by hand from standing stacks: Cornfield leans away from a point near the bottom middle of the frame, Great Lakes from a point far below it) and counts red, blue and yellow pixels. Writes `data/strategy/goal_colours.json`.
- Hand check on 24 random Alliance Goal crops: under 20 yellow pixels a frame never meant yellow on the Goal (loose Pins, robots, people); 20 to 45 was right 5 times in 8; over 45 was right 8 in 8. A visible yellow half is about 20 pixels, so counts are rough. Checked against official scores, the match-level count is weak (correlation 0.16), so it's used as a habit across matches, not a score.
- Only an alliance can place on its own Alliance Goals, so yellow there is that alliance's choice. Per team (58 teams with 3+ local matches): matches with yellow on its own Alliance Goals, and usual yellow halves in each of its quadrants. Most of it goes on the left Alliance Goal, next to the loading station. Example: 2360A's alliances had yellow there in 12 of 18. Reports carry this as `sections.goals` and one sentence in the summary.
- Game plan gets three new cards. "The calls": for each of their quadrants, the yellow usually left there, the swing for taking that Toggle (20 points of margin per yellow half), and whether a trip pays. Local last-minute steals stuck 20 times in 129 (about 1 in 6) and a trip costs about 20 seconds of scoring (from the alliance's usual score), so a trip pays from about 3 yellow halves. Plus when to go (from their retake habit and local retake rates), your own exposure, and a four-item "at 0:45, look up and count" checklist. "Speed check": top speed, cruising speed, seconds between Goals and Goal visits for all four robots, with a line on who wins races. "Robots like yours": the 40 robots closest in speed, scoring pace and rating, and how each way of playing did for them against their ratings, with inputs for a new robot's numbers.
- Speeds in reports are in metres a second (the field names say fps); the site converts to ft/s.
- `tests/planner_check.py` removed with the planner it checked. site_check now requires the three new cards.

### Dec 18: reading the field at the buzzer, and a stack reader taught on rendered Goals (after Parallax)
- Sagar shared Parallax (FRC team 2102's open-source vision scouting). Its main lessons: test against real answers, and train on simulated frames whose right answer is known. Their code is AGPL; none of it is copied here, only the ideas.
- **The check we never had.** Every vexvision scoring number was compared with official alliance scores (2,252 alliance-matches). Counted placements lined up at r = 0.07 and Goal visits at 0.07; the Dec 6 end-of-match colour count at 0.20 on matches it wasn't tuned on. Team-level visits per match still track season rating (0.40), and so does top speed (0.44), so speed and "robots like yours" stand; per-match scoring credit does not.
- **Limits found.** Cornfield's overhead camera can't see a Pin's lower half inside a Goal, and local streams never show a live score (the overlay numbers next to team names are rankings), so the only answer key is each alliance's final official score. Great Lakes' wide lens bends the field, so its recovered 3D camera is wrong for heights; everything below works in the picture instead.
- **`tools/end_state.py`** reads, in the 3 seconds after the buzzer: each Goal (found with the Goal detector and matched to its name, then the strip above it), the four Toggles (the largest wall-shaped red or blue blob where each Toggle bar sits, with windows slid back inside the frame for the wide lens), robots in the Midfield, and the autonomous bonus (the overlay's big alliance box shows the word BONUS for the winner; the word takes a bite out of the box's colour). Writes `data/strategy/end_state.json`. Checked by eye on three matches: all visible Toggles right.
- **`tools/stackreader/`**: `crops.py` cuts an upright 64x128 strip above each detected Goal; `sim.py` renders practice strips (Goal, random stack of Pins and Cups, loose Pins, robot-like clutter, blur, JPEG) labelled with the scoring rule (a Cup's gray end hides the Pin half it faces); `train.py` trains a small CNN on 30,000 of them (CPU, about 45 minutes); `finetune.py` then teaches it real strips; `apply.py` runs it on every strip (two frames after the buzzer, averaged) into `data/strategy/stacks.json`.
- **Hand labels.** 229 real strips labelled by eye (visible red, blue and yellow halves on the stack), in `data/strategy/stack_labels.json`. Held out by match in 5 folds, agreement with the hand labels (correlation, red/blue/yellow):

  | Reader | Red | Blue | Yellow |
  |---|---|---|---|
  | Colour count in the strip | 0.73 | 0.79 | 0.61 |
  | Rendered strips only | 0.20 | 0.36 | 0.16 |
  | Real labels only | 0.84 | 0.88 | 0.75 |
  | **Rendered, then real (adopted)** | **0.92** | **0.88** | **0.83** |

  Rendered practice alone doesn't carry over to the stream, but as a starting point it beats training on the 229 real strips from scratch, most on yellow.
- **Against official scores** (278 local alliance-matches, held out by match, fitted on the rest): no Goal reading (Toggles, Midfield, bonus) r = 0.64; colour count 0.72; stack reader 0.75 (MAE 19 points, sd 39). With no fitting at all, just the game's point values on what was read, r = 0.74; the reading comes to 41 points against an official 58 on average, the gap being halves hidden inside Goals and Cups and robots the tracker misses in the Midfield. Cornfield explains better than Great Lakes.
- **Why it mattered:** the colour count was missing tall yellow stacks. On 2360A's own Alliance Goals it said "rarely leaves yellow"; by eye and by the stack reader, 2360A's alliance ends with yellow there in 10 of 16 local matches.
- Reports' yellow-habit line and the Game plan's calls now use the stack reader. The calls gain a "Close call: go if you count N or more at 0:45" middle verdict, and say the halves are the ones the camera can see.

### Dec 18, evening: more labels, and credit for what each robot scores
- **180 more hand labels** (409 in all), picked where the reader was weakest: tall stacks, Great Lakes, and strips where the model disagreed with its own mirror image. Retrained the same way (rendered, then real). Held out by match on the larger, harder set: red 0.88, blue 0.93, yellow 0.88. The first model scored 0.90 / 0.91 / 0.87 on the 180 new strips but with larger errors (0.20 / 0.26 / 0.38 halves against 0.14 / 0.15 / 0.28). Against official scores the two are within noise (0.74 vs 0.71 with the game's point values), so `apply.py` averages both (`models/stackreader.pt`, `models/stackreader_v2.pt`): 0.73, reading 45 points against an official 58.
- **Through the match.** `tools/stackreader/timeline.py` reads every Goal every 2 seconds in autonomous and driver control (142 matches, about 25 seconds each on the cloud machine). `credit.py` smooths each colour's count into a never-decreasing series (scored Pins can't be taken off neutral Goals, and the other side can't touch your Alliance Goals) and credits each rise to the closest robot at that Goal in the 8 seconds before (only the owning alliance for an Alliance Goal). 7% of rises had no robot near. Output: `data/strategy/credit.json`.
- **Checks.** Per team (59 teams with 3+ matches), credited points a match against season rating: r = 0.70. Goal visits on the same matches: 0.31. Per alliance, credited points against the official score: 0.53 (credit doesn't include Toggles, the Midfield or the bonus). Within an alliance, the higher-rated partner got more credit in 59% of 263 matches.
- **On the site.** Reports get "What it scores" under "Which Goals it goes to": halves a match by colour and how the team ranks among the 40 local teams we can read, with a note that counts run low and are for comparing teams. The summary gets one sentence. Game plan cards get a chip: "scores about N Pin halves a match on video (M yellow)". The report's "rather than what it scores" caption is reworded.

### Dec 18, night: when teams score, and what the video can't say about autonomous
- Each credited rise now keeps its time on the match clock (`credit.json` `events`: time, Goal, colour, halves). Across 51 local teams with enough scoring seen: 9% of credited halves come in autonomous, 54% in the first 45 seconds of driver control, 21% in the next 30 and 15% in the last 30.
- **Autonomous bonus check (not shipped).** Predicting the overlay's bonus winner from Pins added during autonomous was right 18 of 30 times from credited rises, and 34 of 51 from the stacks before and after autonomous (67%), with many matches too close to call. Autonomous scores also depend on Toggles set in autonomous, which this doesn't read. Too weak to show as bonus odds, so it stays out.
- Reports: "Saves a lot of its scoring for the end" when at least 35% of a team's credited halves come in the last 30 seconds (5 of the 40 teams).
- Game plan: the Speed check's last column is now Pin halves scored a match (from video) instead of Goal visits, which barely tracked scoring. The calls gain a "Scoring race" row comparing the two pairs' credited Pin points, with a note to read the gap, not the totals.

### Dec 19, overnight: Signature matches on the Mac
- Sagar gave full permissions for the night. The stack reader now runs on the Mac through the always-on queue service: `pending.py` (run by the service every 5 minutes) starts `macjob/stackjob/start_stacks.py`, which keeps six `mac_stacks.py` workers going while matches are left. Each worker downloads one Signature match from its YouTube stream (positions from `data/yt_starts.json` and each match analysis), reads every Goal every 2 seconds and the field at the buzzer, saves the readings and deletes the clip. Copies of both scripts are in `tools/stackreader/mac/`. A file named STOP in `macjob/stackjob` stops the workers.
- 1,004 Signature matches queued (Speedway, Smoky Mountain, Highlander, Great Planes, One World, Harbor Havoc and single-match uploads). About 3.6 matches a minute with six workers; YouTube refuses a download now and then and the worker fetches a fresh address and tries again.
- **Signature streams are side-on and stacks run taller.** 159 Signature strips labelled by hand. Held out by match, agreement with the labels (red/blue/yellow): the local models 0.83 / 0.79 / 0.72 (they read yellow too high); a model tuned with the Signature labels on the usual strip 0.90 / 0.88 / 0.72; on a strip 8 Goal boxes tall instead of 5.6 (`crops.TALL`) 0.83 / 0.84 / 0.75. The Mac stores the average of those two tuned models as `goals_sig` beside the usual reading, and the import uses `goals_sig` for these matches. The first 215 matches (read before the tuned models existed) are being read again; their older readings are kept in `stackjob/out_v1`.
- First check on 115 Signature matches: credited Pin points per alliance against the official score, r = 0.46 (local: 0.53).
- **First Signature results (139 matches read with the tuned reader).** Rules-only score from the buzzer reading against official scores: local models r = 0.56, Signature-tuned 0.59 (276 alliances). Credited Pin points per alliance against official: 0.50. Per team (79 Signature teams with 3+ matches), credited points against season rating: 0.55; all teams together (138): 0.63.
- **Streams miss different shares of Pins.** `tools/stackreader/source_scale.py` compares, per alliance, the official score minus Midfield and bonus with the Pin points read at the buzzer. Official is 1.78 times the reading at Cornfield (overhead, lower halves hidden), 1.19 at Great Lakes, 1.81 at Signatures (side-on, stacks behind stacks). Ranking teams on raw counts put Great Lakes teams ahead of Cornfield teams for no reason, so `scored.pts` is now scaled by these numbers (`data/strategy/credit_scale.json`); the raw value stays as `pts_seen`, and the half counts shown on reports are still what the camera saw.
- **Does it predict matches?** Leave-one-match-out, each team's scaled credited points from its other matches: the pair with more points won 67% of 156 matches; season rating picked 83% (rating includes the match itself, so it has a head start). Together they did no better than rating alone. Scoring from video is a scouting detail (who scores, what, when), not a better predictor than ratings.
- **Report:** a strip under "What it scores" shows when in the match each team adds its Pins (autonomous, first 45 s of driver, next 30 s, last 30 s). **Calls:** "When to go" now adds a line when the opponents keep stacking late (28%+ of their Pins in the last 30 s: a quadrant grows after the 0:45 count, so lean toward going on a close call) or stack early (12% or less: the count is close to the final).
- **Yellow in each quadrant now includes Signature matches.** `tools/stackreader/sig_stacks.py` turns the Mac timelines' last 2.5 s into `data/strategy/stacks_sig.json`, and `goal_colours.from_stacks` adds it to the local buzzer readings. Teams with a yellow-habit line went from 58 to 124, so the Game plan's Toggle rows ("Their right Toggle", "Their top Toggle") now have numbers for many more opponents. Wording that said "local" now just says matches.
- **YouTube pushed back.** About 290 matches in (10:00 UTC), YouTube started answering with its "confirm you're not a bot" check, first now and then and then on every request. The job was paused (STOP file) to let it cool off. The workers now space out requests: two workers instead of six, 25 s between matches, minutes of back-off after a bot check, and a match whose download fails in three runs is skipped (`fails_K.json`) instead of being marked done after one. Downloads only resume on their own schedule; no browser cookies or accounts are used to get around the check.
- **Replay: who scored what, as it happened.** Under the Toggle strip, a "Pins scored" panel shows one row per alliance with a dot each time a Goal's stack grew, coloured by the Pin half and sized by how many halves; a running tally ("so far on video") follows the playhead, and the bigger placements by named robots are buttons that jump the replay there. Data: `site2/data/scoring.json` (133 KB, 424 matches) from `tools/stackreader/scoring_site.py`, which joins rises on the same Goal and colour less than 5 s apart and names a robot only when its name is sure. This is the Parallax idea (score from video, per robot) on our footage.
- **Credit fix:** a red or blue half is now credited only to a robot of that alliance (only the 4 red/blue Pins can put the other colour up). In `cc-sf2-1` a blue half had gone to 2360A on the red alliance. Alliance credit against official scores went up slightly (local 0.533 to 0.541, Signature 0.471 to 0.477); rises with no robot near went from 9% to 11%; team level unchanged at 0.57.
- **Report: "Watch it score".** Under the timing strip, up to three buttons open the replay of a team's biggest scoring matches, 5 s before its biggest placement (`scored.watch` in reports.json: match, replay time, match clock, halves).
- Fight line (Game plan and Event prep opponent cards) now gives Pin points on the shared scale and the yellow share, instead of raw halves that weren't comparable across streams. Check: across 162 teams with a report and a season rating, scaled points vs rating r = 0.61, raw 0.61 (most of these teams are from Signatures, where the scale is the same for everyone; the scale matters for comparing Cornfield with Great Lakes teams).
- Mac back to three workers at 12:04 UTC after an hour with no bot checks at two.
- Pick list: new "Pins on video" sort, and a "N Pin points a match" tag on each scouted team.

### Dec 19, end of the overnight run (18:15 UTC)
- 826 of 1,004 Signature matches read on the Mac and shipped, plus the 142 local matches: 968 matches with scoring credit. Teams with a "What it scores" section: 328 (was 60 at the start of the night); teams with a yellow-per-quadrant line: 427 (was 58).
- Credited points against season rating: 0.58 across all 442 teams with 3+ matches, 0.54 for the 384 Signature teams. Alliance credit against official scores is about 0.5. Stream scale: Cornfield 1.78, Great Lakes 1.19, Signatures 1.73.
- Tried and dropped: a wider search for the scoring robot (10 s back, 1.5 m) cut "no robot near" from 11% to 6% but didn't improve any check, so it stayed at 8 s and 1.2 m.
- The Mac keeps going on the last ~180 matches with three workers (no bot checks since 10:11 UTC). New readings reach the site only when a session runs `tools/stackreader/after_pull.sh` on a fresh `macjob/export.tgz`. A file named STOP in `macjob/stackjob` stops the workers.
- **Calls: "Who scores for them".** When both opponents have scoring read, the Game plan says whether one of them carries the Pins (62%+ of the pair's points), and where it puts them (own Alliance Goals, neutral Goals, Center), so you know whose way to get in. Reports carry `scored.where` (share of credited halves on own Alliance Goals, neutral Goals and Center).

### Dec 19, afternoon: all Signature matches read
- All 1,004 queued Signature matches are read (20:35 UTC); the four downloads that failed once came through on a later run. With the local matches, 1,146 matches have scoring credit. Teams with "What it scores": 351; with a yellow-per-quadrant line: 437.
- Credited points against season rating: 0.59 over 445 teams with 3+ matches (Signature teams alone, 387: 0.55). Stream scale unchanged (Cornfield 1.78, Great Lakes 1.19, Signatures 1.73).
- The Mac workers stop by themselves now that the queue is empty (`start_stacks.work_left()` is false), so nothing keeps running.

### Dec 19, evening: checking the credit against the video
- `tools/stackreader/audit_credit.py [n] [seed]` cuts frames 4 s before, 1 s before and 2 s after a random sample of credited placements at local events, with every tracked robot boxed and named (the credited one in white), so a person can judge each one.
- First sample (36): about 28 clearly right, 3 clearly wrong, the rest unclear. The wrong ones shared a cause: a robot of the other alliance sitting on the Goal disturbs the reading, and since a red or blue half can only be credited to that alliance, the credit went to a teammate far away.
- Fix in `credit.py`: for a red or blue half on a neutral Goal, if the nearest robot of the right alliance is more than 600 mm off and a robot of the other alliance is at least twice as close, nobody gets the credit. Aggregate checks barely moved (alliance vs official 0.541 to 0.542 local; teams vs rating 0.59), which fits: it removes a few wrong credits rather than shifting totals.
- Second sample after the fix (24, different seed): about 20 clearly right, 1 clearly wrong, 3 unclear. Over both samples, roughly 4 in 5 credited placements can be confirmed by eye as the right robot and about 1 in 15 are wrong; the rest are too blurry or crowded to judge.
- Still wrong sometimes: Great Lakes' wide lens puts a few robots in the wrong place on the field, so the nearest robot isn't always the one at the Goal in the picture.
- **Credit now asks the picture first.** For each rise, the robot whose box comes closest to the Goal's base in the picture over the 8 s before (in box sizes, with a small penalty for time away from the rise) gets the credit if it is within 0.6 box sizes; otherwise it falls back to the nearest field position. Where the two disagreed (53 of 478 sampled placements), the picture was right about 5 times to the field's 2 when checked by eye, mostly at Great Lakes where the wide lens bends field positions. Teams vs season rating went 0.59 to 0.60 (halves 0.61); alliance vs official unchanged.
- Third sample after both fixes (24 placements): 21 clearly right, 2 unclear, 1 wrong. Across the three samples, the share confirmed right by eye went from about 78% to about 88%.

### Dec 19, evening: reading the Game plan as a whole
- Read a full plan (2360A & 2360C vs 8995H & 355T) end to end. Two fixes:
  - "What to score where" said to guard the quadrant the opponents don't come for, while the Toggle plan and "Your Toggles" said to watch the one they do. Now it says yellow is safest in the quadrant they rarely come for, and goes in the other one only if a robot will stay near that Toggle; "Your Toggles" says when your usual yellow quadrant is the one they come for most (`hotSide()` shared by both).
  - A yellow half worth 5.9 was called "less than your colour's 5". When it is between 5 and 6 it now says "barely more than your colour's sure 5, and it can swing to −10" (the bar for recommending yellow is 6).
- Toggle names now follow one rule everywhere: name the Toggle as you see it from your side ("their right Toggle"), then say whose quadrant it guards ("their own left quadrant"). The calls already did this; the Toggle plan and the report's busiest-Goal line named it from the other side first ("their left Toggle (your right one)"), so the same Toggle had two names on one page.
- Scoring race: when Pins on video and season ratings disagree by a lot (10+ points one way, ratings 55%+ the other), it says so instead of quietly contradicting the odds at the top: either the points come from somewhere else (Toggles, Midfield, autonomous) or the video misses some stacking.
- Reports: where scoring is read, the weak "Busy at the Goals" meter and "One of the busiest robots at the Goals" line are dropped (Goal visits barely track scoring; 8995H read as busier than only 7% of robots while scoring more than 94% of teams).

### Dec 19, evening: matches with no stream (phone videos)
- 32 of the 68 teams registered for Great Lakes #2, Cornfield Winter and State have no report, and none of them has any unread video: they only play at events nobody films. The only way to cover them is to film those events.
- `tools/phone_match.py VIDEO --id ... --red A,B --blue C,D --auton S --driver S` reads a clip with no overlay. `analyze.reason` takes the two start times from `P["times"]` when given.
- Why the times are asked for: finding autonomous and driver starts from robot motion alone (tried on ~250 matches with known times, several rules and thresholds) got both within 2 s only about 32% of the time; the tracked paths are too jittery before the match and the pause length varies (10 to 18 s).
- Check: cc-qual31 with the stream's title bar and score panel blanked out, read as a phone video with the two times: tracks match the stream reading closely (red robots about 1 cm apart on average, blue 18 to 47 cm). Names come out undecided from a single clip, as with streams; the cross-match naming step settles them.
- `docs/FILMING.md`: how to film a match so it reads well.
- Event prep: a "No usable video yet" box lists the teams at the event we have nothing on (13 of 36 at Great Lakes #2), with a one-line filming ask. Scanner still 29.

### Dec 19, night: Toggle timing checked against the video
- `tools/audit_toggles.py [n] [seed]` cuts frames 3 s before and after a sample of changes in the replays' Toggle colours, with robots boxed.
- First sample (24 of 262 changes): where the Toggle could be seen, the direction was right about 85% of the time, but about a quarter of changes were already showing the new colour 3 s before their recorded time. Cause: readings are ignored while a robot is within 70 cm of the Toggle (robots carry red and blue parts), so a steal only registered once the robot drove off.
- Fix (`toggle_flips.settle_times`): a change that follows a stretch of unread readings is moved back to the flip seen at that Toggle in that stretch, or else to the first moment in it a robot was touching the Toggle. 68% of changes moved earlier, median 2.5 s. Same sample after the fix: every visible change shows the old colour 3 s before and the new one 3 s after; 2 of 24 are still read the wrong way.
- What moved: steals in the last 20 s went from 37% to 27% of steals (many "late" steals had really happened earlier). Taken Toggles came back 60% / 44% / 8% (more than 0:45 left / 0:45 to 0:20 / last 20 s), was 62% / 48% / 10%; local 51% / 40% / 7%, was 57% / 42% / 6%. The calls read these live; the strategy doc's numbers are updated. The advice doesn't change: decide at 0:45, be on it by 0:30, and be near your own Toggles before 0:20.
- Lens: fitting a lens model to the Goal positions in 14 Great Lakes matches barely improves the fit (median error 3.8 px to 3.6 px), so positions near the Goals are fine; not worth re-tracking all Great Lakes clips. Scoring credit uses the picture anyway.
- **Autonomous bonus from the official results.** Each event's AP is 12 per bonus won (6 for a tie), over qualification matches (played minus eliminations), so AP / (12 × qualification matches) is how often a team's alliance won the bonus, for every team, filmed or not. Checked against the bonus boxes read off the stream overlay: r = 0.70 over 462 team-events (video 44% vs official 48% on average; video also counts eliminations). On the site: a meter in the report's Autonomous section (2360A: 80% of 28 qualification matches, better than 97% of teams), an "Autonomous bonus" row in the calls with each team's share and what to do about it, and an "Auton bonus N%" tag in the pick list.

### Dec 19, late: the cloud workspace was reset
- At about 23:10 UTC the cloud workspace was replaced and `/home/claude/work` (raw readings, local clips, stack timelines, labels sheets) was lost. The site and everything committed were not affected.
- `tools/restore_raw.py PERC_DIR RAW_DIR`: re-runs tracking from the Mac's perception logs (about 1 s a match) and copies each robot's name from the published replay (closest path on the same alliance, within 40 cm). Restored 932 of 1,163 matches (94 of 142 local, 848 of 1,004 Signature). Signature stack timelines re-imported for those 848.
- `credit.py` now keeps earlier credit for matches it can't redo, so a partial workspace never drops data from the site.
- The Mac now holds a backup of `work/raw` and the stack timelines (`macjob/restore/work.tgz.00`, `.01`; join and untar).
- 117 of the 231 missing matches still have clips on the Mac (mostly Cornfield and Great Lakes), and are queued on the Mac's always-on queue. The other 114 (Signature stream windows read by cloud workers) have no clip left; their credit and reports stay as published.

### Dec 19, evening: one page at a time (Sagar: too much on the first page, overload on a laptop)
- The site was one 23,400 px page: hero, replay, frame reader, teams, Game plan and Event prep stacked, with Event prep filled in for 2360A at Cornfield and every one of its matches fully open (13,600 px) plus the whole pick list (3,700 px).
- Each menu item is now its own view (`setView`, `body[data-view]`); links and replay buttons switch views. The menu marks the current one; phones get the same links as a scrollable row under the bar.
- Laptops take the layouts phones already used: Event prep shows one match at a time (the Q7 / Q13 ... strip switches between them, next match first), replay picker is search-first, team page sections fold. The pick list keeps its table on laptops and the frame reader stays open on its own page.
- Pick list: the top 12 teams (plus yours) with "Show all N teams"; Auton bonus, Pins and Toggle trips are now number columns instead of a pile of tags, with one play-style tag per team. The spreadsheet download still has every team.
- Event prep opens on 2360A's next event (or the saved team's), not Cornfield.
- Laptop-height screens (≤950 px tall) get less space above section headings and smaller event and team titles.
- Heights at 1366×768: Event prep 18,584 → 3,435 px; Game plan 4,431; report 6,183; home (hero + replay) 2,930.
- Replay thumbnail sheets re-encoded at 1280 px (they show as 64 to 150 px thumbnails): 10.8 MB to 5.5 MB in the repo, about half the download on the home page.
- Startup: all data files now download at once instead of one after another, and the per-match Goal visit lists the site never reads are dropped from reports.json (6.5 to 5.2 MB). App ready on a fresh load went from about 5.3 s to under 4 s.

## Dec 19 (evening): stronger pages, alliance selection forecast

- Pick list: before an event starts, Record, Points and Skills were all blank. They now show the season record, the average alliance score over every event played, and best skills, with the headers saying so.
- Alliance selection forecast (Event prep pick list, once rankings are posted). Each captain picks at random with odds fitted to 308 real alliance selections from 20 finished divisions (rank first, then rating going in, then skills); 600 runs give each team's chance of still being there when you choose. Calibration on those divisions: teams given 10-20% were still there 24% of the time, 50-60% → 51%, 70-80% → 71%, 80-90% → 83%. Exact picks are much harder (the model's top choice was the real pick only 18% of the time), so it shows chances, not a predicted draft. With rankings guessed from ratings instead (before any matches), teams given 20% and 60% were both still there about half the time, so it stays hidden until rankings exist. Marked picks during selection update it. Model: tools in /home/claude/work/draft (fit.py); weights [4, 2, 2] are in main.js as DRAFT_BETA.
- official.json events now carry each team's rating going in ("pre") and division.
- Game plan: a short "The plan" card at the top (auton, what to score, their Toggles, their scorer, your Toggles, last seconds), built from the same numbers as the cards below. The long explanations under each call are behind "Show the numbers"; printing shows everything.
- Teams page: before a search it lists teams you looked at and the 12 highest-rated teams at your next event.
- Correction: 2360A isn't on Great Lakes #2's team list (it never was in the official data), so Event prep opens on Cornfield Clash Winter, its next registered event.
- Site check now covers the plan card, the Teams list and the forecast.
- Restore check 2 (Dec 20, 03:15 UTC): 10 more perc files from the Mac, 9 restored; raw readings back for 1,017 of 1,163 matches. The Mac queue's last job finished at 02:25 UTC and nothing is waiting. Backup on the Mac refreshed (macjob/restore/work.tgz.00/.01, checksum matched). The other 146 have no clips left to re-read; their published replays and reports stay as they are.

## Dec 20 (overnight): Toggle reader v3, the bar finder

- Why: most replays showed no colour for most Toggles (the user caught blue's Toggles drawn as unset in SF 2-1). On
  1,011 matches, "colour rarely seen" was the reason for 56-70% of walls. The old reader sampled a fixed band above
  each wall from the flat field model; wide lenses bend the walls, and the Toggle lands 10-35 px off that band.
- `tools/toggle_reread.py`: finds the Toggle bar itself, a long thin patch of one game colour lying along the wall
  near where the model puts it. Per match it first finds where the bar sits (the spot where a bar of the right length
  turns up in the most frames), then reads it once a second within 18 px of that spot. Two colours one above the
  other (low or side cameras see two faces): the top face counts. Two colours along the length: half turned, unless
  one colour spans the whole Toggle (something touching its end). Slightly softer colour thresholds inside its window
  (washed-out pink and light blue Toggles).
- Checked by eye, crop by crop: 57 of 57 on three Great Lakes matches, 37 of 37 on Great Lakes Qual 49 plus Highlander
  -T4mfTU4CUw, and two "wrong colour in autonomous" cases (Qual 20, 33, 36), which turned out real: on Great Lakes
  some Toggles aren't reset between matches and start in the other alliance's colour.
- Ran on the Mac (1.8-2.8 s a match) over the 211 matches whose clip and perception file still exist: 188 re-read
  (23 Cornfield perception files are empty). Readings in `data/strategy/toggles_v3/`.
- `tools/toggle_flips.py`: bar-finder walls (read in at least a quarter of frames) are used ahead of the older readers,
  skip the event-level "read wrong" test (it would discard the real not-reset starts), and only drop readings when a
  robot is on top of the Toggle (35 cm, was 70 cm).
- Result: replays with a colour on the far wall 134 → 245, near wall 112 → 209, left/right 215 → 238; Great Lakes now
  has all four walls on 69-76 matches (near and far walls had been discarded for the whole event). Flips found 1,080
  → 1,411.
- League numbers moved with about 40% more Toggle data (site reads them live): taken Toggles came back 66% / 45% /
  11% (more than 0:45 left / 0:45 to 0:20 / last 20 s); steals in the last 20 s 35% (was 27%); a Toggle under attack
  was lost 15% of the time with a robot near against 30% open (was 9% / 20%); set in autonomous then still yours at
  the buzzer 69% against 40% left yellow (new live number `auton_set`, the text had 69% / 48% typed in).
- Team reports: rebuilt, but only teams that keep all their matches take the new report (315 of 465); 146 matches
  have no raw data left, so the other teams keep their published report. 81 teams' Toggle fight sections changed.
- Strategy doc (rev 97) numbers updated from the new data: taken Toggles came back 66% / 45% / 11% (800 changes);
  set in autonomous then held 69% vs 40% left yellow; local teams take Toggles back 67% early and 8% in the last
  20 s; late trips held 16% locally (9 of 58) vs 10% at Signatures (10 of 104). One claim changed: local teams
  are no longer slower to take Toggles back at every stage, only at the end (8% vs 13%).
- Caught on the phone check: the rerun wiped Toggle walls on 30 matches (SF 2-1 on the front page among them). Their
  perception files were rebuilt after the workspace reset and hold less than the originals. Put back the published
  colours and flips for those walls, and `toggle_flips.py` now keeps any wall the replay already had and a rerun
  can't read. League numbers after the fix: 830 changes of hands, back 65% / 46% / 11%; strategy doc (rev 102) matches.
- Signature matches (about 900, clips deleted): tried to re-download them on the Mac's Linux shell to re-read their
  Toggles, but there ffmpeg has no network and YouTube downloads stall at 0% (other sites run at 4.8 MB/s). Not worked
  around. Left `macjob/Re-read Toggles.command` (with `tools/refetch.py`): double-clicked on the Mac it downloads each
  clip again exactly as first cut (same stream, start and four pieces, so the same time base as its perception file),
  re-reads it with the bar finder and deletes it. Then: pull `macjob/restore/tog_v3`, copy to `data/strategy/toggles_v3`,
  run toggle_flips, strategy_site, pack_replays and the report merge as on Dec 20.

## Dec 20, buzzer summaries
- tools/buzzer.py adds a "bz" field to each replay in site2/data/replays/index.json: the last colour read on each
  Toggle wall with seconds left when it last changed and the replay time of that change, plus Midfield robot counts
  at the end (only robots still tracked in the last 10 s). Run it after anything that rewrites index.json
  (merge_index, mark_replays, batch_replays), then pack_replays.
- Used by the team page's "How its losses went" section.

## Dec 20: the site no longer loads reports.json
The site reads data/reports_lite.json plus data/rm/<TEAM>.json (per-match detail per team), both made from reports.json by `python -m tools.split_reports site2/data`. reports.json is still the file the tools read and write. The Pages workflow runs the split before publishing, and tools/finalize.py runs it after a rebuild, so a forgotten local split only affects local testing.
