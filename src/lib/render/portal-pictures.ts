import { BufferAttribute, BufferGeometry, CanvasTexture, LinearFilter, LinearMipmapLinearFilter } from 'three';
import type { BuiltPortal, BuiltRoom } from '../map/map.types';
import { from } from '../room/ramp';
import { DOOR_HEIGHT, DOOR_WIDTH } from '../room/room.config';
import type { RoomId } from '../room/room.types';
import { LABEL_ANISOTROPY, PORTAL_LIFT, PORTAL_PICTURE } from './render.config';

const CORNERS = [[0, 0], [1, 0], [1, 1], [0, 1]] as const;

/** What is seen in the portals: a picture of the room behind each, all in one texture. */
export class PortalPictures {
  readonly texture: CanvasTexture;
  private readonly canvas = document.createElement('canvas');
  readonly ids: readonly RoomId[];
  private readonly columns: number;
  private readonly rows: number;

  constructor(ids: readonly RoomId[]) {
    this.ids = ids;
    this.columns = Math.max(1, Math.ceil(Math.sqrt(this.ids.length)));
    this.rows = Math.max(1, Math.ceil(this.ids.length / this.columns));
    this.canvas.width = this.columns * PORTAL_PICTURE;
    this.canvas.height = this.rows * PORTAL_PICTURE;
    this.texture = new CanvasTexture(this.canvas);
    this.texture.flipY = false;
    this.texture.minFilter = LinearMipmapLinearFilter;
    this.texture.magFilter = LinearFilter;
    this.texture.anisotropy = LABEL_ANISOTROPY;
  }

  /** Copies the middle of a picture of every room. */
  paint(pictureOf: (id: RoomId) => HTMLCanvasElement): void {
    const context = this.canvas.getContext('2d');
    if (context === null) return;
    for (const [index, id] of this.ids.entries()) {
      const picture = pictureOf(id);
      const side = Math.min(picture.width, picture.height);
      const [column, row] = this.cellOf(index);
      context.drawImage(
        picture, (picture.width - side) / 2, (picture.height - side) / 2, side, side,
        column * PORTAL_PICTURE, row * PORTAL_PICTURE, PORTAL_PICTURE, PORTAL_PICTURE,
      );
    }
    this.texture.needsUpdate = true;
  }

  /** The portals of a room as one mesh, or null when it has none. */
  geometryOf(room: BuiltRoom): BufferGeometry | null {
    // One that leads nowhere is only a wall.
    const portals = room.portals.filter(({ to }) => this.ids.includes(to));
    if (portals.length === 0) return null;
    const positions: number[] = [];
    const uvs: number[] = [];
    const cells: number[] = [];
    const indices: number[] = [];
    for (const [index, portal] of portals.entries()) {
      const [column, row] = this.cellOf(this.ids.indexOf(portal.to));
      for (const [u, v] of CORNERS) {
        positions.push(...cornerOf(portal, u, v));
        uvs.push(u, v);
        cells.push(column / this.columns, row / this.rows, 1 / this.columns, 1 / this.rows);
      }
      const first = index * CORNERS.length;
      indices.push(first, first + 1, first + 2, first, first + 2, first + 3);
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
    geometry.setAttribute('uv', new BufferAttribute(new Float32Array(uvs), 2));
    geometry.setAttribute('cell', new BufferAttribute(new Float32Array(cells), 4));
    geometry.setIndex(indices);
    return geometry;
  }

  dispose(): void {
    this.texture.dispose();
  }

  private cellOf(index: number): readonly [column: number, row: number] {
    return [index % this.columns, Math.floor(index / this.columns)];
  }
}

function cornerOf(portal: BuiltPortal, u: number, v: number): ReturnType<typeof from> {
  return from(portal, -PORTAL_LIFT, (u - 0.5) * DOOR_WIDTH, v * DOOR_HEIGHT);
}
