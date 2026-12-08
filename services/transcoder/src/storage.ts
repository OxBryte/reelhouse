import fs from "node:fs/promises";
import path from "node:path";

/**
 * Where media files live. Only local disk for now; the interface is small on purpose,
 * so an S3 or R2 version can replace it without touching the pipeline.
 */
export interface Storage {
  /** A fresh, empty scratch folder for one job. */
  workDir(jobId: string): Promise<string>;
  /** Moves a finished scratch folder into place as a title's revision. */
  publish(workDir: string, titleId: string, revision: number): Promise<void>;
  /** Removes every revision of a title except `keep`. */
  prune(titleId: string, keep: number): Promise<void>;
  discard(workDir: string): Promise<void>;
  sizeOf(dir: string): Promise<number>;
  freeBytes(): Promise<number>;
}

export class LocalStorage implements Storage {
  constructor(private readonly root: string) {}

  private titleDir(titleId: string) {
    if (!/^[a-z0-9-]+$/.test(titleId)) throw new Error(`Bad title id: ${titleId}`);
    return path.join(this.root, titleId);
  }

  async workDir(jobId: string) {
    const dir = path.join(this.root, ".work", jobId);
    await fs.rm(dir, { recursive: true, force: true });
    await fs.mkdir(dir, { recursive: true });
    return dir;
  }

  async publish(workDir: string, titleId: string, revision: number) {
    const target = path.join(this.titleDir(titleId), `r${revision}`);
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.rm(target, { recursive: true, force: true });
    // Same filesystem, so this is one atomic step: viewers never see half a revision.
    await fs.rename(workDir, target);
  }

  async prune(titleId: string, keep: number) {
    const dir = this.titleDir(titleId);
    const entries = await fs.readdir(dir).catch(() => [] as string[]);
    await Promise.all(entries.filter((e) => /^r\d+$/.test(e) && e !== `r${keep}`).map((e) => fs.rm(path.join(dir, e), { recursive: true, force: true })));
  }

  async discard(workDir: string) {
    await fs.rm(workDir, { recursive: true, force: true });
  }

  async sizeOf(dir: string): Promise<number> {
    let total = 0;
    for (const entry of await fs.readdir(dir, { withFileTypes: true, recursive: true })) {
      if (entry.isFile()) total += (await fs.stat(path.join(entry.parentPath, entry.name))).size;
    }
    return total;
  }

  async freeBytes() {
    await fs.mkdir(this.root, { recursive: true });
    const s = await fs.statfs(this.root);
    return s.bavail * s.bsize;
  }
}
