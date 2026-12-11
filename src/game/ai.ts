import { ToroidalGrid } from '../engine/grid';
import { applyTurn, TurnAction, Vec3 } from '../engine/math3d';
import { Agent } from './types';

const STEER_ACTIONS: readonly TurnAction[] = ['left', 'right', 'up', 'down'];

/**
 * Steering logic for computer-controlled Chasers and Demonstration Mode autopilot.
 * Keeps AI pluggable so future difficulty modes or distinct chaser personalities can be added cleanly.
 */
export function chooseChaserTurn(
  chaser: Agent,
  player: Agent,
  grid: ToroidalGrid,
  rng: () => number = Math.random
): TurnAction | null {
  const fwdClear = grid.rayClearance(chaser.pos, chaser.orientation.forward, 6);

  // If immediate cell ahead is blocked, MUST pick the safest available turn
  if (fwdClear === 0) {
    return pickBestTurn(chaser, player.pos, grid, false, rng);
  }

  // If wall is 1 step away, high chance to turn early (allows occasional crashes so player can trap chasers!)
  if (fwdClear === 1 && rng() < 0.78) {
    return pickBestTurn(chaser, player.pos, grid, true, rng);
  }

  // Periodically turn to weave a 3D knot and steer loosely toward the player's zone
  const turnChance = chaser.stepsSinceTurn >= 4 ? 0.28 : 0.12;
  if (rng() < turnChance) {
    const candidate = pickBestTurn(chaser, player.pos, grid, true, rng);
    if (candidate) {
      const turned = applyTurn(chaser.orientation, candidate);
      if (grid.rayClearance(chaser.pos, turned.forward, 4) >= 2) {
        return candidate;
      }
    }
  }

  return null;
}

/**
 * Autopilot for the classic "Demonstration required? y/n" mode.
 * Flies defensively to showcase the 3D knot building up over time.
 */
export function chooseDemoAutopilotTurn(
  player: Agent,
  grid: ToroidalGrid,
  rng: () => number = Math.random
): TurnAction | null {
  const fwdClear = grid.rayClearance(player.pos, player.orientation.forward, 8);
  if (fwdClear <= 1) {
    return pickBestTurn(player, null, grid, false, rng);
  }
  if (player.stepsSinceTurn >= 3 && rng() < 0.26) {
    const best = pickBestTurn(player, null, grid, false, rng);
    if (best) {
      const nextO = applyTurn(player.orientation, best);
      if (grid.rayClearance(player.pos, nextO.forward, 5) >= 3) {
        return best;
      }
    }
  }
  return null;
}

function pickBestTurn(
  agent: Agent,
  targetPos: Vec3 | null,
  grid: ToroidalGrid,
  biasTowardTarget: boolean,
  rng: () => number
): TurnAction | null {
  let bestAction: TurnAction | null = null;
  let bestScore = -Infinity;

  for (const action of STEER_ACTIONS) {
    const nextOrient = applyTurn(agent.orientation, action);
    const clearance = grid.rayClearance(agent.pos, nextOrient.forward, 7);
    if (clearance === 0) continue;

    let score = clearance * 2.5 + rng() * 1.6;

    if (biasTowardTarget && targetPos) {
      const dx = grid.signedDelta(agent.pos.x, targetPos.x);
      const dy = grid.signedDelta(agent.pos.y, targetPos.y);
      const dz = grid.signedDelta(agent.pos.z, targetPos.z);
      const alignment =
        dx * nextOrient.forward.x +
        dy * nextOrient.forward.y +
        dz * nextOrient.forward.z;
      if (alignment > 0) {
        score += 1.8;
      }
    }

    if (score > bestScore) {
      bestScore = score;
      bestAction = action;
    }
  }

  return bestAction;
}
