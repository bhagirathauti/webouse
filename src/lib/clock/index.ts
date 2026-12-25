export interface Clock {
  now(): Date;
  nowMs(): number;
}

export const realClock: Clock = {
  now: () => new Date(),
  nowMs: () => Date.now(),
};

export interface MutableClock extends Clock {
  advanceMs(ms: number): void;
  advanceDays(days: number): void;
  set(date: Date): void;
}

export function createFixedClock(initial: Date | string): MutableClock {
  let currentMs = typeof initial === "string" ? new Date(initial).getTime() : initial.getTime();
  return {
    now: () => new Date(currentMs),
    nowMs: () => currentMs,
    advanceMs: (ms: number) => {
      currentMs += ms;
    },
    advanceDays: (days: number) => {
      currentMs += days * 24 * 60 * 60 * 1000;
    },
    set: (date: Date) => {
      currentMs = date.getTime();
    },
  };
}
