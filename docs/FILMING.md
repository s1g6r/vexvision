# Filming a match for vexvision

For events nobody streams (IPSD league nights, Lake Park). One phone is enough.

## Setup
- Get high: bleachers, a second-floor railing, or a tall phone stand. The higher the camera, the better the robots and Goals read.
- Landscape. The whole field in frame, all four walls and both Toggles on each side visible. Leave a little floor around the edges.
- Put the camera on a stand, not in a hand. Don't zoom or pan during the match.
- 1080p or 720p, 30 fps is plenty. Turn off HDR/cinematic modes if the phone has them.

## Each match
- Start recording a few seconds before autonomous, stop a few seconds after the buzzer. One clip per match.
- Name the clip with the match: `ipsd-q12.mp4`, `ipsd-qf2-1.mp4`.
- Write down the four teams (red pair, blue pair), or take a photo of the schedule.
- Keep the sound on: the field's start and end sounds help find when autonomous and driver control begin.

## What happens next
Each clip goes through `tools/phone_match.py` with the teams and the two start times (seconds into the video when autonomous starts, and when driver control starts after the pause). From there it's the same as a streamed match: tracking, names, replay, report, Pins scored.

Tested by blanking out the overlay on a Cornfield match and reading it as if it were a phone video: with the two times given, the robot paths came out the same as from the stream (red robots within about a centimetre on average). Without the times, finding the start from robot motion alone was right only about a third of the time, which is why the times are asked for.
