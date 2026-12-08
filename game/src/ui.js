// Stadium Sparks — UI: scoreboard, match clock, banners, title and full-time
// screens. Everything the player reads, drawn on the same canvas.

import { CANVAS_WIDTH, CANVAS_HEIGHT, MATCH_SECONDS } from './config.js';

export function formatClock(secondsLeft) {
  const s = Math.max(0, Math.ceil(secondsLeft));
  const m = Math.floor(s / 60);
  const rest = s % 60;
  return `${m}:${String(rest).padStart(2, '0')}`;
}

function roundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function drawScoreboard(ctx, state) {
  const w = 420;
  const h = 54;
  const x = (CANVAS_WIDTH - w) / 2;
  const y = 14;
  ctx.fillStyle = 'rgba(10, 20, 12, 0.82)';
  roundedRect(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 1.5;
  roundedRect(ctx, x, y, w, h, 10);
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillStyle = '#ff6b4a';
  ctx.fillText('EMB', x + 52, y + h / 2 + 1);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(`${state.score.home}  -  ${state.score.away}`, x + w / 2, y + h / 2 + 1);
  ctx.fillStyle = '#6db3ff';
  ctx.fillText('AZU', x + w - 52, y + h / 2 + 1);

  // Clock sits under the score, with a thin time bar.
  const clock = formatClock(state.timeLeft);
  ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.fillStyle = state.timeLeft <= 15 ? '#ffcf3f' : '#ffffff';
  ctx.fillText(clock, x + w / 2, y + h + 16);
  const barW = 200;
  const bx = x + w / 2 - barW / 2;
  ctx.fillStyle = 'rgba(255,255,255,0.25)';
  ctx.fillRect(bx, y + h + 30, barW, 5);
  ctx.fillStyle = state.timeLeft <= 15 ? '#ffcf3f' : '#7CFC00';
  ctx.fillRect(bx, y + h + 30, barW * (state.timeLeft / MATCH_SECONDS), 5);

  // Match label, top-left; stamina of the controlled player, top-right.
  // A dark pill sits behind each so the crowd dots never fight the text.
  ctx.fillStyle = 'rgba(10, 20, 12, 0.55)';
  roundedRect(ctx, 10, 12, 216, 52, 10);
  ctx.fill();
  ctx.textAlign = 'left';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.fillText('STADIUM SPARKS', 18, 30);
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.fillText('Ember FC vs Azure FC', 18, 50);
  if (state.controlled) {
    ctx.fillStyle = 'rgba(10, 20, 12, 0.55)';
    roundedRect(ctx, CANVAS_WIDTH - 188, 12, 178, 52, 10);
    ctx.fill();
    const label = `STAMINA ${Math.round(state.controlled.stamina)}`;
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.fillText(label, CANVAS_WIDTH - 18, 30);
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.fillRect(CANVAS_WIDTH - 168, 38, 150, 8);
    ctx.fillStyle = state.controlled.stamina > 30 ? '#7CFC00' : '#ffcf3f';
    ctx.fillRect(CANVAS_WIDTH - 168, 38, 150 * (state.controlled.stamina / 100), 8);
  }
}

// A big centre banner (GOAL!, KICK-OFF, FULL TIME) with a sub-line.
export function drawBanner(ctx, title, subtitle, color = '#ffffff') {
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(0,0,0,0.55)';
  ctx.shadowBlur = 18;
  ctx.font = 'bold 84px system-ui, sans-serif';
  ctx.fillStyle = color;
  ctx.fillText(title, CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2 - 40);
  ctx.shadowBlur = 0;
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(subtitle, CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2 + 34);
  ctx.restore();
}

export function drawTitleScreen(ctx, state) {
  ctx.fillStyle = 'rgba(8, 30, 14, 0.55)';
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 92px system-ui, sans-serif';
  ctx.fillText('STADIUM SPARKS', CANVAS_WIDTH / 2, 250);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.fillText('Ember FC  vs  Azure FC  —  5-a-side, 2 minutes', CANVAS_WIDTH / 2, 330);
  ctx.font = '22px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.fillText('You play Ember (red). Chase the ball, pass with J, shoot with K, sprint with L.', CANVAS_WIDTH / 2, 400);
  ctx.fillText('Click the pitch to pass toward your mouse. First whistle wins the crowd.', CANVAS_WIDTH / 2, 434);
  ctx.font = 'bold 28px system-ui, sans-serif';
  ctx.fillStyle = '#7CFC00';
  ctx.fillText('Press ENTER or click to kick off', CANVAS_WIDTH / 2, 510);
}

export function drawFullTimeScreen(ctx, state) {
  ctx.fillStyle = 'rgba(8, 30, 14, 0.62)';
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const { home, away } = state.score;
  const result = home > away ? 'EMBER FC WIN!' : away > home ? 'AZURE FC WIN!' : 'IT\'S A DRAW!';
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 72px system-ui, sans-serif';
  ctx.fillText('FULL TIME', CANVAS_WIDTH / 2, 250);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 64px system-ui, sans-serif';
  ctx.fillText(`Ember ${home}  —  ${away} Azure`, CANVAS_WIDTH / 2, 350);
  ctx.font = 'bold 34px system-ui, sans-serif';
  ctx.fillStyle = home > away ? '#ff6b4a' : away > home ? '#6db3ff' : '#ffffff';
  ctx.fillText(result, CANVAS_WIDTH / 2, 430);
  ctx.font = '22px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  const shots = state.shots;
  ctx.fillText(`Shots: Ember ${shots.home} — Azure ${shots.away}   ·   Goals: ${home + away}`, CANVAS_WIDTH / 2, 490);
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillStyle = '#7CFC00';
  ctx.fillText('Press R or ENTER to play again', CANVAS_WIDTH / 2, 560);
}
