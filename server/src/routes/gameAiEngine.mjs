import crypto from 'node:crypto';

// ---------------------------------------------------------------------------
// 1. Smart Tic-Tac-Toe AI (Optimal Minimax Solver)
// ---------------------------------------------------------------------------
const TTT_LINES = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];

function checkTttWinnerMark(board) {
  for (const [a, b, c] of TTT_LINES) {
    if (board[a] && board[a] === board[b] && board[a] === board[c]) return board[a];
  }
  return null;
}

export function chooseBestTttCell(board, botMark, oppMark) {
  const empties = [];
  for (let i = 0; i < 9; i++) {
    if (!board[i]) empties.push(i);
  }
  if (empties.length === 0) return -1;
  if (empties.length === 9) return 4;

  // Immediate win check
  for (const idx of empties) {
    board[idx] = botMark;
    if (checkTttWinnerMark(board) === botMark) {
      board[idx] = null;
      return idx;
    }
    board[idx] = null;
  }
  // Immediate block check
  for (const idx of empties) {
    board[idx] = oppMark;
    if (checkTttWinnerMark(board) === oppMark) {
      board[idx] = null;
      return idx;
    }
    board[idx] = null;
  }

  function minimax(b, depth, isMax, alpha, beta) {
    const w = checkTttWinnerMark(b);
    if (w === botMark) return 10 - depth;
    if (w === oppMark) return -10 + depth;
    if (b.every(Boolean)) return 0;

    if (isMax) {
      let best = -99;
      for (let i = 0; i < 9; i++) {
        if (b[i]) continue;
        b[i] = botMark;
        const val = minimax(b, depth + 1, false, alpha, beta);
        b[i] = null;
        if (val > best) best = val;
        if (best > alpha) alpha = best;
        if (beta <= alpha) break;
      }
      return best;
    }
    let best = 99;
    for (let i = 0; i < 9; i++) {
      if (b[i]) continue;
      b[i] = oppMark;
      const val = minimax(b, depth + 1, true, alpha, beta);
      b[i] = null;
      if (val < best) best = val;
      if (best < beta) beta = best;
      if (beta <= alpha) break;
    }
    return best;
  }

  let bestScore = -999;
  const tiedBest = [];
  for (const idx of empties) {
    board[idx] = botMark;
    const sc = minimax(board, 0, false, -999, 999);
    board[idx] = null;
    if (sc > bestScore) {
      bestScore = sc;
      tiedBest.length = 0;
      tiedBest.push(idx);
    } else if (sc === bestScore) {
      tiedBest.push(idx);
    }
  }
  if (tiedBest.includes(4)) return 4;
  const preferredCorners = tiedBest.filter((i) => i === 0 || i === 2 || i === 6 || i === 8);
  const pool = preferredCorners.length > 0 ? preferredCorners : tiedBest;
  return pool[crypto.randomInt(pool.length)];
}

