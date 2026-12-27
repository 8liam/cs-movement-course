import { describe, expect, it } from 'vitest';
import { STOCK_MOVEMENT } from '../room/room.config';
import { PLAIN_ROOM } from '../testing/fixtures';
import { roomSandbox } from '../testing/room-sandbox';
import { TEST_DT } from '../testing/testing.config';
import { KeyState } from './key-state';
import { MouseLook } from './mouse-look';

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

describe('MouseLook', () => {
  it('turns by counts x sensitivity x m_yaw, right and up like Source', () => {
    const { player } = roomSandbox(PLAIN_ROOM);
    const mouse = new MouseLook();
    mouse.move(player, 40, 40);
    expect(player.yaw).toBe(0);
    mouse.move(player, 100, -50);
    expect(player.yaw).toBeCloseTo(-100 * 1.5 * 0.022);
    expect(player.pitch).toBeCloseTo(50 * 1.5 * 0.022);
  });

  it('drops one bogus leap but keeps a fast flick', () => {
    const { player } = roomSandbox(PLAIN_ROOM);
    const mouse = new MouseLook();
    mouse.move(player, 0, 0);
    mouse.move(player, 4, 0);
    const before = player.yaw;
    mouse.move(player, 900, 0);
    expect(player.yaw).toBe(before);
    mouse.move(player, 800, 0);
    expect(player.yaw).toBeLessThan(before - 20);
  });

  it('never looks past straight up or down', () => {
    const { player } = roomSandbox(PLAIN_ROOM);
    const mouse = new MouseLook();
    for (let i = 0; i < 40; i++) mouse.move(player, 0, -300);
    expect(player.pitch).toBe(89);
  });
});
