import { BufferAttribute, BufferGeometry } from 'three';

/** The numbers of one attribute, `size` of them for each corner. */
interface Column {
  readonly size: number;
  /** Fractions from 0 to 1, one byte each. The others are floats. */
  readonly isBytes?: boolean;
}

/** What the static shader reads. */
const COLUMNS = {
  position: { size: 3 },
  normal: { size: 3 },
  edges: { size: 4 },
  lines: { size: 4, isBytes: true },
  corners: { size: 4, isBytes: true },
  kind: { size: 1 },
  ruling: { size: 2 },
} as const satisfies Record<string, Column>;

const NAMES = ['position', 'normal', 'edges', 'lines', 'corners', 'kind', 'ruling'] as const satisfies readonly (keyof typeof COLUMNS)[];

/** A piece of a mesh before it goes to the graphics card. Several of them can become one mesh. */
export type MeshData = Readonly<Record<keyof typeof COLUMNS | 'index', readonly number[]>>;

/** Puts pieces together into one mesh. */
export function toGeometry(pieces: readonly MeshData[]): BufferGeometry {
  const geometry = new BufferGeometry();
  for (const name of NAMES) {
    const { size, isBytes = false }: Column = COLUMNS[name];
    const length = pieces.reduce((sum, piece) => sum + piece[name].length, 0);
    const values = isBytes ? new Uint8Array(length) : new Float32Array(length);
    let at = 0;
    for (const piece of pieces) {
      values.set(piece[name], at);
      at += piece[name].length;
    }
    geometry.setAttribute(name, new BufferAttribute(values, size, isBytes));
  }
  const index = new Uint32Array(pieces.reduce((sum, piece) => sum + piece.index.length, 0));
  let [at, first] = [0, 0];
  for (const piece of pieces) {
    for (const corner of piece.index) index[at++] = first + corner;
    first += piece.kind.length;
  }
  geometry.setIndex(new BufferAttribute(index, 1));
  geometry.computeBoundingSphere();
  return geometry;
}
