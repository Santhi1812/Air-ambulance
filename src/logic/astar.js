import { distanceKm, lineClear } from './geo.js';

class MinHeap {
  a = [];
  push(n) {
    let i = this.a.push(n) - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (this.a[p].f <= n.f) break;
      this.a[i] = this.a[p]; i = p;
    }
    this.a[i] = n;
  }
  pop() {
    const top = this.a[0], last = this.a.pop();
    if (this.a.length) {
      let i = 0;
      for (;;) {
        let c = 2 * i + 1;
        if (c >= this.a.length) break;
        if (c + 1 < this.a.length && this.a[c + 1].f < this.a[c].f) c++;
        if (this.a[c].f >= last.f) break;
        this.a[i] = this.a[c]; i = c;
      }
      this.a[i] = last;
    }
    return top;
  }
}

const DIRS = [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];
const PAD = 1.5; // degrees of room around the two hospitals for detours

export function findRoute(start, end, zones, hazards = []) {
  if (!lineClear(start, start, zones, hazards) || !lineClear(end, end, zones, hazards)) return null;
  if (lineClear(start, end, zones, hazards)) return [start, end];

  const step = Math.max(0.02, Math.max(Math.abs(end[0] - start[0]), Math.abs(end[1] - start[1])) / 200);
  const inBounds = p => [0, 1].every(k =>
    p[k] >= Math.min(start[k], end[k]) - PAD && p[k] <= Math.max(start[k], end[k]) + PAD);
  const point = (r, c) => [start[0] + r * step, start[1] + c * step];

  const open = new MinHeap();
  const best = new Map([['0,0', 0]]);
  const closed = new Set();
  open.push({ r: 0, c: 0, p: start, g: 0, f: distanceKm(start, end), parent: null });

  while (open.a.length) {
    const cur = open.pop();
    const key = `${cur.r},${cur.c}`;
    if (closed.has(key)) continue;
    closed.add(key);

    if (distanceKm(cur.p, end) < step * 160 && lineClear(cur.p, end, zones, hazards)) {
      const path = [end];
      for (let n = cur; n; n = n.parent) path.unshift(n.p);
      return smooth(path, zones, hazards);
    }
    for (const [dr, dc] of DIRS) {
      const r = cur.r + dr, c = cur.c + dc, k = `${r},${c}`, p = point(r, c);
      if (closed.has(k) || !inBounds(p)) continue;
      const g = cur.g + distanceKm(cur.p, p);
      if (g >= (best.get(k) ?? Infinity) || !lineClear(cur.p, p, zones, hazards)) continue;
      best.set(k, g);
      open.push({ r, c, p, g, f: g + distanceKm(p, end), parent: cur });
    }
  }
  return null;
}

// Removes grid zig-zags where a straight leg is safe
function smooth(path, zones, hazards) {
  const out = [path[0]];
  let i = 0;
  while (i < path.length - 1) {
    let j = i + 1;
    while (j + 1 < path.length && lineClear(path[i], path[j + 1], zones, hazards)) j++;
    out.push(path[j]);
    i = j;
  }
  return out;
}
