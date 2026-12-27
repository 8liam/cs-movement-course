import type { PlayerController, Vec3 } from '@unsurf/cs-movement';
import type { RunDriver } from '../../lib/replay/run-driver';

const KEYS = ['forward', 'back', 'left', 'right', 'jump', 'duck', 'walk', 'reset'] as const satisfies readonly (keyof PlayerController['input'])[];

/** What a view is made of: where the game last put it, and whole counts of the mouse since then. */
export interface View {
  readonly baseYaw: number;
  readonly basePitch: number;
  readonly yaw: number;
  readonly pitch: number;
}

/** The player as the hand sees it. The hand presses keys and moves a real mouse, so the view only turns in whole counts. */
export class Pilot {
  private readonly driver: RunDriver;
  private readonly unit: number;
  private view: View = { baseYaw: 0, basePitch: 0, yaw: 0, pitch: 0 };

  constructor(driver: RunDriver, unit: number) {
    this.driver = driver;
    this.unit = unit;
  }

  get player(): PlayerController {
    return this.driver.sandbox.player;
  }

  get position(): Readonly<Vec3> {
    return this.player.origin;
  }

  get velocity(): Readonly<Vec3> {
    return this.player.velocity;
  }

  get keys(): PlayerController['input'] {
    return this.player.input;
  }

  get yaw(): number {
    return this.player.yaw;
  }

  get pitch(): number {
    return this.player.pitch;
  }

  /** Turns to the nearest whole count. */
  look(yaw: number, pitch: number): void {
    const { baseYaw, basePitch, yaw: yawCounts, pitch: pitchCounts } = this.view;
    this.driver.turn(Math.round((yaw - baseYaw) / this.unit) - yawCounts, Math.round((pitch - basePitch) / this.unit) - pitchCounts);
  }

  /** The turn for the tick that is about to run, as a recorder takes it. */
  takeTurn(): { readonly yaw: number; readonly pitch: number } {
    const turn = this.driver.view.takeTurn();
    this.view = { ...this.view, yaw: this.view.yaw + turn.yaw, pitch: this.view.pitch + turn.pitch };
    return turn;
  }

  /** The game turned the view. */
  place(yaw: number, pitch: number): void {
    this.view = { baseYaw: yaw, basePitch: pitch, yaw: 0, pitch: 0 };
  }

  save(): View {
    return this.view;
  }

  recall(view: View): void {
    this.view = view;
    this.driver.view.rebase(view.baseYaw, view.basePitch);
    this.driver.view.turn(view.yaw, view.pitch);
    this.driver.view.takeTurn();
  }

  releaseKeys(): void {
    for (const key of KEYS) this.keys[key] = false;
  }
}
