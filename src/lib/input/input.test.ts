import { describe, expect, it } from 'vitest';
import { STOCK_MOVEMENT } from '../room/room.config';
import { PLAIN_ROOM } from '../testing/fixtures';
import { roomSandbox } from '../testing/room-sandbox';
import { TEST_DT } from '../testing/testing.config';
import { KeyState } from './key-state';
import { MouseLook } from './mouse-look';
import { ViewAngles } from './view-angles';

describe('KeyState', () => {
  it('ducks until the last of two duck keys is let go', () => {
    const { player } = roomSandbox(PLAIN_ROOM);
    const keys = new KeyState();
    keys.press('KeyC');
    keys.press('ControlLeft');
    keys.release('KeyC');
    keys.apply(player);
    expect(player.input.duck).toBe(true);
    keys.release('ControlLeft');
    keys.apply(player);
    expect(player.input.duck).toBe(false);
  });

  it.each(['KeyC', 'ControlLeft', 'ControlRight', 'MetaLeft', 'MetaRight'])('ducks with %s', (code) => {
    const { player } = roomSandbox(PLAIN_ROOM);
    const keys = new KeyState();
    expect(keys.press(code)).toBe(true);
    keys.apply(player);
    expect(player.input.duck).toBe(true);
  });

  it('lets go of everything on clear', () => {
    const { player } = roomSandbox(PLAIN_ROOM);
    const keys = new KeyState();
    for (const code of ['KeyW', 'KeyA', 'Space', 'ShiftLeft']) keys.press(code);
    keys.scroll();
    keys.clear();
    keys.apply(player);
    expect(Object.values(player.input)).not.toContain(true);
  });

  it('sees a tap that begins and ends between two ticks', () => {
    const { player } = roomSandbox(PLAIN_ROOM);
    const keys = new KeyState();
    const next = (): boolean => {
      keys.apply(player);
      return player.input.jump;
    };
    keys.press('Space');
    keys.release('Space');
    expect([next(), next()]).toEqual([true, false]);
  });

  it('sees two presses when a key is let go and pressed again between two ticks', () => {
    const { player } = roomSandbox(PLAIN_ROOM);
    const keys = new KeyState();
    const next = (): boolean => {
      keys.apply(player);
      return player.input.jump;
    };
    keys.press('Space');
    expect([next(), next()]).toEqual([true, true]);
    keys.release('Space');
    keys.press('Space');
    keys.press('Space');
    expect([next(), next(), next()]).toEqual([false, true, true]);
    keys.release('Space');
    expect(next()).toBe(false);
  });

  it('ignores keys that move nothing', () => {
    expect(new KeyState().press('KeyQ')).toBe(false);
  });

  it('makes a wheel notch a jump press of one tick, also with autobhop off', () => {
    const sandbox = roomSandbox(PLAIN_ROOM);
    sandbox.overrideMovement(STOCK_MOVEMENT);
    const { player } = sandbox;
    const keys = new KeyState();
    const jumpTicks: boolean[] = [];
    const tick = (): void => {
      keys.apply(player);
      jumpTicks.push(player.input.jump);
      sandbox.tick(TEST_DT);
    };
    for (let i = 0; i < 20; i++) tick();
    keys.scroll();
    keys.scroll();
    tick();
    tick();
    expect(jumpTicks.slice(-2)).toEqual([true, false]);
    expect(player.onGround).toBe(false);
    expect(sandbox.jumps.state.takeoffs).toBe(1);
  });
});

const UNIT = 1.5 * 0.022;

describe('MouseLook', () => {
  it('turns by counts x sensitivity x m_yaw, right and up like Source', () => {
    const view = new ViewAngles(UNIT);
    const mouse = new MouseLook();
    mouse.move(view, 40, 40);
    expect(view.yaw).toBe(0);
    mouse.move(view, 100, -50);
    expect(view.yaw).toBe(-100 * UNIT);
    expect(view.pitch).toBe(50 * UNIT);
  });

  it('drops one bogus leap but keeps a fast flick', () => {
    const view = new ViewAngles(UNIT);
    const mouse = new MouseLook();
    mouse.move(view, 0, 0);
    mouse.move(view, 4, 0);
    const before = view.yaw;
    mouse.move(view, 900, 0);
    expect(view.yaw).toBe(before);
    mouse.move(view, 800, 0);
    expect(view.yaw).toBeLessThan(before - 20);
  });

  it('never looks past straight up or down', () => {
    const view = new ViewAngles(UNIT);
    const mouse = new MouseLook();
    for (let i = 0; i < 40; i++) mouse.move(view, 0, -300);
    expect(view.pitch).toBeLessThanOrEqual(89);
    expect(view.pitch).toBeGreaterThan(89 - UNIT);
    for (let i = 0; i < 80; i++) mouse.move(view, 0, 300);
    expect(view.pitch).toBeGreaterThanOrEqual(-89);
    expect(view.pitch).toBeLessThan(-89 + UNIT);
  });
});

describe('ViewAngles', () => {
  it('is always the base and a whole number of counts', () => {
    const view = new ViewAngles(UNIT);
    view.rebase(33.3, -5);
    let counts = 0;
    for (let i = 0; i < 1000; i++) {
      view.turn(0.7, 0);
      counts += view.takeTurn().yaw;
      expect(Number.isInteger(counts)).toBe(true);
      expect(view.yaw).toBe(33.3 + counts * UNIT);
    }
  });

  it('carries parts of a count over and loses none', () => {
    const view = new ViewAngles(UNIT);
    for (let i = 0; i < 1000; i++) view.turn(0.25, -0.125);
    expect(view.takeTurn()).toEqual({ yaw: 250, pitch: -125 });
    for (let i = 0; i < 3; i++) view.turn(-0.25, 0);
    expect(view.takeTurn()).toEqual({ yaw: 0, pitch: 0 });
    view.rebase(0, 0);
    view.turn(-0.25, 0);
    expect(view.takeTurn()).toEqual({ yaw: -1, pitch: 0 });
  });
});
