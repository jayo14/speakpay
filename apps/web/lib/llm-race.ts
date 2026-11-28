// Failover + hedging for slow or failing providers, with one hard time budget.
//
// Attempt 0 starts at once. If it hasn't answered after `hedgeMs`, attempt 1 starts alongside it
// (and so on). If an attempt fails or returns nothing usable, the next one starts immediately.
// The first usable answer wins and every other request is aborted. After `budgetMs` we give up and
// resolve null, so a slow provider can never hold a payment up for long.

export type Attempt<T> = (signal: AbortSignal) => Promise<T | null>;

export interface RaceResult<T> {
  value: T;
  index: number; // which attempt answered
}

export function firstUsable<T>(attempts: Attempt<T>[], opts: { hedgeMs: number; budgetMs: number }): Promise<RaceResult<T> | null> {
  return new Promise((resolve) => {
    const controllers: AbortController[] = [];
    let next = 0;
    let running = 0;
    let done = false;
    let hedge: ReturnType<typeof setTimeout> | undefined;

    const finish = (r: RaceResult<T> | null) => {
      if (done) return;
      done = true;
      clearTimeout(budget);
      clearTimeout(hedge);
      for (const c of controllers) c.abort();
      resolve(r);
    };
    const budget = setTimeout(() => finish(null), opts.budgetMs);

    const launch = () => {
      if (done) return;
      if (next >= attempts.length) {
        if (running === 0) finish(null);
        return;
      }
      const i = next++;
      const c = new AbortController();
      controllers.push(c);
      running += 1;
      clearTimeout(hedge);
      hedge = setTimeout(launch, opts.hedgeMs);
      attempts[i]!(c.signal).then(
        (v) => {
          running -= 1;
          if (v !== null && v !== undefined) finish({ value: v, index: i });
          else launch();
        },
        () => {
          running -= 1;
          launch();
        },
      );
    };
    launch();
  });
}
