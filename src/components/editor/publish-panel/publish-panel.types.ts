import type { BoardMap } from '../../../board/board-map';
import type { PersonCheck } from '../../../lib/editor/person-check';
import type { MapFile } from '../../../lib/map-file/map-file.types';
import type { PublishPage } from '../../../lib/publish/publish-address';
import type { PublishSource } from '../../../lib/publish/publish-source';

/** Something in the editor that helps with what is missing. */
export type PublishAction = 'draw-start' | 'draw-finish' | 'warnings' | 'play' | 'check';

/** bad: the maps repository would refuse the map. advice: it would not. wait: not known yet. */
export type PublishTone = 'good' | 'advice' | 'bad' | 'wait';

export interface PublishNote {
  readonly tone: PublishTone;
  readonly text: string;
  readonly actions: readonly { readonly action: PublishAction; readonly name: string }[];
}

/** What went to GitHub. Nobody but the person knows whether they pressed the buttons there. */
export interface SentMap {
  readonly map: BoardMap;
  readonly text: string;
  readonly page: PublishPage;
  readonly wasCopied: boolean;
}

export interface PublishPanelOptions {
  /** The name that the map has here. */
  readonly id: string;
  readonly repository: string;
  readonly source: PublishSource;
  readonly mapOf: () => MapFile;
  readonly check: Pick<PersonCheck, 'view' | 'refresh'>;
  readonly isMac: boolean;
  /** The name of the person on GitHub, when they typed it before. */
  readonly login: () => string | null;
  readonly onLogin: (login: string) => void;
  /** Rejects when the browser does not allow it. */
  readonly copy: (text: string) => Promise<void>;
  /** The dialog is closed by then. */
  readonly onAction: (action: PublishAction) => void;
}
