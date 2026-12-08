// Boot and the one loop: input is read every frame, the world advances in fixed
// 1/60 s steps (several in a slow frame, none in a fast one), and the renderer
// paints what is there. The game moves between four screens: title, play, paused
// and full time.
//
// ?seed=N fixes the match. ?duration=N shortens the clock (seconds).
// ?shot=start|play|goal|end (with &seed=N) stages that scene instead of running
// the loop, paints it twice and sets window.__shotReady for a screenshot.
// ?autoplay=1 lets the autopilot play the human team, for a hands-free demo.
import { MATCH_SECONDS, STEP } from './config.js';
import { createRandom } from './random.js';
import { EVENT_FULLTIME, EVENT_GOAL, EVENT_KICK, EVENT_OUT, EVENT_SHOT, createWorld } from './world.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { createAudio } from './audio.js';
import { autopilotInput, stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall is dropped, not replayed. */
const MAX_FRAME = 0.25;
const BEST_KEY = 'striker-valley-best-margin';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const autoplay = params.get('autoplay') === '1';
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);
const durationParam = Number.parseInt(params.get('duration') ?? '', 10);
const matchSeconds = Number.isInteger(durationParam) && durationParam > 0 ? durationParam : MATCH_SECONDS;

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(seed, matchSeconds);
const renderer = createRenderer(canvas, seed);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best margin then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, performance.now() / 1000);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  // Screen readers (and anyone watching the page's text) hear the screen changes and each goal.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    audio.unlock();
    audio.startMusic();
    audio.whistle(1);
    announce('Kick off. Harbor Gulls against Ember Foxes.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    audio.stopMusic();
    audio.whistle(3);
    const margin = world.state.score[0] - world.state.score[1];
    if (margin > best) {
      best = margin;
      saveBest(best);
    }
    const [a, b] = world.state.score;
    announce(`Full time. Harbor Gulls ${a}, Ember Foxes ${b}.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Sound off.' : 'Sound on.');
    }
    if (actions & ACTION_CONFIRM) {
      audio.unlock();
      audio.click();
      if (screen === SCREEN_TITLE || screen === SCREEN_OVER) startGame();
      else if (screen === SCREEN_PAUSED) screen = SCREEN_PLAY;
    } else if (actions & ACTION_PAUSE) {
      if (screen === SCREEN_PLAY) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      } else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
    }
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      // Attract mode: the two teams knock the ball about behind the title.
      world.step(STEP, autopilotInput(world), { clock: false });
      return;
    }
    const mv = input.move();
    const triggers = input.takeTriggers();
    const stepInput = {
      move: mv,
      sprint: mv.sprint,
      pass: triggers.pass,
      shoot: triggers.shoot,
      mouseInside: input.mouse.inside,
      mouseX: input.mouse.x,
      mouseY: input.mouse.y,
    };
    if (autoplay) {
      const auto = autopilotInput(world);
      stepInput.move = auto.move;
      stepInput.sprint = auto.sprint;
      stepInput.pass = auto.pass || triggers.pass;
      stepInput.shoot = auto.shoot || triggers.shoot;
    }
    const events = world.step(STEP, stepInput);
    if (events & EVENT_KICK) audio.kick(1);
    if (events & EVENT_SHOT) audio.kick(1.4);
    if (events & EVENT_GOAL) {
      audio.cheer();
      const g = world.state.lastGoal;
      announce(`Goal! ${g ? `Harbor Gulls ${world.state.score[0]}, Ember Foxes ${world.state.score[1]}.` : ''}`);
    }
    if (events & EVENT_OUT) audio.groan();
    if (events & EVENT_FULLTIME) endGame();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best, now / 1000);
  }

  // Leaving the tab pauses a running game rather than letting goals fly unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  // A small handle for play-testing: the state, the screen, and a way to start.
  window.__soccer = {
    world,
    get screen() {
      return screen;
    },
    start: startGame,
  };

  announce('Striker Valley. Press Enter or click to kick off.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
