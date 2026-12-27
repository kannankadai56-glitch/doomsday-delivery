/** "STOP" holds the truck until the player goes quiet and then deliberately makes noise again. */
export class BrakeLatch {
  engaged = false;
  private since = 0;
  private quiet = false;
  private loudSince = 0;

  engage(now: number) {
    this.engaged = true;
    this.since = now;
    this.quiet = false;
    this.loudSince = 0;
  }

  release() { this.engaged = false; }

  update(level: number, now: number) {
    if (!this.engaged || now - this.since < 1.2) return;
    if (level < 0.06) { this.quiet = true; this.loudSince = 0; return; }
    if (!this.quiet || level < 0.12) { this.loudSince = 0; return; }
    this.loudSince ||= now;
    if (now - this.loudSince > 0.5) this.engaged = false;
  }
}
