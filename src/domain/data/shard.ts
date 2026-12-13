/** Shard key shared by the pipeline (writer) and the web app (reader): FNV-1a, 256 buckets. */
export const SHARDS = 256;

export function shardOf(id: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return (h % SHARDS).toString(16).padStart(2, '0');
}
