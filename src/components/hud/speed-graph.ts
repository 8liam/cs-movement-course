import { GRAPH } from './hud.config';

/** The last few seconds of speed as a line, with a dot at every takeoff. */
export class SpeedGraph {
  readonly node: HTMLCanvasElement;
  private readonly context: CanvasRenderingContext2D | null;
  private readonly speeds = new Float32Array(GRAPH.width);
  private readonly takeoffs = new Uint8Array(GRAPH.width);
  private head = 0;
  private due = 0;
  private lastTakeoffs = 0;

  constructor() {
    this.node = document.createElement('canvas');
    this.node.className = 'graph';
    const ratio = Math.min(devicePixelRatio, 2);
    this.node.width = GRAPH.width * ratio;
    this.node.height = GRAPH.height * ratio;
    this.context = this.node.getContext('2d');
    this.context?.scale(ratio, ratio);
  }

  add(speed: number, takeoffs: number, frameSeconds: number): void {
    this.due += frameSeconds;
    if (this.due < GRAPH.secondsPerSample) return;
    this.due %= GRAPH.secondsPerSample;
    this.speeds[this.head] = speed;
    this.takeoffs[this.head] = takeoffs === this.lastTakeoffs ? 0 : 1;
    this.lastTakeoffs = takeoffs;
    this.head = (this.head + 1) % GRAPH.width;
    this.draw();
  }

  clear(): void {
    this.speeds.fill(0);
    this.takeoffs.fill(0);
    this.draw();
  }

  private draw(): void {
    const { context, speeds, takeoffs, head } = this;
    if (context === null) return;
    const { width, height } = GRAPH;
    let top: number = GRAPH.minimumTop;
    // An index loop: iterating a typed array makes an object per step.
    for (let x = 0; x < width; x++) top = Math.max(top, speeds[x] ?? 0);
    const perUnit = (height - GRAPH.takeoffDot * 2) / (top * GRAPH.headroom);
    context.clearRect(0, 0, width, height);

    // Running speed, as a level to compare against.
    const running = height - GRAPH.runningSpeed * perUnit;
    context.strokeStyle = GRAPH.faint;
    context.beginPath();
    context.moveTo(0, running);
    context.lineTo(width, running);
    context.stroke();

    context.strokeStyle = GRAPH.ink;
    context.fillStyle = GRAPH.ink;
    context.lineWidth = 1.5;
    context.beginPath();
    for (let x = 0; x < width; x++) {
      const y = height - 1 - (speeds[(head + x) % width] ?? 0) * perUnit;
      if (x === 0) context.moveTo(x, y);
      else context.lineTo(x, y);
    }
    context.stroke();
    context.lineWidth = 1;
    for (let x = 0; x < width; x++) {
      const at = (head + x) % width;
      if (takeoffs[at] !== 1) continue;
      const y = height - 1 - (speeds[at] ?? 0) * perUnit;
      context.fillRect(x - GRAPH.takeoffDot, y - GRAPH.takeoffDot, GRAPH.takeoffDot * 2, GRAPH.takeoffDot * 2);
    }
  }
}
