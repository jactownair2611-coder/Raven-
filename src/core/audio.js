import { clamp, rand } from './math.js';

// Fully procedural audio: no sample files, every sound is synthesised.
export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.volume = 0.7;
    this.ready = false;
    this.listener = { x: 0, y: 0, z: 0, yaw: 0 };
  }

  init() {
    if (this.ctx) { this.ctx.resume?.(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    const c = this.ctx;

    this.master = c.createGain();
    this.master.gain.value = this.volume;
    this.comp = c.createDynamicsCompressor();
    this.comp.threshold.value = -14;
    this.comp.knee.value = 22;
    this.comp.ratio.value = 9;
    this.comp.attack.value = 0.003;
    this.comp.release.value = 0.22;
    this.master.connect(this.comp).connect(c.destination);

    this.reverb = c.createConvolver();
    this.reverb.buffer = this.makeImpulse(2.6, 3.1);
    this.reverbGain = c.createGain();
    this.reverbGain.gain.value = 0.5;
    this.reverb.connect(this.reverbGain).connect(this.master);

    this.noiseBuf = this.makeNoise(2.0);
    this.ready = true;
  }

  setVolume(v) {
    this.volume = clamp(v, 0, 1);
    if (this.master) this.master.gain.value = this.volume;
  }

  makeNoise(seconds) {
    const c = this.ctx, len = Math.floor(c.sampleRate * seconds);
    const buf = c.createBuffer(1, len, c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }

  makeImpulse(seconds, decay) {
    const c = this.ctx, len = Math.floor(c.sampleRate * seconds);
    const buf = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        const t = i / len;
        d[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, decay) * (1 - Math.exp(-i / 400));
      }
    }
    return buf;
  }

  // Simple distance attenuation + stereo pan relative to the listener.
  spatial(pos, ref = 40) {
    if (!pos) return { gain: 1, pan: 0 };
    const dx = pos.x - this.listener.x, dz = pos.z - this.listener.z;
    const dist = Math.hypot(dx, dz);
    const gain = clamp(ref / (ref + dist * dist * 0.02), 0.02, 1);
    const ang = Math.atan2(dx, dz) - this.listener.yaw;
    const pan = clamp(Math.sin(ang) * 0.85, -1, 1);
    return { gain, pan, dist };
  }

  connect(node, gain, pan, verb) {
    const c = this.ctx;
    const g = c.createGain();
    g.gain.value = gain;
    let out = g;
    if (c.createStereoPanner) {
      const p = c.createStereoPanner();
      p.pan.value = pan;
      g.connect(p);
      out = p;
    }
    out.connect(this.master);
    if (verb > 0) {
      const s = c.createGain();
      s.gain.value = verb;
      out.connect(s).connect(this.reverb);
    }
    node.connect(g);
    return { input: node, gain: g };
  }

  burst({ dur = 0.12, freq = 1800, q = 0.8, type = 'lowpass', gain = 0.5, pos = null, verb = 0.25, sweep = 0, pan = null }) {
    if (!this.ready) return;
    const c = this.ctx, t = c.currentTime;
    const src = c.createBufferSource();
    src.buffer = this.noiseBuf;
    src.playbackRate.value = rand(1.15, 0.9);
    const f = c.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(freq, t);
    if (sweep) f.frequency.exponentialRampToValueAtTime(Math.max(80, freq * sweep), t + dur);
    f.Q.value = q;
    const env = c.createGain();
    env.gain.setValueAtTime(gain, t);
    env.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    src.connect(f).connect(env);

    const sp = this.spatial(pos, 55);
    this.connect(env, sp.gain, pan ?? sp.pan, verb);
    src.start(t, rand(1.2, 0));
    src.stop(t + dur + 0.01);
  }

  tone({ freq = 200, end = 60, dur = 0.25, gain = 0.3, type = 'sine', pos = null, verb = 0.2, pan = null }) {
    if (!this.ready) return;
    const c = this.ctx, t = c.currentTime;
    const o = c.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, end), t + dur);
    const env = c.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.exponentialRampToValueAtTime(gain, t + 0.006);
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(env);
    const sp = this.spatial(pos, 60);
    this.connect(env, sp.gain, pan ?? sp.pan, verb);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  // Layered rifle report: crack + body + low thump + tail.
  gunshot(profile = 'rifle', pos = null) {
    if (!this.ready) return;
    const near = this.spatial(pos, 45);
    const loud = profile === 'sniper' ? 1.2 : profile === 'lmg' ? 1.1 : profile === 'pistol' ? 0.6 : 0.9;
    this.burst({ dur: 0.09, freq: profile === 'sniper' ? 2600 : 3200, q: 0.6, gain: 0.55 * loud, pos, verb: 0.5, sweep: 0.15 });
    this.burst({ dur: 0.22, freq: 700, q: 0.9, gain: 0.5 * loud, pos, verb: 0.35, sweep: 0.3 });
    this.tone({ freq: profile === 'sniper' ? 120 : 160, end: 42, dur: 0.24, gain: 0.55 * loud, pos, verb: 0.25 });
    if (near.dist > 60) {
      this.burst({ dur: 0.9, freq: 520, q: 0.4, gain: 0.18, pos, verb: 0.9, sweep: 0.35 });
    }
  }

  suppressed(pos = null) {
    this.burst({ dur: 0.07, freq: 1400, q: 1.1, gain: 0.35, pos, verb: 0.2, sweep: 0.4 });
    this.burst({ dur: 0.12, freq: 420, q: 0.9, gain: 0.28, pos, verb: 0.2 });
  }

  explosion(pos = null) {
    if (!this.ready) return;
    this.burst({ dur: 1.1, freq: 420, q: 0.4, gain: 0.9, pos, verb: 0.9, sweep: 0.12 });
    this.burst({ dur: 0.35, freq: 2200, q: 0.5, gain: 0.5, pos, verb: 0.6, sweep: 0.1 });
    this.tone({ freq: 90, end: 28, dur: 0.9, gain: 0.85, pos, verb: 0.4, type: 'sine' });
  }

  footstep(surface = 'dirt', pos = null) {
    const f = surface === 'grass' ? 1500 : surface === 'metal' ? 2400 : 1100;
    this.burst({ dur: 0.09, freq: f, q: 0.7, gain: 0.16, pos, verb: 0.15, sweep: 0.5 });
    this.tone({ freq: 110, end: 55, dur: 0.07, gain: 0.1, pos, verb: 0 });
  }

  land(pos = null) {
    this.burst({ dur: 0.16, freq: 700, q: 0.7, gain: 0.3, pos, verb: 0.2, sweep: 0.4 });
  }

  click(pos = null) {
    this.burst({ dur: 0.035, freq: 2600, q: 2.0, gain: 0.2, pos, verb: 0.05 });
    this.burst({ dur: 0.05, freq: 900, q: 1.4, gain: 0.12, pos, verb: 0.05 });
  }

  hitmarker(head = false) {
    if (!this.ready) return;
    this.tone({ freq: head ? 1750 : 1120, end: head ? 1500 : 980, dur: 0.05, gain: 0.16, verb: 0 });
  }

  whizz(pos = null) {
    this.burst({ dur: 0.13, freq: 2200, q: 3.0, gain: 0.24, pos, verb: 0.05, sweep: 0.35, type: 'bandpass' });
  }

  heartbeat() {
    this.tone({ freq: 62, end: 40, dur: 0.16, gain: 0.24, verb: 0 });
    setTimeout(() => this.tone({ freq: 58, end: 38, dur: 0.2, gain: 0.18, verb: 0 }), 170);
  }

  capture(own = true) {
    const notes = own ? [523, 659, 784] : [392, 330, 262];
    notes.forEach((f, i) => setTimeout(() => this.tone({ freq: f, end: f, dur: 0.22, gain: 0.14, type: 'triangle', verb: 0.3 }), i * 110));
  }

  ui(kind = 'hover') {
    if (!this.ready) return;
    this.tone({ freq: kind === 'click' ? 420 : 620, end: kind === 'click' ? 300 : 560, dur: 0.06, gain: 0.09, type: 'triangle', verb: 0 });
  }
}
