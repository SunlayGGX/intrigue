// The keys of a shortcut, written the way they are shown: “Ctrl+Shift+E”.
/** Adds an explanatory side note, unless somebody chose other keys. */
export const WHY_KEY = 'Ctrl+E';

/** What somebody presses. Empty while only Ctrl, Alt or Shift are down. A digit is the one printed on the key, whatever it types. */
export function keysOf(e: Pick<KeyboardEvent, 'key' | 'code' | 'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey'>): string {
  if (['Control', 'Alt', 'Shift', 'Meta', 'AltGraph'].includes(e.key)) return '';
  const key = /^Digit(\d)$/.exec(e.code)?.[1] ?? (e.key.length === 1 ? e.key.toUpperCase() : e.key);
  return `${e.ctrlKey || e.metaKey ? 'Ctrl+' : ''}${e.altKey ? 'Alt+' : ''}${e.shiftKey ? 'Shift+' : ''}${key}`;
}

/** What the window, its texts and Windows already use. */
const TAKEN = new Set([...[...'ABCFIKSUVXYZ123'].map((k) => `Ctrl+${k}`), ...[...'BEJKLRSVYZ123789'].map((k) => `Ctrl+Shift+${k}`), ...[...'0123C'].map((k) => `Ctrl+Alt+${k}`), 'F11', 'Shift+F10', 'Alt+F4']);
/** Why these keys cannot be a shortcut, or nothing. */
export const keysProblem = (keys: string): string => (!/^(?:(?:Ctrl\+)?(?:Alt\+)?(?:Shift\+)?F\d+|(?:Ctrl\+(?:Alt\+)?|Alt\+)(?:Shift\+)?\S)$/u.test(keys) ? 'Hold Ctrl or Alt and press a letter or a digit. Or press one of the keys F1 to F12.' : TAKEN.has(keys) ? `${keys} already does something else. Try other keys.` : '');
