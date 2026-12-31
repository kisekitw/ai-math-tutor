export function clampElapsedSeconds(seconds: number): number {
  if (!Number.isFinite(seconds) || seconds < 0) {
    return 0;
  }
  return Math.floor(seconds);
}

export function formatElapsedSeconds(seconds: number): string {
  const safe = clampElapsedSeconds(seconds);
  const minutes = Math.floor(safe / 60);
  const rest = safe % 60;
  return `${String(minutes).padStart(2, "0")}:${String(rest).padStart(2, "0")}`;
}

export function incrementElapsedSeconds(seconds: number): number {
  return clampElapsedSeconds(seconds) + 1;
}

export function parseElapsedSeconds(value: unknown): number {
  if (typeof value !== "number") {
    return 0;
  }
  return clampElapsedSeconds(value);
}
