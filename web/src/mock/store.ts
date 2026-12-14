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

/**
 * Register a named seed. The first registration runs it at once; every reset runs it again.
 * Registering a name again replaces the seed for later resets but does not run it: `next dev`
 * evaluates server modules again whenever it compiles a route, and re-seeding then would wipe live
 * mock state (a 2FA challenge, a new sign-up, the outbox) in the middle of a flow.
 */
export function registerSeed(name: string, seed: Seed): void {
  const store = getStore();
  const known = store.seeds.has(name);
  store.seeds.set(name, seed);
  if (!known) seed(store);
}
