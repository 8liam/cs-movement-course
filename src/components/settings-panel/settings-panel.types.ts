import type { MovementSettings } from '../../lib/room/room.types';
import type { PersonalSettings } from '../../lib/storage/storage';

export interface SettingsPanelHandlers {
  /** null: every room uses its own settings again. */
  readonly onMovement: (movement: MovementSettings | null) => void;
  readonly onPersonal: (personal: PersonalSettings) => void;
}
