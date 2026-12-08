// The match itself: players, the ball, possession, passing, shooting, tackling,
// the AI that runs both teams, goals, restarts and the clock. Everything here is
// pure state plus a fixed-step update, driven only by the seeded RNG, so the same
// seed and the same inputs always replay the same match.
import { AI, BALL_RADIUS, FORMATION, GOAL, GOAL_PAUSE, KICKOFF_PAUSE, MATCH_SECONDS, PITCH, PLAYER_RADIUS, SPEEDS, STAMINA, TACKLE, TEAMS } from './config.js';
import { createRandom, range } from './random.js';

export const EVENT_GOAL = 1;
export const EVENT_FULLTIME = 2;
export const EVENT_KICK = 4;
export const EVENT_SHOT = 8;
export const EVENT_OUT = 16;

const CENTRE = { x: PITCH.x + PITCH.w / 2, y: PITCH.y + PITCH.h / 2 };

function formationSpot(team, slot) {
  const f = FORMATION[slot];
  const fx = team === 0 ? f.x : 1 - f.x;
  return { x: PITCH.x + fx * PITCH.w, y: PITCH.y + f.y * PITCH.h };
}

function goalCentre(teamAttacking) {
  // team 0 attacks the right-hand goal, team 1 the left-hand goal.
  const x = teamAttacking === 0 ? PITCH.x + PITCH.w : PITCH.x;
  return { x, y: CENTRE.y };
}

function clamp(v, lo, hi) {
  return Math.min(hi, Math.max(lo, v));
}

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

