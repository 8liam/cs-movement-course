import { WATER_LEVEL, vec3 } from '@unsurf/cs-movement';
import type { PlayerController, Vec3 } from '@unsurf/cs-movement';

type VecField = 'origin' | 'velocity' | 'groundNormal' | 'ladderNormal' | 'waterJumpVel' | 'landingVelocity' | 'prevPos' | 'currPos';
type PlainField =
  | 'yaw' | 'pitch' | 'onGround' | 'surfaceFriction' | 'ducked' | 'ducking' | 'duckFlag' | 'duckHeld' | 'duckFrac' | 'duckSpeed'
  | 'rawDuckPrev' | 'lastDuckTime' | 'fullDuckX' | 'fullDuckZ' | 'duckTimer' | 'maxSpeed' | 'time' | 'onLadder' | 'waterLevel' | 'waterJumpTime'
  | 'surfing' | 'surfedSinceGrounded' | 'landPunch' | 'stamina' | 'oldJump' | 'ladderJumpAllowedAt' | 'hasWalkMovedSinceLastJump'
  | 'fallVelocity' | 'groundTicksSinceLanding' | 'hasJumpedBefore' | 'stuckTicks' | 'blockedTicks';

/** All that a player carries from one tick to the next, without the player. A search keeps many thousands of these. */
export type Body = Pick<PlayerController, VecField | PlainField | 'input' | 'kztPrestrafe' | 'simpleKz'>;

function copyVec(to: Vec3, { x, y, z }: Readonly<Vec3>): void {
  to.x = x;
  to.y = y;
  to.z = z;
}

/** Runs on every tick. A loop over names is many times slower. */
export function copyBody(to: Body, from: Readonly<Body>): void {
  copyVec(to.origin, from.origin);
  copyVec(to.velocity, from.velocity);
  copyVec(to.groundNormal, from.groundNormal);
  copyVec(to.ladderNormal, from.ladderNormal);
  copyVec(to.waterJumpVel, from.waterJumpVel);
  copyVec(to.landingVelocity, from.landingVelocity);
  copyVec(to.prevPos, from.prevPos);
  copyVec(to.currPos, from.currPos);
  to.yaw = from.yaw;
  to.pitch = from.pitch;
  to.onGround = from.onGround;
  to.surfaceFriction = from.surfaceFriction;
  to.ducked = from.ducked;
  to.ducking = from.ducking;
  to.duckFlag = from.duckFlag;
  to.duckHeld = from.duckHeld;
  to.duckFrac = from.duckFrac;
  to.duckSpeed = from.duckSpeed;
  to.rawDuckPrev = from.rawDuckPrev;
  to.lastDuckTime = from.lastDuckTime;
  to.fullDuckX = from.fullDuckX;
  to.fullDuckZ = from.fullDuckZ;
  to.duckTimer = from.duckTimer;
  to.maxSpeed = from.maxSpeed;
  to.time = from.time;
  to.onLadder = from.onLadder;
  to.waterLevel = from.waterLevel;
  to.waterJumpTime = from.waterJumpTime;
  to.surfing = from.surfing;
  to.surfedSinceGrounded = from.surfedSinceGrounded;
  to.landPunch = from.landPunch;
  to.stamina = from.stamina;
  to.oldJump = from.oldJump;
  to.ladderJumpAllowedAt = from.ladderJumpAllowedAt;
  to.hasWalkMovedSinceLastJump = from.hasWalkMovedSinceLastJump;
  to.fallVelocity = from.fallVelocity;
  to.groundTicksSinceLanding = from.groundTicksSinceLanding;
  to.hasJumpedBefore = from.hasJumpedBefore;
  to.stuckTicks = from.stuckTicks;
  to.blockedTicks = from.blockedTicks;
  const { boost, active, turned, still, yaw } = from.kztPrestrafe;
  to.kztPrestrafe.boost = boost;
  to.kztPrestrafe.active = active;
  to.kztPrestrafe.turned = turned;
  to.kztPrestrafe.still = still;
  to.kztPrestrafe.yaw = yaw;
  const skz = from.simpleKz;
  to.simpleKz.bonus = skz.bonus;
  to.simpleKz.boost = skz.boost;
  to.simpleKz.active = skz.active;
  to.simpleKz.landed = skz.landed;
  to.simpleKz.turnRate = skz.turnRate;
  to.simpleKz.still = skz.still;
  to.simpleKz.isTurningLeft = skz.isTurningLeft;
  to.simpleKz.wasOnGround = skz.wasOnGround;
  to.simpleKz.sinceJump = skz.sinceJump;
  to.simpleKz.yaw = skz.yaw;
  const { forward, back, left, right, jump, duck, walk, reset } = from.input;
  to.input.forward = forward;
  to.input.back = back;
  to.input.left = left;
  to.input.right = right;
  to.input.jump = jump;
  to.input.duck = duck;
  to.input.walk = walk;
  to.input.reset = reset;
}

function blank(): Body {
  return {
    origin: vec3(), velocity: vec3(), groundNormal: vec3(), ladderNormal: vec3(), waterJumpVel: vec3(), landingVelocity: vec3(), prevPos: vec3(), currPos: vec3(),
    yaw: 0, pitch: 0, onGround: false, surfaceFriction: 1, ducked: false, ducking: false, duckFlag: false, duckHeld: false, duckFrac: 0, duckSpeed: 0,
    rawDuckPrev: false, lastDuckTime: 0, fullDuckX: 0, fullDuckZ: 0, duckTimer: 0, maxSpeed: 0, time: 0, onLadder: false, waterLevel: WATER_LEVEL.NotInWater, waterJumpTime: 0,
    surfing: false, surfedSinceGrounded: false, landPunch: 0, stamina: 0, oldJump: false, ladderJumpAllowedAt: 0, hasWalkMovedSinceLastJump: false,
    fallVelocity: 0, groundTicksSinceLanding: 0, hasJumpedBefore: false, stuckTicks: 0, blockedTicks: 0,
    input: { forward: false, back: false, left: false, right: false, jump: false, duck: false, walk: false, reset: false },
    kztPrestrafe: { boost: 1, active: 1, turned: 0, still: 0, yaw: 0 },
    simpleKz: { bonus: 0, boost: 1, active: 1, landed: 1, turnRate: 0, still: 0, isTurningLeft: false, wasOnGround: false, sinceJump: Infinity, yaw: 0 },
  };
}

export function bodyOf(from: Readonly<Body>): Body {
  const copy = blank();
  copyBody(copy, from);
  return copy;
}
