import * as THREE from 'three';
import { clamp } from './math.js';

const SKY_VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const SKY_FRAG = /* glsl */ `
uniform vec3 uTop;
uniform vec3 uHorizon;
uniform vec3 uGround;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform float uClouds;
uniform float uTime;
varying vec3 vDir;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x),
             mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
}
float fbm(vec2 p) {
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 5; i++) { s += a * noise(p); p *= 2.03; a *= 0.5; }
  return s;
}

void main() {
  vec3 dir = normalize(vDir);
  float h = clamp(dir.y, -1.0, 1.0);

  vec3 col = mix(uHorizon, uTop, pow(clamp(h, 0.0, 1.0), 0.55));
  col = mix(col, uGround, pow(clamp(-h, 0.0, 1.0), 0.55));

  float sunAmt = max(dot(dir, normalize(uSunDir)), 0.0);
  col += uSunColor * (pow(sunAmt, 900.0) * 8.0 + pow(sunAmt, 18.0) * 0.22 + pow(sunAmt, 3.0) * 0.05);

  // Layered cloud deck, projected onto a virtual plane.
  if (dir.y > 0.005) {
    vec2 uv = dir.xz / (dir.y + 0.12);
    uv *= 1.15;
    uv += vec2(uTime * 0.0035, uTime * 0.0012);
    float c = fbm(uv * 1.6);
    c = smoothstep(0.52 - uClouds * 0.22, 0.86, c);
    float c2 = fbm(uv * 3.4 + 11.0);
    c *= smoothstep(0.18, 0.75, c2 + 0.28);
    c *= smoothstep(0.0, 0.16, dir.y);
    vec3 lit = mix(vec3(0.30, 0.34, 0.40), vec3(1.02, 0.99, 0.96), pow(sunAmt, 2.0) * 0.7 + 0.3);
    lit = mix(lit, uSunColor * 0.55 + 0.35, pow(sunAmt, 6.0) * 0.6);
    col = mix(col, lit, c * 0.92);
  }

  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export class Engine {
  constructor(container) {
    this.container = container;
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
      stencil: false,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.6));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.02;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(78, window.innerWidth / window.innerHeight, 0.06, 7000);
    this.camera.rotation.order = 'YXZ';
    this.scene.add(this.camera);

    this.clock = new THREE.Clock();

    this.sun = new THREE.DirectionalLight(0xfff0d8, 3.0);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.camera.near = 1;
    this.sun.shadow.camera.far = 420;
    this.sun.shadow.camera.left = -85;
    this.sun.shadow.camera.right = 85;
    this.sun.shadow.camera.top = 85;
    this.sun.shadow.camera.bottom = -85;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.035;
    this.sunTarget = new THREE.Object3D();
    this.scene.add(this.sun, this.sunTarget);
    this.sun.target = this.sunTarget;

    this.hemi = new THREE.HemisphereLight(0xbcd8ff, 0x4a4536, 0.55);
    this.scene.add(this.hemi);

    this.skyUniforms = {
      uTop: { value: new THREE.Color(0x2b5f9e) },
      uHorizon: { value: new THREE.Color(0xb9cfe0) },
      uGround: { value: new THREE.Color(0x6b6a60) },
      uSunDir: { value: new THREE.Vector3(0.4, 0.7, 0.3) },
      uSunColor: { value: new THREE.Color(0xffe2b0) },
      uClouds: { value: 0.5 },
      uTime: { value: 0 },
    };
    const skyGeo = new THREE.SphereGeometry(4200, 32, 20);
    const skyMat = new THREE.ShaderMaterial({
      uniforms: this.skyUniforms,
      vertexShader: SKY_VERT,
      fragmentShader: SKY_FRAG,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    });
    this.sky = new THREE.Mesh(skyGeo, skyMat);
    this.sky.renderOrder = -1;
    this.scene.add(this.sky);

    this.shadowFrozen = false;
    window.addEventListener('resize', () => this.resize());
  }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  applyMap(map) {
    const sunDir = new THREE.Vector3(
      Math.cos(map.sunElevation) * Math.sin(map.sunAzimuth),
      Math.sin(map.sunElevation),
      Math.cos(map.sunElevation) * Math.cos(map.sunAzimuth)
    ).normalize();

    this.sun.position.copy(sunDir).multiplyScalar(180);
    this.sun.color.setHex(map.sunColor);
    this.sun.intensity = map.sunIntensity;
    this.hemi.color.setHex(map.hemiSky);
    this.hemi.groundColor.setHex(map.hemiGround);
    this.hemi.intensity = map.hemiIntensity;
    this.renderer.toneMappingExposure = map.exposure;

    this.skyUniforms.uTop.value.setHex(map.skyTop);
    this.skyUniforms.uHorizon.value.setHex(map.skyHorizon);
    this.skyUniforms.uGround.value.setHex(map.skyGround);
    this.skyUniforms.uSunDir.value.copy(sunDir);
    this.skyUniforms.uSunColor.value.setHex(map.sunGlow);
    this.skyUniforms.uClouds.value = map.clouds;

    this.scene.fog = new THREE.FogExp2(map.fogColor, map.fogDensity);
    this.scene.background = null;
    this.setQuality(this.quality || 2);
  }

  setQuality(level) {
    this.quality = level;
    const r = this.renderer;
    if (level >= 3) {
      r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      this.sun.shadow.mapSize.set(4096, 4096);
      r.shadowMap.type = THREE.PCFSoftShadowMap;
    } else if (level === 2) {
      r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
      this.sun.shadow.mapSize.set(2048, 2048);
    } else {
      r.setPixelRatio(1);
      this.sun.shadow.mapSize.set(1024, 1024);
    }
    if (this.sun.shadow.map) {
      this.sun.shadow.map.dispose();
      this.sun.shadow.map = null;
    }
    this.resize();
  }

  // Keep the shadow frustum tight around the view and snapped to texels to stop shimmer.
  followShadow(focus) {
    if (this.shadowFrozen) return;
    const size = (this.sun.shadow.camera.right - this.sun.shadow.camera.left) / this.sun.shadow.mapSize.x;
    const fx = Math.round(focus.x / size) * size;
    const fz = Math.round(focus.z / size) * size;
    this.sunTarget.position.set(fx, focus.y, fz);
    this.sun.position.set(
      fx + this.sun.position.x * 0 + this.skyUniforms.uSunDir.value.x * 170,
      focus.y + this.skyUniforms.uSunDir.value.y * 170,
      fz + this.skyUniforms.uSunDir.value.z * 170
    );
    this.sunTarget.updateMatrixWorld();
  }

  render(dt) {
    this.skyUniforms.uTime.value += dt;
    this.sky.position.copy(this.camera.position);
    this.renderer.render(this.scene, this.camera);
  }
}

export function screenToWorldNdc() { return new THREE.Vector2(); }
export const THREE_NS = THREE;
