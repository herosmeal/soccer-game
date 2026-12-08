// Everything the eye sees: the pitch and its markings, the stands and the crowd,
// the two teams, the ball (with a shadow that sells its height), the scoreboard
// and clock, and the title, pause, goal and full-time screens.
import { GOAL, GOAL_PAUSE, PITCH, PLAYER_RADIUS, BALL_RADIUS, TEAMS } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const CENTRE = { x: PITCH.x + PITCH.w / 2, y: PITCH.y + PITCH.h / 2 };
const CROWD_COLORS = ['#f2c14e', '#e07b39', '#7fb3e8', '#e88ca0', '#9ed69a', '#d9d9d9', '#c9a7e8'];

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function fmtClock(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export function createRenderer(canvas, crowdSeed) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width;
  const H = canvas.height;
  // The crowd is fixed for the visit: the same seat keeps the same colour.
  const crowd = [];
  let n = crowdSeed >>> 0;
  const rnd = () => {
    n |= 0;
    n = (n + 0x6d2b79f5) | 0;
    let t = Math.imul(n ^ (n >>> 15), 1 | n);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  for (let row = 0; row < 3; row += 1) {
    for (let i = 0; i < 120; i += 1) {
      crowd.push({
        x: 30 + (i / 120) * (W - 60),
        y: row < 2 ? 34 + row * 18 : H - 26 - (row - 2) * 18,
        c: CROWD_COLORS[Math.floor(rnd() * CROWD_COLORS.length)],
        ph: rnd() * Math.PI * 2,
        amp: 1 + rnd() * 2.5,
      });
    }
  }

  function drawCrowd(excitement, time) {
    for (const dot of crowd) {
      const jump = excitement > 0.05 ? Math.abs(Math.sin(time * 9 + dot.ph)) * dot.amp * excitement * 7 : 0;
      ctx.fillStyle = dot.c;
      ctx.beginPath();
      ctx.arc(dot.x, dot.y - jump, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawPitch() {
    // Grass stripes.
    for (let i = 0; i < 12; i += 1) {
      ctx.fillStyle = i % 2 === 0 ? '#3d9b4f' : '#358a45';
      ctx.fillRect(PITCH.x + (i * PITCH.w) / 12, PITCH.y, PITCH.w / 12 + 1, PITCH.h);
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 3;
    ctx.strokeRect(PITCH.x, PITCH.y, PITCH.w, PITCH.h);
    // Halfway line and centre circle.
    ctx.beginPath();
    ctx.moveTo(CENTRE.x, PITCH.y);
    ctx.lineTo(CENTRE.x, PITCH.y + PITCH.h);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(CENTRE.x, CENTRE.y, 78, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(CENTRE.x, CENTRE.y, 4, 0, Math.PI * 2);
    ctx.fill();
    // Penalty boxes and six-yard boxes, both ends.
    for (const side of [0, 1]) {
      const x0 = side === 0 ? PITCH.x : PITCH.x + PITCH.w;
      const dir = side === 0 ? 1 : -1;
      ctx.strokeRect(x0, CENTRE.y - 130, 150 * dir, 260);
      ctx.strokeRect(x0, CENTRE.y - 72, 62 * dir, 144);
      ctx.beginPath();
      ctx.arc(x0 + 108 * dir, CENTRE.y, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    // Corner arcs.
    for (const [cx, cy] of [
      [PITCH.x, PITCH.y],
      [PITCH.x + PITCH.w, PITCH.y],
      [PITCH.x, PITCH.y + PITCH.h],
      [PITCH.x + PITCH.w, PITCH.y + PITCH.h],
    ]) {
      ctx.beginPath();
      ctx.arc(cx, cy, 14, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  function drawGoal(side) {
    const x0 = side === 0 ? PITCH.x : PITCH.x + PITCH.w;
    const dir = side === 0 ? -1 : 1;
    const top = CENTRE.y - GOAL.halfHeight;
    const bottom = CENTRE.y + GOAL.halfHeight;
    // Net.
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(Math.min(x0, x0 + GOAL.depth * dir), top, GOAL.depth, GOAL.halfHeight * 2);
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 6; i += 1) {
      const y = top + (i * GOAL.halfHeight * 2) / 6;
      ctx.beginPath();
      ctx.moveTo(x0, y);
      ctx.lineTo(x0 + GOAL.depth * dir, y);
      ctx.stroke();
    }
    // Posts and crossbar.
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(x0, top);
    ctx.lineTo(x0 + GOAL.depth * dir, top);
    ctx.lineTo(x0 + GOAL.depth * dir, bottom);
    ctx.lineTo(x0, bottom);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(x0, top, 5, 0, Math.PI * 2);
    ctx.arc(x0, bottom, 5, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawPlayer(p, controlled, time) {
    const team = TEAMS[p.team];
    const tired = p.stamina < 25;
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.ellipse(p.x + 2, p.y + PLAYER_RADIUS - 2, PLAYER_RADIUS * 0.9, PLAYER_RADIUS * 0.4, 0, 0, Math.PI * 2);
    ctx.fill();
    // Controlled-player ring.
    if (controlled) {
      ctx.strokeStyle = '#ffd23f';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(p.x, p.y, PLAYER_RADIUS + 6 + Math.sin(time * 5) * 1.5, 0, Math.PI * 2);
      ctx.stroke();
      // Direction arrow above the controlled player.
      ctx.fillStyle = '#ffd23f';
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - PLAYER_RADIUS - 16);
      ctx.lineTo(p.x - 7, p.y - PLAYER_RADIUS - 6);
      ctx.lineTo(p.x + 7, p.y - PLAYER_RADIUS - 6);
      ctx.closePath();
      ctx.fill();
    }
    // Shirt.
    ctx.fillStyle = team.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, PLAYER_RADIUS, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = team.trim;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(p.x, p.y, PLAYER_RADIUS, 0, Math.PI * 2);
    ctx.stroke();
    // Number.
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(p.num), p.x, p.y + 0.5);
    // Stamina bar under the controlled player, so it never covers the pitch lines.
    if (controlled) {
      const sw = 36;
      const sx = p.x - sw / 2;
      const sy = p.y + PLAYER_RADIUS + 8;
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      roundRect(ctx, sx - 1, sy - 1, sw + 2, 7, 3.5);
      ctx.fill();
      ctx.fillStyle = p.stamina > 25 ? '#7ee081' : '#ffb03a';
      roundRect(ctx, sx, sy, (sw * p.stamina) / 100, 5, 2.5);
      ctx.fill();
    }
    if (tired) {
      ctx.fillStyle = '#9fd8ff';
      ctx.beginPath();
      ctx.arc(p.x + PLAYER_RADIUS + 2, p.y - PLAYER_RADIUS - 2, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    // Goalkeeper wears gloves: a white band.
    if (p.role === 'GK') {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(p.x, p.y, PLAYER_RADIUS - 4, -0.6, 0.6);
      ctx.stroke();
    }
  }

  function drawBall(ball) {
    const lift = ball.z;
    const shadowScale = Math.max(0.4, 1 - lift / 320);
    // Shadow stays on the grass; the ball rises above it.
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(ball.x, ball.y + 3, BALL_RADIUS * shadowScale + 2, (BALL_RADIUS * shadowScale + 2) * 0.45, 0, 0, Math.PI * 2);
    ctx.fill();
    const y = ball.y - lift;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ball.x, y, BALL_RADIUS, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#222222';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(ball.x, y, BALL_RADIUS, 0, Math.PI * 2);
    ctx.stroke();
    // Pentagon patch so the ball reads at speed.
    ctx.fillStyle = '#222222';
    ctx.beginPath();
    ctx.arc(ball.x, y, 2.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(ball.x - 2.6, y);
    ctx.lineTo(ball.x - BALL_RADIUS, y - 3);
    ctx.moveTo(ball.x + 2.6, y);
    ctx.lineTo(ball.x + BALL_RADIUS, y - 3);
    ctx.moveTo(ball.x, y + 2.6);
    ctx.lineTo(ball.x, y + BALL_RADIUS);
    ctx.stroke();
  }

  function drawScoreboard(state, time) {
    const bw = 560;
    const bx = (W - bw) / 2;
    const by = 30;
    const bh = 68;
    ctx.fillStyle = 'rgba(10,18,28,0.92)';
    roundRect(ctx, bx, by, bw, bh, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 1;
    roundRect(ctx, bx, by, bw, bh, 10);
    ctx.stroke();
    ctx.textBaseline = 'middle';
    // Team names and score.
    ctx.font = 'bold 19px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillStyle = TEAMS[0].color;
    ctx.fillText(TEAMS[0].name, bx + 168, by + 22);
    ctx.textAlign = 'left';
    ctx.fillStyle = TEAMS[1].color;
    ctx.fillText(TEAMS[1].name, bx + bw - 168, by + 22);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${state.score[0]}  –  ${state.score[1]}`, bx + bw / 2, by + 22);
    // Clock, centred under the score.
    ctx.fillStyle = state.clock <= 10 && state.phase === 'play' ? '#ff6b5e' : '#ffd23f';
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillText(fmtClock(state.clock), bx + bw / 2, by + 50);
  }

  function drawGoalBanner(state, time) {
    if (state.phase !== 'goal' || !state.lastGoal) return;
    const team = TEAMS[state.lastGoal.team];
    const pop = 1 + Math.sin(Math.min(1, (GOAL_PAUSE - state.phaseTimer) * 4) * Math.PI) * 0.08;
    ctx.save();
    ctx.translate(W / 2, 300);
    ctx.scale(pop, pop);
    ctx.fillStyle = 'rgba(10,18,28,0.85)';
    roundRect(ctx, -230, -52, 460, 104, 16);
    ctx.fill();
    ctx.strokeStyle = team.color;
    ctx.lineWidth = 4;
    roundRect(ctx, -230, -52, 460, 104, 16);
    ctx.stroke();
    ctx.fillStyle = '#ffd23f';
    ctx.font = 'bold 52px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('GOAL!', 0, -12);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 19px system-ui, sans-serif';
    ctx.fillText(`${team.name}  #${state.lastGoal.scorer}  —  ${state.score[0]} : ${state.score[1]}`, 0, 28);
    ctx.restore();
  }

  function drawControlsHint() {
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.font = '14px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText('Move  WASD / Arrows      Pass  Space / Click      Shoot  K / Right-click      Sprint  Shift      Pause  P      Mute  M', W / 2, H - 8);
  }

  function drawTitle(state, best) {
    ctx.fillStyle = 'rgba(8,14,22,0.55)';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 74px system-ui, sans-serif';
    ctx.fillText('STRIKER VALLEY', W / 2, 250);
    ctx.fillStyle = '#ffd23f';
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.fillText('Harbor Gulls  vs  Ember Foxes  ·  a five-a-side derby', W / 2, 296);
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.font = '19px system-ui, sans-serif';
    ctx.fillText('Pass to shape the move. Sprint on stamina. Shoot when the lane opens.', W / 2, 340);
    ctx.fillText('Two minutes on the clock — most goals wins the valley.', W / 2, 368);
    ctx.fillStyle = '#ffd23f';
    ctx.font = 'bold 24px system-ui, sans-serif';
    const blink = Math.sin(Date.now() / 350) > -0.2;
    if (blink) ctx.fillText('Press Enter or click to kick off', W / 2, 440);
    if (best > 0) {
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      ctx.font = '16px system-ui, sans-serif';
      ctx.fillText(`Best margin so far: +${best} goals`, W / 2, 486);
    }
    drawControlsHint();
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(8,14,22,0.6)';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 48px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PAUSED', W / 2, 330);
    ctx.font = '20px system-ui, sans-serif';
    ctx.fillText('Press P to carry on', W / 2, 380);
  }

  function drawOver(state) {
    ctx.fillStyle = 'rgba(8,14,22,0.72)';
    ctx.fillRect(0, 0, W, H);
    const [a, b] = state.score;
    const result = a > b ? 'GULLS WIN THE DERBY!' : a < b ? 'FOXES TAKE IT' : 'A DEAD-HEAT DERBY';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd23f';
    ctx.font = 'bold 46px system-ui, sans-serif';
    ctx.fillText('FULL TIME', W / 2, 220);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 34px system-ui, sans-serif';
    ctx.fillText(result, W / 2, 272);
    ctx.font = 'bold 30px system-ui, sans-serif';
    ctx.fillText(`${TEAMS[0].name}  ${a}  –  ${b}  ${TEAMS[1].name}`, W / 2, 326);
    ctx.font = '18px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    if (state.scorers.length === 0) {
      ctx.fillText('No goals — a goalless stalemate in the valley.', W / 2, 372);
    } else {
      state.scorers.forEach((s, i) => {
        ctx.fillText(`${s.name} #${s.scorer}  ${s.minute}'`, W / 2, 372 + i * 26);
      });
    }
    ctx.fillStyle = '#ffd23f';
    ctx.font = 'bold 22px system-ui, sans-serif';
    const blink = Math.sin(Date.now() / 350) > -0.2;
    if (blink) ctx.fillText('Press Enter for a rematch', W / 2, 372 + state.scorers.length * 26 + 44);
    drawControlsHint();
  }

  function draw(state, screen, best, time) {
    // Backdrop: dark stands around the pitch.
    ctx.fillStyle = '#14202e';
    ctx.fillRect(0, 0, W, H);
    drawCrowd(state.crowd, time);
    drawPitch();
    drawGoal(0);
    drawGoal(1);
    for (let i = 0; i < state.players.length; i += 1) {
      drawPlayer(state.players[i], screen === SCREEN_PLAY && i === state.controlled, time);
    }
    drawBall(state.ball);
    drawScoreboard(state, time);
    drawGoalBanner(state, time);
    if (screen === SCREEN_TITLE) drawTitle(state, best);
    else if (screen === SCREEN_PAUSED) drawPaused();
    else if (screen === SCREEN_OVER) drawOver(state);
    else drawControlsHint();
  }

  return { draw, SCREEN_TITLE, SCREEN_PLAY, SCREEN_PAUSED, SCREEN_OVER };
}
