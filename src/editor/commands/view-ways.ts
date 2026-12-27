import type { Point } from '../../lib/geometry/geometry.types';
import { aheadOf } from '../../lib/editor/new-items';
import type { EditorCamera } from '../../lib/editor-view/camera';

/** The two axes of the map that the arrow keys go along, as they look on the screen. */
export function viewWays({ mode, yaw }: EditorCamera): { readonly right: Point; readonly up: Point } {
  const right = aheadOf(yaw - 90);
  return { right, up: mode === 'front' || mode === 'side' ? [0, 1, 0] : aheadOf(yaw) };
}
