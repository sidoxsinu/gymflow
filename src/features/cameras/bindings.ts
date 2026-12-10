// Private local device IDs are deliberately separate from the public equipment schema.
export const CAMERA_BINDINGS_KEY = 'gymflow.local-camera-bindings.v1';
export function readCameraBindings(storage: Pick<Storage, 'getItem'>): Map<string, string> {
  try {
    const value: unknown = JSON.parse(storage.getItem(CAMERA_BINDINGS_KEY) ?? '[]');
    if (!Array.isArray(value) || value.length > 16) return new Map();
    const entries = value.filter((entry): entry is [string, string] => Array.isArray(entry) && entry.length === 2
      && typeof entry[0] === 'string' && entry[0].length > 0 && entry[0].length <= 120
      && typeof entry[1] === 'string' && entry[1].length > 0 && entry[1].length <= 1024);
    return new Map(entries);
  } catch { return new Map(); }
}
export function saveCameraBindings(bindings: Map<string, string>, storage: Pick<Storage, 'setItem'>) {
  storage.setItem(CAMERA_BINDINGS_KEY, JSON.stringify([...bindings]));
}