// ---------------------------------------------------------------------------
// 2. Smart Ludo Tactical AI (Multi-token deployment, capture, safety, home)
// ---------------------------------------------------------------------------
export function chooseBestLudoToken({
  tokensBySeat,
  seatIdx,
  dice,
  movable,
  safeTiles,
  homeStep,
  getGlobalTile,
}) {
  if (!movable || movable.length === 0) return null;
  if (movable.length === 1) return movable[0];

  const myTokens = tokensBySeat[seatIdx] || [];
  const activeCount = myTokens.filter((s) => s >= 0 && s < homeStep).length;

  const isGlobalTileThreatened = (gTile, mySeat) => {
    if (gTile < 0 || safeTiles.has(gTile)) return false;
    for (let os = 0; os < tokensBySeat.length; os++) {
      if (os === mySeat) continue;
      const otks = tokensBySeat[os] || [];
      for (const opPos of otks) {
        if (opPos < 0 || opPos > 42) continue;
        for (let r = 1; r <= 6; r++) {
          if (opPos + r <= 42 && getGlobalTile(os, opPos + r) === gTile) {
            return true;
          }
        }
      }
    }
    return false;
  };

  let bestIdx = movable[0];
  let bestScore = -1e9;

  for (const idx of movable) {
    const fromStep = myTokens[idx];
    const toStep = fromStep === -1 ? 0 : fromStep + dice;
    const fromGlobal = getGlobalTile(seatIdx, fromStep);
    const toGlobal = getGlobalTile(seatIdx, toStep);

    let score = 0;

    // 1. Capture enemy token (bonus turn + set opponent back to base)
    if (toGlobal >= 0 && !safeTiles.has(toGlobal)) {
      let maxOppProg = -1;
      for (let os = 0; os < tokensBySeat.length; os++) {
        if (os === seatIdx) continue;
        for (const opStep of tokensBySeat[os] || []) {
          if (getGlobalTile(os, opStep) === toGlobal) {
            maxOppProg = Math.max(maxOppProg, opStep);
          }
        }
      }
      if (maxOppProg >= 0) {
        score += 1700 + maxOppProg * 5;
      }
    }

    // 2. Finish exact entry into Home (bonus turn + locked score)
    if (toStep === homeStep) {
      score += 1400;
    }

    // 3. Spawn new token out of base on 6 instead of blindly pushing a single piece
    if (fromStep === -1 && dice === 6) {
      score += activeCount < 2 ? 1250 : activeCount < 3 ? 1050 : 880;
    }

    // 4. Cross safely into Home Stretch (steps 43..46)
    if (fromStep >= 0 && fromStep <= 42 && toStep >= 43 && toStep < homeStep) {
      score += 820 + fromStep * 2;
    }

    const fromThreatened = fromStep >= 0 && isGlobalTileThreatened(fromGlobal, seatIdx);
    const fromSafe = fromGlobal >= 0 && safeTiles.has(fromGlobal);
    const toThreatened = toStep <= 42 && isGlobalTileThreatened(toGlobal, seatIdx);
    const toSafe = toGlobal >= 0 && safeTiles.has(toGlobal);

    // 5. Escape danger onto a star or safe spot
    if (fromThreatened) {
      score += toSafe || !toThreatened ? 560 : 210;
    }

    // 6. Land on a Star safe tile
    if (toSafe && fromStep >= 0) {
      score += 360;
    }

    // 7. Avoid stepping off a safe star onto a threatened tile
    if (fromSafe && toThreatened) {
      score -= 420;
    } else if (!fromSafe && toThreatened) {
      score -= 260 + toStep * 3;
    }

    // 8. Hunt bonus: position within 1..5 tiles behind an exposed opponent
    if (toGlobal >= 0 && toStep <= 40) {
      for (let r = 1; r <= 5; r++) {
        const aheadTile = getGlobalTile(seatIdx, toStep + r);
        if (aheadTile >= 0 && !safeTiles.has(aheadTile)) {
          for (let os = 0; os < tokensBySeat.length; os++) {
            if (os === seatIdx) continue;
            if ((tokensBySeat[os] || []).some((opStep) => getGlobalTile(os, opStep) === aheadTile)) {
              score += 165;
            }
          }
        }
      }
    }

    // 9. Stack protection: doubling up with friendly token is safe on many boards / steady advance tie-breaker
    if (fromStep >= 0) {
      score += toStep * 2.5;
    }

    if (score > bestScore) {
      bestScore = score;
      bestIdx = idx;
    }
  }

  return bestIdx;
}

// ---------------------------------------------------------------------------
// 3. Smart Physics-Accurate Carrom AI (2D Ghost-Ball + Collision Sim)
// ---------------------------------------------------------------------------
const CARROM_BOARD = 400;
const CARROM_WALL = 40.6;
const CARROM_POCKETS = [
  { x: 51.6, y: 51.6 },
  { x: 348.4, y: 51.6 },
  { x: 51.6, y: 348.4 },
  { x: 348.4, y: 348.4 },
];
const CARROM_POCKET_R = 20.5;
const CARROM_PUCK_R = 9.5;
const CARROM_STRIKER_R = 13.0;