export function createWorld(seed, matchSeconds = MATCH_SECONDS) {
  const rng = createRandom(seed);
  const state = {
    players: [],
    ball: { x: CENTRE.x, y: CENTRE.y, z: 0, vx: 0, vy: 0, vz: 0, owner: null, lastTouch: 0, lastKicker: null },
    score: [0, 0],
    clock: matchSeconds,
    matchSeconds,
    phase: 'kickoff', // kickoff | play | goal | fulltime
    phaseTimer: KICKOFF_PAUSE,
    kickoffTeam: 0,
    controlled: 3,
    crowd: 0,
    lastGoal: null,
    scorers: [],
    aiClock: 0,
  };

  function makePlayers() {
    state.players = [];
    for (let team = 0; team < 2; team += 1) {
      for (let slot = 0; slot < 5; slot += 1) {
        const spot = formationSpot(team, slot);
        state.players.push({
          team,
          slot,
          role: FORMATION[slot].role,
          num: slot === 0 ? 1 : slot + 1,
          x: spot.x,
          y: spot.y,
          vx: 0,
          vy: 0,
          facing: team === 0 ? 0 : Math.PI,
          stamina: STAMINA.max,
          tackleHold: 0,
          tackleCooldown: 0,
          aiTimer: range(rng, 0, AI.reactEvery),
          tx: spot.x,
          ty: spot.y,
        });
      }
    }
  }

  function resetPositions(kickoffTeam) {
    for (const p of state.players) {
      const spot = formationSpot(p.team, p.slot);
      // The kickoff team's forwards start beside the ball.
      if (p.team === kickoffTeam && p.role === 'FW') {
        p.x = CENTRE.x + (p.slot === 3 ? -30 : 30) * (kickoffTeam === 0 ? 1 : -1);
        p.y = CENTRE.y + (p.slot === 3 ? -14 : 14);
      } else {
        p.x = spot.x;
        p.y = spot.y;
      }
      p.vx = 0;
      p.vy = 0;
      p.tackleHold = 0;
      p.tackleCooldown = 0;
    }
    state.ball.x = CENTRE.x;
    state.ball.y = CENTRE.y;
    state.ball.z = 0;
    state.ball.vx = 0;
    state.ball.vy = 0;
    state.ball.vz = 0;
    state.ball.owner = state.players.find((p) => p.team === kickoffTeam && p.slot === 3) ?? null;
    state.ball.lastTouch = kickoffTeam;
  }

  function reset() {
    makePlayers();
    state.score = [0, 0];
    state.clock = matchSeconds;
    state.phase = 'kickoff';
    state.phaseTimer = KICKOFF_PAUSE;
    state.kickoffTeam = 0;
    state.crowd = 0;
    state.lastGoal = null;
    state.scorers = [];
    resetPositions(0);
    pickControlled();
  }

  /** The outfield Gull nearest the ball is the one the human plays. */
  function pickControlled() {
    const ball = state.ball;
    let best = null;
    let bestD = Infinity;
    for (const p of state.players) {
      if (p.team !== 0 || p.role === 'GK') continue;
      // The carrier stays controlled while their team has the ball.
      if (ball.owner === p) {
        state.controlled = state.players.indexOf(p);
        return;
      }
      const d = dist(p.x, p.y, ball.x, ball.y);
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    if (best) state.controlled = state.players.indexOf(best);
  }

  function giveBall(player) {
    state.ball.owner = player;
    state.ball.vx = 0;
    state.ball.vy = 0;
    state.ball.vz = 0;
    state.ball.z = 0;
    state.ball.lastTouch = player.team;
    pickControlled();
  }

  function kickBall(from, tx, ty, speed, lift) {
    const dx = tx - from.x;
    const dy = ty - from.y;
    const d = Math.hypot(dx, dy) || 1;
    state.ball.owner = null;
    state.ball.x = from.x + (dx / d) * (PLAYER_RADIUS + BALL_RADIUS + 2);
    state.ball.y = from.y + (dy / d) * (PLAYER_RADIUS + BALL_RADIUS + 2);
    state.ball.z = 0;
    state.ball.vx = (dx / d) * speed;
    state.ball.vy = (dy / d) * speed;
    state.ball.vz = lift;
    state.ball.lastTouch = from.team;
    state.ball.lastKicker = from;
  }

  function bestPassTarget(carrier, aimX, aimY) {
    let best = null;
    let bestScore = -Infinity;
    for (const mate of state.players) {
      if (mate.team !== carrier.team || mate === carrier) continue;
      const d = dist(carrier.x, carrier.y, mate.x, mate.y);
      if (d < 40 || d > 620) continue;
      let score = -d * 0.4;
      // Forward progress matters: a pass up the pitch beats a sideways one.
      const forward = carrier.team === 0 ? mate.x - carrier.x : carrier.x - mate.x;
      score += forward * 0.9;
      // Openness: how far the nearest opponent is from the receiver.
      let nearestOpp = Infinity;
      for (const opp of state.players) {
        if (opp.team === carrier.team) continue;
        nearestOpp = Math.min(nearestOpp, dist(opp.x, opp.y, mate.x, mate.y));
      }
      score += Math.min(nearestOpp, 200) * 0.8;
      // A mouse aim bends the choice toward the clicked direction.
      if (aimX !== undefined) {
        const ax = aimX - carrier.x;
        const ay = aimY - carrier.y;
        const al = Math.hypot(ax, ay) || 1;
        const dot = ((mate.x - carrier.x) * ax + (mate.y - carrier.y) * ay) / (d * al);
        score += dot * 260;
      }
      if (score > bestScore) {
        bestScore = score;
        best = mate;
      }
    }
    return best;
  }

  function doPass(carrier, aimX, aimY) {
    const target = bestPassTarget(carrier, aimX, aimY);
    if (!target) return false;
    // Lead the receiver: the ball meets them where they are running to.
    const lead = 0.35;
    const tx = target.x + target.vx * lead;
    const ty = target.y + target.vy * lead;
    const d = dist(carrier.x, carrier.y, tx, ty);
    kickBall(carrier, tx, ty, clamp(d * 1.7, 380, 640), 0);
    return true;
  }

  function doShoot(carrier) {
    const goal = goalCentre(carrier.team);
    const spread = range(rng, -46, 46);
    const tx = goal.x + (carrier.team === 0 ? 30 : -30);
    const ty = goal.y + spread;
    const lift = range(rng, 150, 285);
    kickBall(carrier, tx, ty, SPEEDS.shoot, lift);
    state.crowd = Math.min(1, state.crowd + 0.25);
    return true;
  }

  function onGoal(scoringTeam, scorer) {
    state.score[scoringTeam] += 1;
    state.crowd = 1;
    const elapsed = state.matchSeconds - state.clock;
    state.lastGoal = { team: scoringTeam, scorer: scorer ? scorer.num : 0, minute: Math.floor(elapsed / 60) + 1 };
    state.scorers.push({ ...state.lastGoal, name: TEAMS[scoringTeam].short });
    state.phase = 'goal';
    state.phaseTimer = GOAL_PAUSE;
    state.ball.vx *= 0.15;
    state.ball.vy *= 0.15;
  }

  function restartAfterOut() {
    const ball = state.ball;
    const conceded = ball.lastTouch;
    const restartTeam = 1 - conceded;
    const inGoalArea = ball.x < PITCH.x || ball.x > PITCH.x + PITCH.w;
    if (inGoalArea) {
      // Goal kick: the defending goalkeeper takes it.
      const gk = state.players.find((p) => p.team === restartTeam && p.role === 'GK');
      ball.x = clamp(ball.x, PITCH.x + 60, PITCH.x + PITCH.w - 60);
      ball.y = CENTRE.y + (ball.y < CENTRE.y ? -120 : 120);
      giveBall(gk);
    } else {
      // Throw-in: the nearest player of the team that did not touch it last.
      const y = clamp(ball.y, PITCH.y + 16, PITCH.y + PITCH.h - 16);
      const x = clamp(ball.x, PITCH.x + 16, PITCH.x + PITCH.w - 16);
      let nearest = null;
      let nearestD = Infinity;
      for (const p of state.players) {
        if (p.team !== restartTeam || p.role === 'GK') continue;
        const d = dist(p.x, p.y, x, y);
        if (d < nearestD) {
          nearestD = d;
          nearest = p;
        }
      }
      ball.x = x;
      ball.y = y;
      giveBall(nearest);
    }
    return EVENT_OUT;
  }

  function stepBall(dt) {
    const ball = state.ball;
    if (ball.owner) {
      const c = ball.owner;
      ball.x = c.x + Math.cos(c.facing) * SPEEDS.dribble;
      ball.y = c.y + Math.sin(c.facing) * SPEEDS.dribble;
      ball.z = 0;
      return 0;
    }
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    ball.z += ball.vz * dt;
    if (ball.z > 0) {
      ball.vz -= SPEEDS.gravity * dt;
      ball.vx *= 1 - SPEEDS.ballAirDrag * dt;
      ball.vy *= 1 - SPEEDS.ballAirDrag * dt;
    } else {
      ball.z = 0;
      if (ball.vz < -70) ball.vz = -ball.vz * 0.45;
      else ball.vz = 0;
      const f = Math.max(0, 1 - SPEEDS.ballFriction * dt);
      ball.vx *= f;
      ball.vy *= f;
    }

    // A goal is the ball crossing a goal line inside the mouth, under the bar.
    const gy = CENTRE.y;
    if (ball.x < PITCH.x && Math.abs(ball.y - gy) < GOAL.halfHeight && ball.z < GOAL.crossbar) {
      onGoal(1, ball.lastKicker);
      return EVENT_GOAL;
    }
    if (ball.x > PITCH.x + PITCH.w && Math.abs(ball.y - gy) < GOAL.halfHeight && ball.z < GOAL.crossbar) {
      onGoal(0, ball.lastKicker);
      return EVENT_GOAL;
    }
    // The net stops a ball that went in; the frame stops one that did not.
    if (ball.x < PITCH.x - GOAL.depth || ball.x > PITCH.x + PITCH.w + GOAL.depth) {
      ball.x = clamp(ball.x, PITCH.x - GOAL.depth + 2, PITCH.x + PITCH.w + GOAL.depth - 2);
      ball.vx *= -0.2;
    }
    // Out of bounds: throw-in or goal kick.
    if (ball.y < PITCH.y || ball.y > PITCH.y + PITCH.h || ball.x < PITCH.x - 1 || ball.x > PITCH.x + PITCH.w + 1) {
      // A ball over the bar is out, not a goal.
      if (Math.abs(ball.y - gy) >= GOAL.halfHeight || ball.z >= GOAL.crossbar) return restartAfterOut();
      if (ball.y < PITCH.y || ball.y > PITCH.y + PITCH.h) return restartAfterOut();
    }
    if (ball.y < PITCH.y + 2) {
      ball.y = PITCH.y + 2;
      ball.vy = Math.abs(ball.vy) * 0.4;
    }
    if (ball.y > PITCH.y + PITCH.h - 2) {
      ball.y = PITCH.y + PITCH.h - 2;
      ball.vy = -Math.abs(ball.vy) * 0.4;
    }

    // Trapping: a slow, low ball at a player's feet is theirs.
    const speed = Math.hypot(ball.vx, ball.vy);
    for (const p of state.players) {
      if (ball.z > 28) continue;
      if (dist(p.x, p.y, ball.x, ball.y) < PLAYER_RADIUS + BALL_RADIUS + 3) {
        if (speed < 460) {
          giveBall(p);
          return 0;
        }
        // Too hot to trap: it skids off the player.
        ball.vx *= 0.72;
        ball.vy *= 0.72;
        break;
      }
    }
    return 0;
  }

  function movePlayer(p, tx, ty, speed, dt) {
    const dx = tx - p.x;
    const dy = ty - p.y;
    const d = Math.hypot(dx, dy);
    if (d < 2) {
      p.vx = 0;
      p.vy = 0;
      return;
    }
    const s = Math.min(speed, d / dt);
    p.vx = (dx / d) * s;
    p.vy = (dy / d) * s;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.facing = Math.atan2(dy, dx);
    p.x = clamp(p.x, PITCH.x - GOAL.depth - 8, PITCH.x + PITCH.w + GOAL.depth + 8);
    p.y = clamp(p.y, PITCH.y - 6, PITCH.y + PITCH.h + 6);
  }

  function aiDecide(p, dt) {
    const ball = state.ball;
    const ownGoal = goalCentre(1 - p.team);
    const oppGoal = goalCentre(p.team);
    const myTeamHasIt = ball.owner !== null && ball.owner.team === p.team;
    const oppHasIt = ball.owner !== null && ball.owner.team !== p.team;
    const home = formationSpot(p.team, p.slot);
    // The formation slides with the ball: attack when it is up the pitch.
    const shift = ((ball.x - CENTRE.x) / (PITCH.w / 2)) * (p.team === 0 ? 1 : -1);
    let tx = home.x + shift * 130;
    let ty = home.y + (ball.y - CENTRE.y) * 0.25;
    let speed = SPEEDS.ai;

    if (p.role === 'GK') {
      // Guard the line, tracking the ball across it; rush out for a loose ball nearby.
      tx = ownGoal.x + (p.team === 0 ? -26 : 26);
      ty = clamp(ball.y, CENTRE.y - 90, CENTRE.y + 90);
      if (!ball.owner && dist(p.x, p.y, ball.x, ball.y) < 190 && dist(ball.x, ball.y, ownGoal.x, CENTRE.y) < 260) {
        tx = ball.x;
        ty = ball.y;
        speed = SPEEDS.gk;
      } else if (ball.owner && ball.owner.team !== p.team && dist(ball.x, ball.y, ownGoal.x, CENTRE.y) < 200) {
        tx = ball.x;
        ty = ball.y;
        speed = SPEEDS.gk;
      }
      p.tx = tx;
      p.ty = ty;
      p.aiSpeed = speed;
      return;
    }

    if (ball.owner === p) {
      // With the ball: dribble at goal, pass when pressed, shoot in range.
      const dGoal = dist(p.x, p.y, oppGoal.x, oppGoal.y);
      tx = oppGoal.x;
      ty = oppGoal.y + range(rng, -40, 40);
      speed = SPEEDS.ai + 12;
      p.tx = tx;
      p.ty = ty;
      p.aiSpeed = speed;
      // Decide, with a little human wobble, every AI tick.
      let pressed = false;
      for (const opp of state.players) {
        if (opp.team !== p.team && dist(opp.x, opp.y, p.x, p.y) < 70) pressed = true;
      }
      if (dGoal < AI.shootRange && rng() < 0.55) {
        doShoot(p);
      } else if ((pressed && rng() < 0.7) || rng() < 0.12) {
        doPass(p);
      }
      return;
    }

    if (myTeamHasIt) {
      // Support: push up, find space ahead of the ball.
      tx = home.x + shift * 170 + (p.team === 0 ? 60 : -60);
      ty = home.y + (ball.y - CENTRE.y) * 0.35;
      if (p.role === 'FW') {
        tx = clamp(ball.x + (p.team === 0 ? 170 : -170), PITCH.x + 80, PITCH.x + PITCH.w - 80);
        ty = clamp(ball.y + (p.slot === 3 ? -110 : 110), PITCH.y + 40, PITCH.y + PITCH.h - 40);
      }
    } else if (oppHasIt) {
      // Press: the nearest outfield player hunts the carrier, the rest go goal-side.
      let nearest = true;
      for (const mate of state.players) {
        if (mate.team === p.team && mate.role !== 'GK' && mate !== p && dist(mate.x, mate.y, ball.x, ball.y) < dist(p.x, p.y, ball.x, ball.y)) nearest = false;
      }
      if (nearest && dist(p.x, p.y, ball.x, ball.y) < AI.pressRadius + 160) {
        tx = ball.owner.x;
        ty = ball.owner.y;
        speed = SPEEDS.ai + 18;
      } else {
        tx = (home.x + ball.owner.x) / 2 + (p.team === 0 ? -40 : 40);
        ty = (home.y + ball.owner.y) / 2;
      }
    } else {
      // Loose ball: the nearest chases it.
      let nearest = true;
      for (const mate of state.players) {
        if (mate.team === p.team && mate !== p && dist(mate.x, mate.y, ball.x, ball.y) < dist(p.x, p.y, ball.x, ball.y)) nearest = false;
      }
      if (nearest) {
        tx = ball.x;
        ty = ball.y;
        speed = SPEEDS.ai + 22;
      }
    }
    p.tx = tx;
    p.ty = ty;
    p.aiSpeed = speed;
  }

  function stepTackle(dt) {
    const ball = state.ball;
    if (!ball.owner) return;
    const carrier = ball.owner;
    for (const opp of state.players) {
      if (opp.team === carrier.team) continue;
      if (opp.tackleCooldown > 0) continue;
      if (dist(opp.x, opp.y, carrier.x, carrier.y) < TACKLE.radius) {
        opp.tackleHold += dt;
        if (opp.tackleHold > TACKLE.holdTime) {
          opp.tackleHold = 0;
          if (rng() < 0.8) {
            giveBall(opp);
            carrier.tackleCooldown = TACKLE.cooldown;
            return;
          }
          opp.tackleCooldown = 0.5;
        }
      } else {
        opp.tackleHold = Math.max(0, opp.tackleHold - dt * 2);
      }
    }
  }

  function step(dt, input, opts = {}) {
    let events = 0;
    state.crowd = Math.max(0, state.crowd - 0.22 * dt);

    if (state.phase === 'goal' || state.phase === 'kickoff') {
      state.phaseTimer -= dt;
      if (state.phaseTimer <= 0) {
        if (state.phase === 'goal') {
          state.kickoffTeam = 1 - state.lastGoal.team;
          resetPositions(state.kickoffTeam);
          state.phase = 'kickoff';
          state.phaseTimer = KICKOFF_PAUSE;
        } else {
          state.phase = 'play';
        }
      }
      // Everyone jogs back to position during the pause.
      for (const p of state.players) {
        const home = formationSpot(p.team, p.slot);
        if (state.phase === 'kickoff' && p.team === state.kickoffTeam && p.role === 'FW') continue;
        movePlayer(p, home.x, home.y, SPEEDS.ai * 0.7, dt);
      }
      if (state.ball.owner) stepBall(dt);
      return events;
    }
    if (state.phase === 'fulltime') return events;

    // The clock runs only while the ball is in play (never behind the title).
    if (opts.clock !== false) state.clock -= dt;
    if (state.clock <= 0) {
      state.clock = 0;
      state.phase = 'fulltime';
      state.ball.owner = null;
      return events | EVENT_FULLTIME;
    }

    const controlled = state.players[state.controlled];
    for (const p of state.players) {
      if (p.tackleCooldown > 0) p.tackleCooldown -= dt;
      p.aiTimer -= dt;
      if (p === controlled && state.phase === 'play') {
        // The human player: move, sprint on stamina, pass and shoot on triggers.
        const mv = input.move;
        let speed = SPEEDS.walk;
        const wantsSprint = input.sprint && p.stamina > 0;
        if (wantsSprint && p.stamina > STAMINA.tiredBelow) speed = SPEEDS.sprint;
        else if (p.stamina <= STAMINA.tiredBelow) speed = SPEEDS.walk * STAMINA.tiredFactor;
        if (wantsSprint) p.stamina = Math.max(0, p.stamina - STAMINA.sprintDrain * dt);
        else p.stamina = Math.min(STAMINA.max, p.stamina + STAMINA.regen * dt);
        if (mv.x !== 0 || mv.y !== 0) {
          p.x = clamp(p.x + mv.x * speed * dt, PITCH.x - GOAL.depth - 8, PITCH.x + PITCH.w + GOAL.depth + 8);
          p.y = clamp(p.y + mv.y * speed * dt, PITCH.y - 6, PITCH.y + PITCH.h + 6);
          p.facing = Math.atan2(mv.y, mv.x);
          p.vx = mv.x * speed;
          p.vy = mv.y * speed;
        } else {
          p.vx = 0;
          p.vy = 0;
        }
        if (state.ball.owner === p) {
          if (input.pass) {
            if (doPass(p, input.mouseInside ? input.mouseX : undefined, input.mouseInside ? input.mouseY : undefined)) events |= EVENT_KICK;
          } else if (input.shoot) {
            if (doShoot(p)) events |= EVENT_SHOT;
          }
        }
      } else {
        if (p.aiTimer <= 0) {
          aiDecide(p, dt);
          p.aiTimer = AI.reactEvery;
        }
        movePlayer(p, p.tx, p.ty, p.aiSpeed ?? SPEEDS.ai, dt);
      }
    }

    stepTackle(dt);
    events |= stepBall(dt);
    if (state.phase === 'play') pickControlled();
    return events;
  }

  reset();

  return { state, reset, step, doPass, doShoot, pickControlled };
}
