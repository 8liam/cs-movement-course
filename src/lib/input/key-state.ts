import type { PlayerController } from '@unsurf/cs-movement';
import { MOVE_ACTIONS, MOVE_KEYS } from './input.config';
import type { MoveAction } from './input.config';

/**
 * Which movement keys are down, and the mouse wheel. Two keys can share an
 * action (C and Ctrl both duck): it ends when the last one is let go.
 *
 * Ticks only run inside a frame, so a key can go down and up between two of
 * them. Every press still lasts at least one tick, and letting go and pressing
 * again still shows as two presses.
 */
export class KeyState {
  private readonly held = new Map<string, MoveAction>();
  /** Pressed since the last tick, whether or not it is still down. */
  private readonly pressed = new Set<MoveAction>();
  /** Let go since the last tick, whether or not it is down again. */
  private readonly released = new Set<MoveAction>();
  /** What the last tick was given. */
  private readonly applied = new Set<MoveAction>();

  /** Returns false for a key that moves nothing. */
  press(code: string): boolean {
    const action = MOVE_KEYS[code];
    if (action === undefined) return false;
    // The keyboard repeats held keys. Only the first one is a press.
    if (!this.held.has(code)) this.pressed.add(action);
    this.held.set(code, action);
    return true;
  }

  release(code: string): void {
    const action = this.held.get(code);
    if (action === undefined) return;
    this.held.delete(code);
    if (!this.isHeld(action)) this.released.add(action);
  }

  /** One wheel notch: jump, pressed and let go. */
  scroll(): void {
    if (this.isHeld('jump')) return;
    this.pressed.add('jump');
    this.released.add('jump');
  }

  /** Nothing is held any more. For when key releases can no longer be seen. */
  clear(): void {
    this.held.clear();
    this.pressed.clear();
    this.released.clear();
    this.applied.clear();
  }

  /** Writes the keys to the player. Call once before every tick. */
  apply({ input }: PlayerController): void {
    for (const action of MOVE_ACTIONS) {
      const isNewPress = this.pressed.has(action);
      if (isNewPress && this.released.has(action) && this.applied.has(action)) {
        // Down, up and down again: one tick up, and the press waits for the next one.
        this.released.delete(action);
        this.applied.delete(action);
        input[action] = false;
        continue;
      }
      const isDown = isNewPress || this.isHeld(action);
      this.pressed.delete(action);
      this.released.delete(action);
      if (isDown) this.applied.add(action);
      else this.applied.delete(action);
      input[action] = isDown;
    }
  }

  private isHeld(action: MoveAction): boolean {
    for (const held of this.held.values()) if (held === action) return true;
    return false;
  }
}
