import type { FieldValue } from '../../../lib/editor/fields.types';

export interface FieldHandlers {
  /** A person finished typing. Gives back why it can not be, or null when it was done. */
  readonly onChange: (path: string, value: FieldValue) => string | null;
  /** What the up and down keys add to a number without a step of its own. */
  readonly stepOf: () => number;
  /** More about the field that has the pointer or the keyboard, or null. */
  readonly onNote: (note: string | null) => void;
}

/** What stands in a place now. Null: several things differ. */
export type ReadValue = (path: string) => FieldValue | null;
