import * as THREE from 'three';
import { clamp, fbm, smoothstep, lerp, mulberry32 } from '../core/math.js';

const WATER_VERT = /* glsl */ `
uniform float uTime;
varying vec3 vWorld;
varying vec2 vUv;
void main() {
  vec3 p = position;
  vec4 wp = modelMatrix * vec4(p, 1.0);
  wp.y += sin(wp.x * 0.14 + uTime * 1.1) * 0.13 + cos(wp.z * 0.11 + uTime * 0.8) * 0.11;
  vWorld = wp.xyz;
  vUv = uv;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

const WATER_FRAG = /* glsl */ `
uniform float uTime;
uniform vec3 uDeep;
uniform vec3 uShallow;
uniform vec3 uSky;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
varying vec3 vWorld;

void main() {
  vec3 viewDir = normalize(cameraPosition - vWorld);
  float ripple = sin(vWorld.x * 0.55 + uTime * 1.7) * 0.5 + sin(vWorld.z * 0.42 - uTime * 1.3) * 0.5;
  vec3 n = normalize(vec3(ripple * 0.035, 1.0, ripple * 0.03));
  float fres = pow(1.0 - clamp(dot(viewDir, n), 0.0, 1.0), 3.2);
  float spec = pow(max(dot(reflect(-normalize(uSunDir), n), viewDir), 0.0), 260.0);
  vec3 col = mix(uDeep, uShallow, clamp(ripple * 0.2 + 0.5, 0.0, 1.0));
  col = mix(col, uSky, fres * 0.72);
  col += uSunColor * spec * 1.6;
  float alpha = mix(0.78, 0.97, fres);
  gl_FragColor = vec4(col, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export class Terrain {
  constructor(map) {
    this.map = map;
    this.half = map.halfSize;
    this.res = 289;
    this.cell = (this.half * 2) / (this.res - 1);
    this.pads = map.flags.map((f) => ({ x: f.x, z: f.z, y: 0, r: f.name.includes('Base') ? 78 : 42 }));
    const waterLevel = map.terrain.water || 0;
    for (const p of this.pads) {
      const raw = this.baseHeight(p.x, p.z, true);
      // Never place a spawn or objective under water: with the ocean rim every
      // coastal base would otherwise half-drown in its own harbour.
      p.y = Math.max(raw, waterLevel + (p.r > 60 ? 5.5 : 3.2));
    }

    this.heights = new Float32Array(this.res * this.res);
    for (let j = 0; j < this.res; j++) {
      for (let i = 0; i < this.res; i++) {
        const x = -this.half + i * this.cell;
        const z = -this.half + j * this.cell;
        this.heights[j * this.res + i] = this.rawHeight(x, z);
      }
    }
    this.mesh = this.buildMesh();
    this.waterY = map.terrain.water;
    this.water = this.buildWater();
    this.backdrop = this.buildBackdrop();
  }

  baseHeight(x, z, ignorePads = false) {
    const m = this.map, t = m.terrain, s = m.seed;
    const nx = x / this.half, nz = z / this.half;
    const d = Math.hypot(nx, nz);

    let h = (fbm(x * 0.0034 + 10, z * 0.0034 - 4, 5, s) - 0.5) * t.hills * 2.0;
    h += (fbm(x * 0.013, z * 0.013, 4, s + 31) - 0.5) * t.hills * 0.42 * t.roughness;

    // River / valley carve.
    if (t.valley > 0) {
      const riverX = Math.sin(z * 0.0042 + 1.2) * 70 + Math.sin(z * 0.011) * 18;
      const dist = Math.abs(x - riverX);
      // Two land causeways cross the river so infantry can always get across
      // without swimming the whole width; boats still help everywhere else.
      let bridge = 1;
      for (const fz of [-130, 120]) bridge = Math.min(bridge, smoothstep(20, 46, Math.abs(z - fz)));
      h -= smoothstep(64, 0, dist) * 11 * t.valley * bridge;
    }

    // Ridges and mountains ring the playable area.
    const ridged = 1 - Math.abs(fbm(x * 0.006 + 3, z * 0.006 + 8, 4, s + 77) * 2 - 1);
    const ring = smoothstep(0.52, 1.05, d);
    h += ring * (ridged * 0.75 + 0.25) * t.ridges * (0.65 + 0.35 * Math.sin(Math.atan2(nz, nx) * 3 + s));

    if (t.plateau > 0) {
      const mesa = smoothstep(0.55, 0.78, fbm(x * 0.0045 - 20, z * 0.0045 + 12, 3, s + 9));
      h += mesa * 13 * t.plateau;
      h = Math.round(h / 3.4) * 3.4 * 0.55 + h * 0.45;
    }

    // Ocean rim: every map is an island in a much larger sea, with a harbour
    // inlet cut where the port sits so capital ships have deep water.
    if (t.ocean > 0) {
      const depth = t.oceanDepth || 46;
      const rim = smoothstep(t.ocean, t.ocean + 0.2, d);
      h -= rim * depth;
      // Wavy coastline and a shelf so beaches are not perfectly round.
      h += (fbm(x * 0.015, z * 0.015, 3, s + 5) - 0.5) * 3.4 * rim;
      if (t.port) {
        for (const p of t.port) {
          const pd = Math.hypot(x - p.x, z - p.z);
          const inlet = smoothstep(120, 20, pd);
          if (inlet > 0) h -= inlet * (t.oceanDepth || 26) * 0.55;
        }
      }
    }

    h -= 2.0;
    if (!ignorePads) {
      for (const p of this.pads) {
        const dist = Math.hypot(x - p.x, z - p.z);
        const w = smoothstep(p.r, p.r * 0.55, dist);
        if (w > 0) h = lerp(h, p.y, w * 0.92);
      }
    }
    return h;
  }

  rawHeight(x, z) {
    return this.baseHeight(x, z, false);
  }

  height(x, z) {
    const fx = (x + this.half) / this.cell;
    const fz = (z + this.half) / this.cell;
    if (fx < 0 || fz < 0 || fx >= this.res - 1 || fz >= this.res - 1) return this.rawHeight(x, z);
    const i = fx | 0, j = fz | 0;
    const tx = fx - i, tz = fz - j;
    const r = this.res, hs = this.heights;
    const h00 = hs[j * r + i], h10 = hs[j * r + i + 1];
    const h01 = hs[(j + 1) * r + i], h11 = hs[(j + 1) * r + i + 1];
    return lerp(lerp(h00, h10, tx), lerp(h01, h11, tx), tz);
  }

  normal(x, z, out = new THREE.Vector3()) {
    const e = 1.2;
    const hL = this.height(x - e, z), hR = this.height(x + e, z);
    const hD = this.height(x, z - e), hU = this.height(x, z + e);
    return out.set(hL - hR, 2 * e, hD - hU).normalize();
  }

  slope(x, z) {
    return 1 - this.normal(x, z).y;
  }

  isWater(x, z) {
    return this.height(x, z) < this.waterY;
  }

  surfaceAt(x, z) {
    const h = this.height(x, z);
    if (h < this.waterY + 0.8) return 'sand';
    if (this.map.id === 'frost' && this.slope(x, z) < 0.35) return 'snow';
    if (this.map.id === 'basin') return 'sand';
    if (this.slope(x, z) > 0.45) return 'rock';
    return 'grass';
  }

  // Sample a straight line between two points for line-of-sight.
  lineOfSight(a, b, step = 3) {
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
    const len = Math.hypot(dx, dy, dz);
    const n = Math.max(2, Math.ceil(len / step));
    for (let i = 1; i < n; i++) {
      const t = i / n;
      const x = a.x + dx * t, y = a.y + dy * t, z = a.z + dz * t;
      if (y < this.height(x, z) - 0.2) return false;
    }
    return true;
  }

  buildMesh() {
    const res = this.res, half = this.half;
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(res * res * 3);
    const col = new Float32Array(res * res * 3);
    const c = new THREE.Color();
    const pal = this.map.palette;
    const rand = mulberry32(this.map.seed + 4);
    const snowLine = this.map.id === 'frost' ? 14 : this.map.id === 'island' ? 999 : 62;

    for (let j = 0; j < res; j++) {
      for (let i = 0; i < res; i++) {
        const idx = j * res + i;
        const x = -half + i * this.cell;
        const z = -half + j * this.cell;
        const y = this.heights[idx];
        pos[idx * 3] = x; pos[idx * 3 + 1] = y; pos[idx * 3 + 2] = z;

        const n = this.normal(x, z);
        const steep = 1 - n.y;
        const noise = fbm(x * 0.05, z * 0.05, 3, this.map.seed + 13);

        if (y < this.waterY + 1.2) c.setHex(pal.sand);
        else if (y > snowLine) c.setHex(pal.snow);
        else if (y > snowLine - 12) c.setHex(pal.rock).lerp(new THREE.Color(pal.snow), smoothstep(snowLine - 12, snowLine, y) * 0.7);
        else c.setHex(pal.low).lerp(new THREE.Color(pal.mid), noise);

        if (steep > 0.34) c.lerp(new THREE.Color(pal.rock), smoothstep(0.34, 0.72, steep) * 0.9);
        c.offsetHSL(0, 0, (rand() - 0.5) * 0.035);

        col[idx * 3] = c.r; col[idx * 3 + 1] = c.g; col[idx * 3 + 2] = c.b;
      }
    }

    const indices = [];
    for (let j = 0; j < res - 1; j++) {
      for (let i = 0; i < res - 1; i++) {
        const a = j * res + i, b = a + 1, cc = a + res, d = cc + 1;
        indices.push(a, cc, b, b, cc, d);
      }
    }

    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();

    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true, roughness: 0.97, metalness: 0.02,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    mesh.castShadow = false;
    return mesh;
  }

  buildWater() {
    if (this.waterY < -30) return null;
    const geo = new THREE.PlaneGeometry(4200, 4200, 1, 1);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uDeep: { value: new THREE.Color(0x10303c) },
        uShallow: { value: new THREE.Color(this.map.palette.water) },
        uSky: { value: new THREE.Color(this.map.skyHorizon) },
        uSunDir: { value: new THREE.Vector3(0.4, 0.7, 0.3) },
        uSunColor: { value: new THREE.Color(this.map.sunGlow) },
      },
      vertexShader: WATER_VERT,
      fragmentShader: WATER_FRAG,
      transparent: true,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.y = this.waterY;
    mesh.renderOrder = 1;
    return mesh;
  }

  buildBackdrop() {
    const group = new THREE.Group();
    const rand = mulberry32(this.map.seed + 91);
    const pal = this.map.palette;
    const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(pal.rock).lerp(new THREE.Color(this.map.fogColor), 0.62), fog: true });
    const count = 46;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + rand() * 0.05;
      const r = 1500 + rand() * 900;
      const h = 160 + rand() * 420;
      const w = 320 + rand() * 520;
      const geo = new THREE.ConeGeometry(w, h, 4 + ((rand() * 3) | 0), 1);
      const m = new THREE.Mesh(geo, mat);
      m.position.set(Math.cos(a) * r, h * 0.32 - 60, Math.sin(a) * r);
      m.rotation.y = rand() * Math.PI;
      m.scale.z = 0.6 + rand() * 0.8;
      group.add(m);
    }
    return group;
  }

  update(dt) {
    if (this.water) this.water.material.uniforms.uTime.value += dt;
  }
}
