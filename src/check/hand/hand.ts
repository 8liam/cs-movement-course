import { TREMOR } from './hand.config';
import { turnBetween } from './steering';

interface Sweep {
  /** Position over time: from + speed t + accel t^2 / 2 + a t^3 + b t^4 + c t^5. */
  readonly from: number;
  readonly speed: number;
  readonly accel: number;
  readonly a: number;
  readonly b: number;
  readonly c: number;
  readonly seconds: number;
  readonly to: number;
}

/** One direction of the mouse. Position, speed and acceleration never jump. */
class HandAxis {
  value = 0;
  private speed = 0;
  private accel = 0;
  private sweep: Sweep | null = null;
  private elapsed = 0;

  copy(): HandAxis {
    const copy = new HandAxis();
    copy.value = this.value;
    copy.speed = this.speed;
    copy.accel = this.accel;
    copy.sweep = this.sweep;
    copy.elapsed = this.elapsed;
    return copy;
  }

  place(value: number): void {
    this.value = value;
    this.speed = 0;
    this.accel = 0;
    this.sweep = null;
  }

  /** The least jerky way to be at rest on `to` after some seconds. Arms move like this. */
  sweepTo(to: number, seconds: number): void {
    const { value: from, speed, accel } = this;
    const way = to - from;
    const byTime = 1 / seconds;
    this.sweep = {
      from,
      speed,
      accel,
      a: (10 * way * byTime - 6 * speed - 1.5 * accel * seconds) * byTime ** 2,
      b: (-15 * way * byTime + 8 * speed + 1.5 * accel * seconds) * byTime ** 3,
      c: (6 * way * byTime - 3 * speed - 0.5 * accel * seconds) * byTime ** 4,
      seconds,
      to,
    };
    this.elapsed = 0;
  }

  step(dt: number): void {
    const { sweep } = this;
    if (sweep === null) return;
    this.elapsed += dt;
    if (this.elapsed >= sweep.seconds) {
      this.place(sweep.to);
      return;
    }
    const { elapsed: t } = this;
    const { from, speed, accel, a, b, c } = sweep;
    this.value = from + t * (speed + t * (accel / 2 + t * (a + t * (b + t * c))));
    this.speed = speed + t * (accel + t * (3 * a + t * (4 * b + t * 5 * c)));
    this.accel = accel + t * (6 * a + t * (12 * b + t * 20 * c));
  }
}

type Waves = readonly { readonly size: number; readonly rate: number; readonly start: number }[];

function waver(waves: Waves, time: number): number {
  return waves.reduce((sum, { size, rate, start }) => sum + size * Math.sin(rate * time + start), 0);
}

/** A hand on a mouse. It moves in sweeps, and it is never quite still. */
export class Hand {
  private yawAxis = new HandAxis();
  private pitchAxis = new HandAxis();
  private time: number;

  /** `time` is where in its tremor the hand starts. */
  constructor(time = 0) {
    this.time = time;
  }

  copy(): Hand {
    const copy = new Hand(this.time);
    copy.yawAxis = this.yawAxis.copy();
    copy.pitchAxis = this.pitchAxis.copy();
    return copy;
  }

  place(yaw: number, pitch: number): void {
    this.yawAxis.place(yaw);
    this.pitchAxis.place(pitch);
  }

  /** Where the hand means to point, without the tremor. Not kept within one turn. */
  get yaw(): number {
    return this.yawAxis.value;
  }

  /** Sweeps the shortest way round. Returns the degrees it will turn, left is positive. */
  turnTo(yaw: number, seconds: number): number {
    const turn = turnBetween(this.yaw, yaw);
    this.yawAxis.sweepTo(this.yaw + turn, seconds);
    return turn;
  }

  tiltTo(pitch: number, seconds: number): void {
    this.pitchAxis.sweepTo(pitch, seconds);
  }

  /** Moves on, and says where the view points now. */
  move(dt: number): { readonly yaw: number; readonly pitch: number } {
    this.time += dt;
    this.yawAxis.step(dt);
    this.pitchAxis.step(dt);
    return {
      yaw: this.yawAxis.value + waver(TREMOR.yaw, this.time),
      pitch: this.pitchAxis.value + waver(TREMOR.pitch, this.time),
    };
  }
}
