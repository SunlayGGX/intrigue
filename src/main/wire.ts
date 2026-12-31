/** Messages between a client and the server: one byte for the kind, then the data. */
export const FULL = 0, UPDATE = 1, AWARE = 2, ACK = 3, FILE = 4, /** From a client: write the database now. From the server: when it did. */ SAVE = 5, /** From the server: the models it has at work. */ AI = 6, VERSION = 1;
export const pack = (kind: number, data: Uint8Array = new Uint8Array()) => { const b = new Uint8Array(data.length + 1); b[0] = kind; b.set(data, 1); return b; };
export const bytes = (d: unknown) => (Array.isArray(d) ? Buffer.concat(d as Buffer[]) : d instanceof ArrayBuffer ? new Uint8Array(d) : (d as Uint8Array));
