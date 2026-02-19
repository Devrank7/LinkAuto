export async function parallelMap<T, R>(
  items: T[],
  fn: (item: T, index: number) => Promise<R>,
  concurrency: number
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let nextIndex = 0;

  async function worker(): Promise<void> {
    while (nextIndex < items.length) {
      const i = nextIndex++;
      results[i] = await fn(items[i], i);
    }
  }

  const workers = Array.from(
    { length: Math.min(concurrency, items.length) },
    () => worker()
  );

  await Promise.all(workers);
  return results;
}

export class BudgetTracker {
  private used = 0;

  constructor(private max: number) {}

  canQuery(): boolean {
    return this.used < this.max;
  }

  record(count: number = 1): void {
    this.used += count;
  }

  getUsed(): number {
    return this.used;
  }

  getRemaining(): number {
    return Math.max(0, this.max - this.used);
  }
}