export function simulateCarromPhysics(initialPucks, strikerX, strikerY, vx, vy) {
  const pucks = initialPucks.map((p) => ({ ...p, vx: 0, vy: 0 }));
  const striker = { x: strikerX, y: strikerY, vx, vy, pocketed: false };
  const pocketedIds = [];

  const bodies = [
    { ref: striker, isStriker: true, r: CARROM_STRIKER_R, mass: 2.2 },
    ...pucks.filter((p) => !p.pocketed).map((p) => ({ ref: p, isStriker: false, r: CARROM_PUCK_R, mass: 1.0 })),
  ];

  const minC_striker = CARROM_WALL + CARROM_STRIKER_R;
  const maxC_striker = CARROM_BOARD - CARROM_WALL - CARROM_STRIKER_R;

  for (let tick = 0; tick < 360; tick++) {
    for (let sub = 0; sub < 2; sub++) {
      for (const b of bodies) {
        const obj = b.ref;
        if (obj.pocketed) continue;
        obj.x += obj.vx * 0.5;
        obj.y += obj.vy * 0.5;

        const minC = CARROM_WALL + b.r;
        const maxC = CARROM_BOARD - CARROM_WALL - b.r;
        if (obj.x < minC) {
          obj.x = minC;
          obj.vx = Math.abs(obj.vx) * 0.85;
        } else if (obj.x > maxC) {
          obj.x = maxC;
          obj.vx = -Math.abs(obj.vx) * 0.85;
        }
        if (obj.y < minC) {
          obj.y = minC;
          obj.vy = Math.abs(obj.vy) * 0.85;
        } else if (obj.y > maxC) {
          obj.y = maxC;
          obj.vy = -Math.abs(obj.vy) * 0.85;
        }

        for (const pk of CARROM_POCKETS) {
          if (Math.hypot(obj.x - pk.x, obj.y - pk.y) < CARROM_POCKET_R + 1.5) {
            obj.pocketed = true;
            obj.vx = 0;
            obj.vy = 0;
            if (!b.isStriker && !pocketedIds.includes(obj.id)) {
              pocketedIds.push(obj.id);
            }
            break;
          }
        }
      }

      for (let i = 0; i < bodies.length; i++) {
        const a = bodies[i];
        if (a.ref.pocketed) continue;
        for (let j = i + 1; j < bodies.length; j++) {
          const b = bodies[j];
          if (b.ref.pocketed) continue;
          const dx = b.ref.x - a.ref.x;
          const dy = b.ref.y - a.ref.y;
          const dist = Math.hypot(dx, dy);
          const minDist = a.r + b.r;
          if (dist > 0.001 && dist < minDist) {
            const nx = dx / dist;
            const ny = dy / dist;
            const overlap = minDist - dist;
            const totalMass = a.mass + b.mass;
            a.ref.x -= nx * overlap * (b.mass / totalMass);
            a.ref.y -= ny * overlap * (b.mass / totalMass);
            b.ref.x += nx * overlap * (a.mass / totalMass);
            b.ref.y += ny * overlap * (a.mass / totalMass);

            const dvx = b.ref.vx - a.ref.vx;
            const dvy = b.ref.vy - a.ref.vy;
            const relVel = dvx * nx + dvy * ny;
            if (relVel < 0) {
              const restitution = 0.88;
              const impulse = (-(1 + restitution) * relVel) / (1 / a.mass + 1 / b.mass);
              a.ref.vx -= (impulse / a.mass) * nx;
              a.ref.vy -= (impulse / a.mass) * ny;
              b.ref.vx += (impulse / b.mass) * nx;
              b.ref.vy += (impulse / b.mass) * ny;
            }
          }
        }
      }
    }

    let moving = false;
    for (const b of bodies) {
      const obj = b.ref;
      if (obj.pocketed) continue;
      obj.vx *= 0.974;
      obj.vy *= 0.974;
      if (Math.hypot(obj.vx, obj.vy) < 0.08) {
        obj.vx = 0;
        obj.vy = 0;
      } else {
        moving = true;
      }
    }
    if (!moving) break;
  }

  // Clamp coordinates cleanly
  const cleanPucks = pucks.map((p) => ({
    id: p.id,
    color: p.color,
    pocketed: p.pocketed,
    x: Math.round(Math.max(minC_striker - 10, Math.min(maxC_striker + 10, p.x)) * 10) / 10,
    y: Math.round(Math.max(minC_striker - 10, Math.min(maxC_striker + 10, p.y)) * 10) / 10,
  }));

  return {
    pucks: cleanPucks,
    pocketedIds,
    strikerFouled: Boolean(striker.pocketed),
  };
}

function segmentDistanceSq(ax, ay, bx, by, px, py) {
  const vx = bx - ax;
  const vy = by - ay;
  const lenSq = vx * vx + vy * vy || 1;
  let t = ((px - ax) * vx + (py - ay) * vy) / lenSq;
  t = Math.max(0.02, Math.min(0.98, t));
  const cx = ax + t * vx;
  const cy = ay + t * vy;
  return (px - cx) * (px - cx) + (py - cy) * (py - cy);
}

