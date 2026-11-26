/** Percent (0-100, whole) of the test tube that is filled at `step` of `total`. */
export function tubeFill(step: number, total: number): number {
  if (total <= 0) return 0;
  const clamped = Math.min(Math.max(step, 0), total);
  return Math.round((clamped / total) * 100);
}
