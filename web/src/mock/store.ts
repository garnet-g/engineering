import "server-only";

export type Seed = (s: Store) => void;

/** In-memory state shared by every mock service. One per process, kept on globalThis. */
export class Store {
  data: Record<string, unknown> = {};
  readonly seeds = new Map<string, Seed>();

  reset(): void {
    this.data = {};
    for (const seed of this.seeds.values()) seed(this);
  }
}

type G = typeof globalThis & { __ecStore?: Store };

export function getStore(): Store {
  const g = globalThis as G;
  g.__ecStore ??= new Store();
  return g.__ecStore;
}

export function resetStore(): void {
  getStore().reset();
}

/** Register a named seed. It runs now and again on every reset; re-registering a name replaces it. */
export function registerSeed(name: string, seed: Seed): void {
  const store = getStore();
  store.seeds.set(name, seed);
  seed(store);
}
