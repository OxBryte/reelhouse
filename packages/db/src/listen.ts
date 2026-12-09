import { EventEmitter } from "node:events";
import pg from "pg";

/**
 * One LISTEN connection per process, shared by everyone who subscribes. Payloads are JSON
 * with a `key` used to route them (a party id, say). If the connection drops it reconnects
 * after a pause; anything sent meanwhile is lost, so subscribers should also resync now and then.
 */
export class Listener {
  private emitter = new EventEmitter().setMaxListeners(0);
  private client: pg.Client | null = null;
  private connecting: Promise<void> | null = null;

  constructor(private channel: string, private url = process.env.DATABASE_URL, private keyOf: (payload: Record<string, unknown>) => string = (p) => String(p.key)) {
    if (!/^[a-z_][a-z0-9_]*$/.test(channel)) throw new Error(`Bad channel name: ${channel}`);
  }

  private connect(): Promise<void> {
    if (this.client) return Promise.resolve();
    this.connecting ??= (async () => {
      const c = new pg.Client({ connectionString: this.url });
      const drop = () => {
        if (this.client === c) this.client = null;
        c.end().catch(() => {});
        if (this.emitter.eventNames().length) setTimeout(() => void this.connect().catch(() => {}), 2000);
      };
      c.on("notification", (n) => {
        if (!n.payload) return;
        try {
          const payload = JSON.parse(n.payload) as Record<string, unknown>;
          this.emitter.emit(this.keyOf(payload), payload);
        } catch { /* not ours */ }
      });
      c.on("error", drop);
      await c.connect();
      await c.query(`LISTEN ${this.channel}`);
      this.client = c;
      c.on("end", drop);
    })().finally(() => { this.connecting = null; });
    return this.connecting;
  }

  /** Calls `fn` for every payload with this key. Returns a function that stops it. */
  async subscribe(key: string, fn: (payload: Record<string, unknown>) => void) {
    this.emitter.on(key, fn);
    await this.connect();
    return () => { this.emitter.off(key, fn); };
  }

  get connected() { return this.client !== null; }
}