export function planSmartCarromShot(state, seatIdx) {
  const strikerY = seatIdx % 2 === 0 ? 319 : 81;
  const activePucks = (state.pucks || []).filter((p) => !p.pocketed);
  const stdPucks = activePucks.filter((p) => p.color !== 'queen');
  const queen = activePucks.find((p) => p.color === 'queen');
  const mustCoverQueen = state.queenPendingSeat === seatIdx;

  // Target selection order: cover pending Queen first -> standard pucks / Queen
  const candidateTargets = mustCoverQueen
    ? stdPucks
    : [...stdPucks, ...(queen ? [queen] : [])];

  const geomCandidates = [];
  const impactDist = CARROM_PUCK_R + CARROM_STRIKER_R;
  const sliderCandidates = [120, 148, 174, 200, 226, 252, 280];

  for (const tgt of candidateTargets) {
    for (const pk of CARROM_POCKETS) {
      const pdx = pk.x - tgt.x;
      const pdy = pk.y - tgt.y;
      const pLen = Math.hypot(pdx, pdy) || 1;
      const nx = pdx / pLen;
      const ny = pdy / pLen;

      // Ideal ghost position where striker must touch target
      const gx = tgt.x - nx * impactDist;
      const gy = tgt.y - ny * impactDist;

      for (const sx of sliderCandidates) {
        // Ensure striker does not spawn overlapping any puck
        const overlaps = activePucks.some((op) => Math.hypot(op.x - sx, op.y - strikerY) < impactDist + 1);
        if (overlaps) continue;

        const sdx = gx - sx;
        const sdy = gy - strikerY;
        const sLen = Math.hypot(sdx, sdy) || 1;
        const cutDot = (sdx / sLen) * nx + (sdy / sLen) * ny;
        if (cutDot < 0.42) continue; // Filter impossible thin cuts

        // Check trajectory obstacles
        let clear = true;
        for (const obs of activePucks) {
          if (obs.id === tgt.id) continue;
          if (segmentDistanceSq(tgt.x, tgt.y, pk.x, pk.y, obs.x, obs.y) < (CARROM_PUCK_R * 2) ** 2) {
            clear = false;
            break;
          }
          if (segmentDistanceSq(sx, strikerY, gx, gy, obs.x, obs.y) < impactDist ** 2) {
            clear = false;
            break;
          }
        }

        const heuristic = cutDot * 100 + (clear ? 150 : 0) - pLen * 0.25 + (tgt.color === 'queen' && !mustCoverQueen ? 20 : 0);
        const speed = Math.max(12.5, Math.min(18.5, 11.5 + (pLen + sLen) * 0.022));
        geomCandidates.push({
          sx,
          sy: strikerY,
          vx: (sdx / sLen) * speed,
          vy: (sdy / sLen) * speed,
          heuristic,
        });
      }
    }
  }

  geomCandidates.sort((a, b) => b.heuristic - a.heuristic);

  // Add fallback break/cluster scatter shots so bot always breaks cleanly on Turn 0
  if (activePucks.length > 0) {
    const pick = candidateTargets[0] || activePucks[0];
    for (const sx of [200, 145, 255]) {
      const dx = pick.x - sx;
      const dy = pick.y - strikerY;
      const d = Math.hypot(dx, dy) || 1;
      geomCandidates.push({
        sx,
        sy: strikerY,
        vx: (dx / d) * 16.5,
        vy: (dy / d) * 16.5,
        heuristic: 1,
      });
    }
  }

  let bestShot = null;
  let bestScore = -1e9;
  const maxTry = Math.min(14, geomCandidates.length);
  for (let i = 0; i < maxTry; i++) {
    const c = geomCandidates[i];
    const sim = simulateCarromPhysics(state.pucks || [], c.sx, c.sy, c.vx, c.vy);
    const hasQueen = sim.pocketedIds.includes('queen');
    const stdCount = sim.pocketedIds.filter((id) => id !== 'queen').length;
    let score = stdCount * 600 + (hasQueen ? (mustCoverQueen ? 1200 : 850) : 0);
    if (mustCoverQueen && stdCount > 0 && !sim.strikerFouled) score += 2000;
    if (sim.strikerFouled) score -= 1800;
    score += c.heuristic * 0.1;

    if (score > bestScore) {
      bestScore = score;
      const spd = Math.hypot(c.vx, c.vy) || 1;
      bestShot = {
        strikerX: c.sx,
        strikerY: c.sy,
        vx: Math.round(c.vx * 100) / 100,
        vy: Math.round(c.vy * 100) / 100,
        aimDrag: {
          x: Math.round((c.sx - (c.vx / spd) * 58) * 10) / 10,
          y: Math.round((c.sy - (c.vy / spd) * 58) * 10) / 10,
        },
        sim,
      };
    }
    if (score >= 1200 && !sim.strikerFouled) break; // Found crisp clean pot
  }

  if (!bestShot) {
    const sim = simulateCarromPhysics(state.pucks || [], 200, strikerY, 0, strikerY > 200 ? -15 : 15);
    bestShot = {
      strikerX: 200,
      strikerY,
      vx: 0,
      vy: strikerY > 200 ? -15 : 15,
      aimDrag: { x: 200, y: strikerY > 200 ? strikerY + 55 : strikerY - 55 },
      sim,
    };
  }
  return bestShot;
}

