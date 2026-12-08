/** Seconds to wait before retrying a job that failed `attempts` times: 1, 4, 16 minutes, then hourly. */
export const nextRunDelay = (attempts: number) => Math.min(3600, 60 * 4 ** Math.max(0, attempts - 1));
