/** Mock clock. `MOCK_NOW` (ISO string) freezes time for demos and tests; otherwise real time. */
export function mockNow(): Date {
  const frozen = process.env.MOCK_NOW;
  if (frozen) {
    const d = new Date(frozen);
    if (!Number.isNaN(d.getTime())) return d;
  }
  return new Date();
}
