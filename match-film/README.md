# Match film

A real match in a dark arena. Scrolling runs the clock: the robots drive the paths read from the video, the camera follows, and the page stops at each Toggle that changed hands. Below it you can type a team and open any of its matches.

Open `index.html`. To change it, edit `src/`, then `npm install && node build.mjs`.

- `src/app.js`: the shots, the light, the lines and the words. `film(m)` turns any match into shots.
- `src/field.js`: the field and robots, taken from `site2/js/field3d.js` and darkened.
- `data.json`: the 142 matches from Illini Cornfield Clash Jr. and Great Lakes #1.

Not connected to the live site yet. Speed has not been measured on a real phone.
