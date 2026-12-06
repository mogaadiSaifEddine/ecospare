export interface StorageAdapter {
  /** Store an object. `key` is a path like "listings/abc.webp". Returns a URL usable in <img>/<Image>. */
  put(key: string, body: Buffer, contentType: string): Promise<string>;
  /** Read an object (used for private files such as ID documents). */
  get(key: string): Promise<{ body: Buffer; contentType: string } | null>;
  delete(key: string): Promise<void>;
}