// ---------------------------------------------------------------------------
// 4. Smart Royal UNO Cards AI
// ---------------------------------------------------------------------------
export function chooseBestCardsMove({ hand, topCard, activeColor, direction, hands, seatIdx, cardColors }) {
  const validIndices = [];
  for (let i = 0; i < hand.length; i++) {
    const c = hand[i];
    if (c.color === 'wild' || c.color === activeColor || c.value === topCard?.value) {
      validIndices.push(i);
    }
  }
  if (validIndices.length === 0) return null;

  const nextIdx = (seatIdx + direction + hands.length) % hands.length;
  const nextCount = (hands[nextIdx] || []).length;
  const colorCounts = {};
  for (const col of cardColors) colorCounts[col] = 0;
  for (const c of hand) {
    if (c.color !== 'wild') colorCounts[c.color] = (colorCounts[c.color] || 0) + 1;
  }

  let bestIdx = validIndices[0];
  let bestScore = -1e9;
  for (const idx of validIndices) {
    const c = hand[idx];
    let score = 0;
    if (hand.length === 1) score += 10000;
    if (nextCount <= 2) {
      if (c.value === '+4') score += 950;
      else if (c.value === '+2') score += 880;
      else if (c.value === 'Skip' || (c.value === 'Rev' && hands.length === 2)) score += 820;
    }
    if (c.color === 'wild') {
      score -= nextCount <= 2 ? 0 : 250;
    } else {
      score += (colorCounts[c.color] || 0) * 38;
      if (c.value === '+2' || c.value === 'Skip' || c.value === 'Rev') score += 95;
      else score += Number(c.value || 0) * 4;
    }
    if (score > bestScore) {
      bestScore = score;
      bestIdx = idx;
    }
  }

  let bestWildColor = cardColors[0];
  let maxColCount = -1;
  for (const col of cardColors) {
    if ((colorCounts[col] || 0) > maxColCount) {
      maxColCount = colorCounts[col] || 0;
      bestWildColor = col;
    }
  }
  return { cardIndex: bestIdx, chosenColor: bestWildColor };
}

// ---------------------------------------------------------------------------
// 5. Jili-Style Royal Roulette Multiplayer Engine (37 Pockets + Lucky Multipliers)
// ---------------------------------------------------------------------------
export const ROULETTE_WHEEL_ORDER = [
  0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10,
  5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26,
];
export const ROULETTE_RED_NUMBERS = new Set([
  1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36,
]);

export function getRouletteColor(n) {
  if (n === 0) return 'green';
  return ROULETTE_RED_NUMBERS.has(n) ? 'red' : 'black';
}

export function generateRoyalLuckyNumbers() {
  const count = 3;
  const multPool = [50, 88, 100, 150, 200];
  const chosen = new Set();
  const out = [];
  while (chosen.size < count) {
    const n = crypto.randomInt(37);
    if (!chosen.has(n)) {
      chosen.add(n);
      out.push({ num: n, mult: multPool[crypto.randomInt(multPool.length)] });
    }
  }
  return out;
}

