type Store = {
  read: () => string;
  append: (text: string) => void;
  clear: () => void;
};

/** IDs swiped to keep, saved one per line so a keep only adds a few bytes. */
export function createKeptItems(store: Store) {
  let loaded: Set<string> | undefined;

  function ids(): Set<string> {
    if (loaded) return loaded;
    try {
      loaded = new Set(store.read().split('\n').filter(Boolean));
    } catch (error) {
      console.warn('Kept items could not be read:', error);
      loaded = new Set();
    }
    return loaded;
  }

  return {
    has: (id: string) => ids().has(id),
    count: () => ids().size,
    add(id: string) {
      if (ids().has(id)) return;
      ids().add(id);
      try {
        // The line break comes first, so a cut-off last line can't spoil this ID.
        store.append(`\n${id}`);
      } catch (error) {
        console.warn('Kept item could not be saved:', error);
      }
    },
    /** Throws if the saved IDs can't be removed. Never touches photos. */
    clear() {
      store.clear();
      loaded = new Set();
    },
  };
}
