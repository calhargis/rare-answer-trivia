/** The server's clock. Tests may pin it with TEST_NOW, but only in mock mode. */
export function serverNow(): Date {
  if (process.env.REDIS_MOCK === "1" && process.env.TEST_NOW) {
    const t = new Date(process.env.TEST_NOW);
    if (!Number.isNaN(t.getTime())) return t;
  }
  return new Date();
}