export function isValidRouletteTarget(target) {
  const s = String(target || '');
  if (/^n:(?:[0-9]|[12][0-9]|3[0-6])$/.test(s)) return true;
  return ['red', 'black', 'even', 'odd', 'low', 'high', 'doz1', 'doz2', 'doz3', 'col1', 'col2', 'col3'].includes(s);
}

export function computeRouletteBetReturn(target, amount, winNum, luckyNumbers = []) {
  const bet = Math.max(0, Math.floor(Number(amount || 0)));
  if (bet <= 0) return 0;
  if (target === `n:${winNum}`) {
    const lucky = luckyNumbers.find((ln) => ln.num === winNum);
    return bet * (lucky ? lucky.mult : 36);
  }
  if (winNum === 0) return 0;
  if (target === 'red') return ROULETTE_RED_NUMBERS.has(winNum) ? bet * 2 : 0;
  if (target === 'black') return !ROULETTE_RED_NUMBERS.has(winNum) ? bet * 2 : 0;
  if (target === 'even') return winNum % 2 === 0 ? bet * 2 : 0;
  if (target === 'odd') return winNum % 2 === 1 ? bet * 2 : 0;
  if (target === 'low') return winNum >= 1 && winNum <= 18 ? bet * 2 : 0;
  if (target === 'high') return winNum >= 19 && winNum <= 36 ? bet * 2 : 0;
  if (target === 'doz1') return winNum >= 1 && winNum <= 12 ? bet * 3 : 0;
  if (target === 'doz2') return winNum >= 13 && winNum <= 24 ? bet * 3 : 0;
  if (target === 'doz3') return winNum >= 25 && winNum <= 36 ? bet * 3 : 0;
  if (target === 'col1') return winNum % 3 === 1 ? bet * 3 : 0;
  if (target === 'col2') return winNum % 3 === 2 ? bet * 3 : 0;
  if (target === 'col3') return winNum % 3 === 0 ? bet * 3 : 0;
  return 0;
}

export function generateSmartRouletteBotBets(bankroll, history = [], luckyNumbers = []) {
  const chips = Math.max(0, Math.floor(Number(bankroll || 0)));
  if (chips < 50) return [];
  const unit = chips >= 5000 ? 500 : chips >= 1500 ? 200 : 50;
  const bets = [];

  // Track recent Red vs Black streak for balanced outside hedging
  const recentColors = history.slice(-4).map((h) => h.color);
  const redStreak = recentColors.filter((c) => c === 'red').length;
  const outsideTarget = redStreak >= 3 ? 'black' : recentColors.filter((c) => c === 'black').length >= 3 ? 'red' : crypto.randomInt(2) === 0 ? 'red' : 'black';

  let remaining = chips;
  if (remaining >= unit * 2) {
    bets.push({ target: outsideTarget, amount: unit * 2 });
    remaining -= unit * 2;
  }
  const dozChoice = ['doz1', 'doz2', 'doz3'][crypto.randomInt(3)];
  if (remaining >= unit) {
    bets.push({ target: dozChoice, amount: unit });
    remaining -= unit;
  }
  // Sprinkle on a Jili Fortune Number + wheel neighbor
  const lucky = luckyNumbers[0];
  const straightChip = Math.min(remaining, Math.max(50, Math.floor(unit * 0.5)));
  if (lucky && straightChip >= 50) {
    bets.push({ target: `n:${lucky.num}`, amount: straightChip });
    remaining -= straightChip;
    const wheelIdx = ROULETTE_WHEEL_ORDER.indexOf(lucky.num);
    if (wheelIdx >= 0 && remaining >= straightChip) {
      const neighborNum = ROULETTE_WHEEL_ORDER[(wheelIdx + 1) % ROULETTE_WHEEL_ORDER.length];
      bets.push({ target: `n:${neighborNum}`, amount: straightChip });
    }
  }
  return bets;
}

export function createInitialRouletteState(players) {
  return {
    round: 1,
    totalRounds: 5,
    chips: players.map(() => 10000),
    pendingBets: players.map(() => []),
    ready: players.map((p) => Boolean(p.isBot)),
    luckyNumbers: generateRoyalLuckyNumbers(),
    history: [],
    lastSpin: null,
    seq: 1,
    turnIndex: 0,
    lastEvent: 'Round 1/5 • Place chips & Spin Royal Wheel!',
  };
}
