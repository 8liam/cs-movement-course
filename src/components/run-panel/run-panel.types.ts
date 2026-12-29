import type { KeptRun } from '../../lib/game/run-shelf';

export interface RunPanelHandlers {
  readonly onSubmit: (run: KeptRun) => void;
  readonly onWatch: (run: KeptRun) => void;
  readonly onCopy: (run: KeptRun) => void;
  readonly onSave: (run: KeptRun) => void;
  readonly onOpen: (file: File) => void;
}
