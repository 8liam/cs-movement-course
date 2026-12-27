import { laidPart } from '../editor/bounds';
import type { ThingKey } from '../editor/editor.types';
import type { MapEditor } from '../editor/map-editor';
import type { MapFile } from '../map-file/map-file.types';
import type { LiveRoom } from '../render/live-room';
import { LABEL_SIZE } from '../room/room.config';
import type { Label } from '../room/room.types';

/** Shows the parts and signs of the map as the game does. */
export class LiveMap {
  private readonly room: LiveRoom;
  private signs: MapFile['signs'] | null = null;
  private hidden: ReadonlySet<ThingKey> | null = null;

  constructor(room: LiveRoom) {
    this.room = room;
  }

  /** While something is dragged the shadows wait. */
  show({ map, hidden, isDragging }: MapEditor): void {
    const parts = map.parts.flatMap((part) => (hidden.has(part.id) ? [] : [{ id: part.id, ...laidPart(part) }]));
    this.room.setParts(parts, 'later');
    if (this.signs !== map.signs || this.hidden !== hidden) {
      this.signs = map.signs;
      this.hidden = hidden;
      this.room.setLabels(map.signs.flatMap((sign): readonly Label[] => {
        if (hidden.has(sign.id)) return [];
        const { text, at, on, yaw = 0, size = LABEL_SIZE, align = 'center', tone = 'ink' } = sign;
        return [{ text, at, on, yaw, size, align, tone }];
      }));
    }
    if (!isDragging) this.room.bakeShadow();
  }
}
