import type { MapEditor } from './map-editor';

/**
 * Something that a tool, a panel and a command share while a map is open, like which corner is chosen. Each
 * editor has its own, and it goes away with the editor.
 */
export function perEditor<Value>(make: (editor: MapEditor) => Value): (editor: MapEditor) => Value {
  const known = new WeakMap<MapEditor, Value>();
  return (editor) => {
    const own = known.get(editor);
    if (own !== undefined) return own;
    const value = make(editor);
    known.set(editor, value);
    return value;
  };
}
