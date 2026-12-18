/**
 * The server's clock. Tests may pin it with TEST_NOW, but only when
 * ALLOW_TEST_CLOCK=1 (e2e servers). Production sets neither.
 */
export function serverNow(): Date {
  if (process.env.ALLOW_TEST_CLOCK === "1" && process.env.TEST_NOW) {
    const t = new Date(process.env.TEST_NOW);
    if (!Number.isNaN(t.getTime())) return t;
  }
  return new Date();
}
