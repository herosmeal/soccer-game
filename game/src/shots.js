// The screenshot scenes behind ?shot=start|play|goal|end. Each one plays the real
// rules forward from a fresh world, steered by an autopilot that plays the human
// team the way a player would — chase the ball, pass when pressed, shoot in
// range — so every frame is what a real match looks like, and the same seed
// always gives the same frame.
import { EVENT_FULLTIME, EVENT_GOAL } from './world.js';
import { PITCH, STEP } from './config.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const CENTRE_Y = PITCH.y + PITCH.h / 2;

const START_SECONDS = 6;
const PLAY_SECONDS = 32;
const END_LIMIT_SECONDS = 300;
const GOAL_LIMIT_SECONDS = 180;

/** The autopilot's input for one step: move toward a target, pass, shoot, sprint. */
export function autopilotInput(world, weakDefence) {
  const state = world.state;
  const ball = state.ball;
  const me = state.players[state.controlled];
  const input = { move: { x: 0, y: 0 }, sprint: false, pass: false, shoot: false, mouseInside: false, mouseX: 0, mouseY: 0 };
  if (!me || state.phase !== 'play') return input;

  const goalX = PITCH.x + PITCH.w;
  const goalY = CENTRE_Y;
  const dGoal = Math.hypot(goalX - me.x, goalY - me.y);
  let tx = ball.x;
  let ty = ball.y;

  if (ball.owner === me) {
    // With the ball: drive at goal, pass if a defender closes in, shoot in range.
    tx = goalX;
    ty = goalY;
    let pressed = false;
    for (const opp of state.players) {
      if (opp.team !== 0 && Math.hypot(opp.x - me.x, opp.y - me.y) < 75) pressed = true;
    }
    if (dGoal < 340) input.shoot = true;
    else if (pressed) input.pass = true;
    input.sprint = dGoal > 260 && me.stamina > 40;
  } else if (ball.owner && ball.owner.team === 0) {
    // A teammate has it: make a run ahead of the ball.
    tx = Math.min(ball.x + 150, PITCH.x + PITCH.w - 60);
    ty = ball.y + (me.slot === 3 ? -100 : 100);
  }
  // If the other team has it, or it is loose, chase it (tx, ty already the ball).

  const dx = tx - me.x;
  const dy = ty - me.y;
  const d = Math.hypot(dx, dy);
  if (d > 4) {
    input.move = { x: dx / d, y: dy / d };
  }
  if (weakDefence) input.sprint = false;
  return input;
}

/**
 * Weaken the Foxes for the goal scene: their defenders hold off and their
 * goalkeeper stays on his line, so the Gulls' autopilot finds the net.
 */
function softenFoxes(world) {
  for (const p of world.state.players) {
    if (p.team === 1 && p.role !== 'GK') {
      p.aiTimer = 999;
      p.tx = p.x;
      p.ty = p.y;
      p.aiSpeed = 0;
    }
  }
}

/**
 * Set `world` to the named scene (start, play, goal or end) and return the
 * screen to draw over it and the best margin to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'goal' && name !== 'end') {
    for (let i = 0; i < START_SECONDS / STEP; i += 1) world.step(STEP, autopilotInput(world), { clock: false });
    return { screen: SCREEN_TITLE, best: 0 };
  }

  const limit = name === 'end' ? END_LIMIT_SECONDS : name === 'goal' ? GOAL_LIMIT_SECONDS : PLAY_SECONDS;
  const goalScene = name === 'goal';
  if (goalScene) softenFoxes(world);
  let events = 0;
  for (let i = 0; i < limit / STEP; i += 1) {
    events = world.step(STEP, autopilotInput(world, goalScene));
    if (goalScene && events & EVENT_GOAL) break;
    if (events & EVENT_FULLTIME) break;
    if (name === 'play' && world.state.score[0] + world.state.score[1] > 0) {
      // A goal in the play scene is fine too; let the celebration settle first.
      if (world.state.phase === 'play') break;
    }
  }
  const over = world.state.phase === 'fulltime';
  return { screen: over ? SCREEN_OVER : SCREEN_PLAY, best: Math.abs(world.state.score[0] - world.state.score[1]) };
}
