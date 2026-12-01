// Coarse navigation grid used by bots.
//
// The terrain is procedural, so bots used to steer by "walk towards the goal and
// slide along whatever blocks you". That works on open ground but fails badly
// around lakes: bots would swim the entire match or grind along a shoreline.
// This grid gives them real paths with water and cliffs priced in, so they walk
// around a lake when that is sensible and swim across when it is not.

const SQRT2 = Math.SQRT2;

export class NavGrid {
  constructor(terrain, cell = 8) {
    this.terrain = terrain;
    this.cell = cell;
    this.half = terrain.half;
    this.n = Math.ceil((this.half * 2) / cell) + 1;
    this.waterY = terrain.waterY;
    this.hasWater = this.waterY > -30;
    this.cost = new Float32Array(this.n * this.n);
    this._open = [];
    this._g = new Float32Array(this.n * this.n);
    this._f = new Float32Array(this.n * this.n);
    this._from = new Int32Array(this.n * this.n);
    this._seen = new Uint32Array(this.n * this.n);
    this._stamp = 0;
    this.build();
  }

  build() {
    const t = this.terrain;
    for (let j = 0; j < this.n; j++) {
      for (let i = 0; i < this.n; i++) {
        const x = -this.half + i * this.cell;
        const z = -this.half + j * this.cell;
        const h = t.height(x, z);
        const slope = t.slope(x, z);
        let c;
        if (h < this.waterY - 1.2) c = 3.6;           // swimming: slow but allowed
        else if (slope > 0.78) c = 6.5;                // cliff: only as a last resort
        else if (slope > 0.55) c = 2.6;
        else c = 1 + Math.max(0, slope - 0.28) * 1.6;
        if (h > 108) c = 9;
        // Keep a soft margin around the map edge.
        if (i < 2 || j < 2 || i > this.n - 3 || j > this.n - 3) c = 12;
        this.cost[j * this.n + i] = c;
      }
    }
  }

  cellIndex(x, z) {
    const i = Math.round((x + this.half) / this.cell);
    const j = Math.round((z + this.half) / this.cell);
    if (i < 0 || j < 0 || i >= this.n || j >= this.n) return -1;
    return j * this.n + i;
  }

  center(idx) {
    const i = idx % this.n;
    const j = (idx / this.n) | 0;
    return { x: -this.half + i * this.cell, z: -this.half + j * this.cell };
  }

  walkable(x, z) {
    const h = this.terrain.height(x, z);
    if (h > 108) return false;
    if (this.hasWater && h < this.waterY - 1.2) return h > this.waterY - 12;
    return this.terrain.slope(x, z) < 0.82;
  }

  // True when a straight walk between the points is clear enough for a bot.
  straightOk(x0, z0, x1, z1) {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const steps = Math.max(2, Math.round(len / 6));
    let wet = 0;
    for (let i = 1; i <= steps; i++) {
      const f = i / steps;
      const x = x0 + (x1 - x0) * f;
      const z = z0 + (z1 - z0) * f;
      const h = this.terrain.height(x, z);
      if (this.hasWater && h < this.waterY - 1.2) wet += len / steps;
      else if (this.terrain.slope(x, z) > 0.85) return false;
    }
    return wet < 10;
  }

  // A* over the grid. Returns simplified waypoints or null when unreachable.
  findPath(x0, z0, x1, z1, maxExpand = 4200) {
    const start = this.cellIndex(x0, z0);
    const goal = this.cellIndex(x1, z1);
    if (start < 0 || goal < 0) return null;
    if (start === goal) return [{ x: x1, z: z1 }];
    const n = this.n, cost = this.cost;
    const stamp = ++this._stamp;
    const g = this._g, f = this._f, from = this._from, seen = this._seen;
    const gi = goal % n, gj = (goal / n) | 0;
    const open = this._open;
    open.length = 0;
    const fScore = f;
    const push = (idx) => {
      open.push(idx);
      let c = open.length - 1;
      while (c > 0) {
        const p = (c - 1) >> 1;
        if (fScore[open[p]] <= fScore[idx]) break;
        open[c] = open[p];
        c = p;
      }
      open[c] = idx;
    };
    const pop = () => {
      const top = open[0];
      const last = open.pop();
      if (open.length) {
        let c = 0;
        const len = open.length;
        for (;;) {
          const l = c * 2 + 1;
          if (l >= len) break;
          const r = l + 1;
          let m = l;
          if (r < len && fScore[open[r]] < fScore[open[l]]) m = r;
          if (fScore[open[m]] >= fScore[last]) break;
          open[c] = open[m];
          c = m;
        }
        open[c] = last;
      }
      return top;
    };
    g[start] = 0;
    f[start] = Math.hypot(gi - (start % n), gj - ((start / n) | 0));
    from[start] = -1;
    seen[start] = stamp;
    push(start);
    let expanded = 0, found = false;
    while (open.length && expanded < maxExpand) {
      const cur = pop();
      if (cur === goal) { found = true; break; }
      const ci = cur % n, cj = (cur / n) | 0;
      expanded++;
      for (let dj = -1; dj <= 1; dj++) {
        for (let di = -1; di <= 1; di++) {
          if (!di && !dj) continue;
          const ni = ci + di, nj = cj + dj;
          if (ni < 0 || nj < 0 || ni >= n || nj >= n) continue;
          const nidx = nj * n + ni;
          const step = (di && dj ? SQRT2 : 1) * this.cell * cost[nidx];
          const ng = g[cur] + step;
          if (seen[nidx] === stamp && g[nidx] <= ng) continue;
          seen[nidx] = stamp;
          g[nidx] = ng;
          from[nidx] = cur;
          f[nidx] = ng + Math.hypot(gi - ni, gj - nj) * this.cell;
          push(nidx);
        }
      }
    }
    if (!found) return null;
    const raw = [];
    for (let c = goal; c !== -1; c = from[c]) {
      raw.push(this.center(c));
      if (raw.length > 600) break;
    }
    raw.reverse();
    // String-pull: drop waypoints we can walk past in a straight line.
    const path = [];
    let anchorX = x0, anchorZ = z0, i = 0;
    while (i < raw.length) {
      let best = i;
      for (let k = raw.length - 1; k > i; k--) {
        if (this.straightOk(anchorX, anchorZ, raw[k].x, raw[k].z)) { best = k; break; }
      }
      path.push(raw[best]);
      anchorX = raw[best].x;
      anchorZ = raw[best].z;
      i = best + 1;
    }
    return path;
  }
}
