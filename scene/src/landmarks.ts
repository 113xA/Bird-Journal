import * as THREE from 'three';

/** What a face is made of. */
export const STONE = 0,
  ROOF = 1,
  WHITE = 2,
  SAIL = 3;

/** Collects simple solids into one mesh. */
class Mason {
  private readonly pos: number[] = [];
  private readonly part: number[] = [];

  add(g: THREE.BufferGeometry, part: number, x: number, y: number, z: number, turn = 0): this {
    const flat = g.index ? g.toNonIndexed() : g;
    flat.applyMatrix4(new THREE.Matrix4().makeRotationY(turn).setPosition(x, y, z));
    const p = flat.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      this.pos.push(p.getX(i), p.getY(i), p.getZ(i));
      this.part.push(part);
    }
    return this;
  }

  /** Foot at y; w runs along x, d along z. */
  box(
    part: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    turn = 0,
  ): this {
    return this.add(new THREE.BoxGeometry(w, h, d), part, x, y + h / 2, z, turn);
  }

  tower(x: number, z: number, r: number, h: number, roof: number, foot = -16): this {
    this.add(
      new THREE.CylinderGeometry(r * 0.94, r * 1.08, h - foot, 14),
      STONE,
      x,
      (h + foot) / 2,
      z,
    );
    this.add(new THREE.CylinderGeometry(r * 1.16, r * 1.0, 2.6, 14), STONE, x, h + 0.6, z);
    if (roof > 0)
      this.add(new THREE.ConeGeometry(r * 1.28, roof, 14), ROOF, x, h + 1.9 + roof / 2, z);
    else
      for (let k = 0; k < 8; k++)
        this.box(
          STONE,
          x + Math.cos(k * 0.785) * r * 1.02,
          h + 1.8,
          z + Math.sin(k * 0.785) * r * 1.02,
          1.5,
          2,
          1.9,
          -k * 0.785,
        );
    return this;
  }

  wall(ax: number, az: number, bx: number, bz: number, h: number): this {
    const len = Math.hypot(bx - ax, bz - az),
      turn = -Math.atan2(bz - az, bx - ax);
    this.box(STONE, (ax + bx) / 2, -16, (az + bz) / 2, len, h + 16, 4, turn);
    for (let s = 3; s < len - 2; s += 4.4)
      this.box(
        STONE,
        ax + ((bx - ax) * s) / len,
        h,
        az + ((bz - az) * s) / len,
        2.3,
        1.9,
        4.2,
        turn,
      );
    return this;
  }

  /** A long building with a steep roof, its ridge along z. */
  hall(x: number, z: number, w: number, h: number, d: number, roof: number): this {
    this.box(STONE, x, -8, z, w, h + 8, d);
    const g = new THREE.CylinderGeometry(0.001, Math.SQRT1_2, 1, 4, 1)
      .rotateY(Math.PI / 4)
      .toNonIndexed();
    const p = g.getAttribute('position');
    // A pyramid drawn out into a ridge.
    for (let i = 0; i < p.count; i++) {
      const top = p.getY(i) > 0;
      p.setXYZ(
        i,
        p.getX(i) * (w + 2),
        (p.getY(i) + 0.5) * roof,
        top ? Math.sign(p.getZ(i) || 1) * d * 0.36 : p.getZ(i) * (d + 2),
      );
    }
    return this.add(g, ROOF, x, h, z);
  }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('aPart', new THREE.Float32BufferAttribute(this.part, 1));
    return g;
  }
}

/** An old castle, about 140 m across. It faces -x, toward the viewer. */
export function castle(): THREE.BufferGeometry {
  const m = new Mason();
  const ring: [number, number, number, number, number][] = [
    [-58, -26, 6.4, 25, 13],
    [-58, 24, 6.4, 23, 0],
    [-18, 62, 7.2, 30, 15],
    [38, 48, 6, 24, 0],
    [46, -34, 6.6, 28, 14],
    [-8, -64, 7.4, 32, 17],
  ];
  ring.forEach(([x, z, r, h, roof], i) => {
    const next = ring[(i + 1) % ring.length]!;
    m.tower(x, z, r, h, roof).wall(x, z, next[0], next[1], 14 + (i % 2) * 2);
  });
  // Gatehouse.
  m.tower(-61, -7, 4.6, 21, 10).tower(-61, 6, 4.6, 21, 10).box(STONE, -60, -12, 0, 8, 29, 10);
  // The keep, with its corner turrets.
  m.box(STONE, 8, -10, -20, 25, 54, 25);
  for (const [dx, dz] of [
    [-12, -12],
    [12, -12],
    [12, 12],
    [-12, 12],
  ] as const)
    m.tower(8 + dx, -20 + dz, 3.3, 49, 11, 20);
  for (let k = -8; k <= 8; k += 4)
    m.box(STONE, -4, 44, -20 + k, 1.6, 2.2, 2).box(STONE, 20, 44, -20 + k, 1.6, 2.2, 2);
  m.hall(8, -20, 19, 44, 19, 13);
  // Great hall, chapel and the watchtower that rises over everything.
  m.hall(20, 20, 17, 22, 44, 14).hall(-20, 34, 12, 13, 24, 11).hall(-26, -40, 12, 12, 26, 10);
  m.tower(-6, 6, 5.2, 58, 21).tower(33, 42, 3.8, 33, 12);
  return m.build();
}

/** A tower mill; its sails turn about the x axis, 18 m up. */
export function windmill(): THREE.BufferGeometry {
  const m = new Mason();
  m.add(new THREE.CylinderGeometry(3.4, 5.4, 24, 16), WHITE, 0, 6, 0);
  m.add(new THREE.SphereGeometry(3.7, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), ROOF, 0, 18, 0);
  for (let k = 0; k < 4; k++) {
    const arm = new THREE.BoxGeometry(0.5, 14, 0.7).translate(0, 7.4, 0),
      cloth = new THREE.BoxGeometry(0.2, 11, 3.2).translate(0, 8.6, 1.8);
    for (const g of [arm, cloth]) m.add(g.rotateX((k * Math.PI) / 2), SAIL, -5, 18, 0);
  }
  return m.build();
}
