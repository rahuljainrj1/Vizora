import { get, set, del, keys, delMany } from "idb-keyval";
import { version } from "./version";
export { version };
export function checkpoints(hash: string) {
  const prefix = "catalogue:r2:" + version + ":" + hash + ":";
  return {
    async read<T>(id: string) {
      try {
        const item = await get<{ expires: number; value: T }>(prefix + id);
        if (item && item.expires > Date.now()) return item.value;
        if (item) await del(prefix + id);
      } catch {
        /* Private browsing can disable storage. */
      }
    },
    async write(id: string, value: unknown) {
      try {
        await set(prefix + id, { value, expires: Date.now() + 86400000 });
      } catch {
        /* Quota should not stop extraction. */
      }
    },
    async clear() {
      try {
        await delMany((await keys()).filter((k) => String(k).startsWith(prefix)));
      } catch {
        /* Best effort */
      }
    },
  };
}
