interface FieldBase {
  /** Where in the item, like `at` or `hole.min`. `size` and `place` are not in the file: they are worked out of `min` and `max`. */
  readonly path: string;
  readonly label: string;
  /** More about it, for the pointer that rests on it. */
  readonly note?: string;
}

export interface NumberField extends FieldBase {
  readonly type: 'number';
  readonly unit?: string;
  /** What the up and down keys add. The grid when it is left out. */
  readonly step?: number;
  /** For a number that can be left out: what is used then, in words. */
  readonly fallback?: string;
}

/** Two or three numbers in one row. */
export interface NumbersField extends FieldBase {
  readonly type: 'numbers';
  /** Over the columns. */
  readonly names: readonly string[];
}

export interface ChoiceField extends FieldBase {
  readonly type: 'choice';
  readonly options: readonly { readonly value: string; readonly label: string }[];
  /** For one that can be left out: the value that is used then. */
  readonly fallback?: string;
}

export interface FlagField extends FieldBase {
  readonly type: 'flag';
  readonly fallback: boolean;
}

export interface TextField extends FieldBase {
  readonly type: 'text';
  readonly isLong?: boolean;
  readonly isOptional?: boolean;
  readonly fallback?: string;
}

export type Field = NumberField | NumbersField | ChoiceField | FlagField | TextField;
export type FieldValue = string | number | boolean | undefined;
