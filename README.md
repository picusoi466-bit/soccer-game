# Stadium Sparks

[![Make.fun competition](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![Rank](https://make.fun/badge/best-soccer-game-20261207-1600/picusoi466-bit/soccer-game/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![Reward](https://make.fun/badge/best-soccer-game-20261207-1600/picusoi466-bit/soccer-game/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)

A tiny original 2D soccer game: **Ember FC** (red) vs **Azure FC** (blue),
5-a-side on a marked pitch, two minutes on the clock, first whistle to full
time. You play Ember. Chase the ball, shape a move, and beat the keeper.

v3 (final round): the screenshot sheet leads with the GOAL moment, then a
through ball, a diving save, and full time — the crowd sits in tidy stands
rows, the hint bar stays out of staged shots, and the ball, the pass arrow
and the diving keeper are all drawn to read at thumbnail size.

## How to play

- **WASD / arrow keys** — move (you control the Ember player nearest the ball)
- **J / Space** — pass (toward your mouse when you click the pitch)
- **K / Shift** — shoot at goal (the ball rises on a shot)
- **L** — sprint (drains stamina, which regenerates)
- **Q** — switch to another Ember player
- **Enter** — kick off · **R** — play again after full time

## What's inside

- Passing, pressing, tackling, shooting and stamina that reward building a
  move instead of chasing the ball — including through balls into space,
  one-two wall passes, and three kinds of shot: placed, curling and chipped
- AI teammates that hold shape and make runs; AI opponents that press in
  pairs, tackle, pass and shoot; goalkeepers that claim crosses, dive
  across goal to cut shots out, and distribute upfield — short roll-outs
  or long punts. AI players tire too: a sprinting presser slows down
  when their stamina runs low
- Goals with a kickoff reset, screen shake, a shaking net, confetti over
  the goal and a cheering crowd (drawn and heard — WebAudio only, no sound
  files); a near-miss rolls a wave through the stands. A scoreboard, a
  match clock and a full-time screen with the result and match stats
- Deterministic screenshot scenes via `?shot=start|play|save|end&seed=1`
  — the cover is the GOAL moment (big GOAL! banner, 2-1, 0:08 left, ball
  in the net, confetti over the goal, keeper beaten in a dive); shot 2 is
  a through ball with a pass arrow and a ringed receiver; shot 3 is a
  keeper diving across his goal to save; shot 4 is the full-time screen

## Play it

```sh
node serve.ts
# open http://localhost:8080
```

Plain static files under `game/` — no build step, no network requests, no
libraries. The entry program is `main.ts` (Node 22, standard library only);
it copies `game/` and `screenshots/` to `/output` and writes
`/output/dossier.json`.

## License

MIT — see `LICENSE`.
