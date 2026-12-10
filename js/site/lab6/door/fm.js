export function startHarbourFm(state) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    const ctx = new AC();
    ctx.resume().catch(() => stopHarbourFm(state));
    const now = ctx.currentTime;
    const master = ctx.createGain();
    master.gain.setValueAtTime(0, now);
    master.gain.linearRampToValueAtTime(0.22, now + 2.5);
    master.connect(ctx.destination);
    const delay = ctx.createDelay(1.5); delay.delayTime.value = 0.42;
    const feedback = ctx.createGain(); feedback.gain.value = 0.38;
    const tone = ctx.createBiquadFilter(); tone.type = 'lowpass'; tone.frequency.value = 2200;
    delay.connect(tone); tone.connect(feedback); feedback.connect(delay); tone.connect(master);
    const dry = ctx.createGain(); dry.gain.value = 0.8; dry.connect(master);
    const padFilter = ctx.createBiquadFilter(); padFilter.type = 'lowpass'; padFilter.frequency.value = 700;
    const padGain = ctx.createGain(); padGain.gain.value = 0.05;
    padFilter.connect(padGain); padGain.connect(master);
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.07;
    const lfoGain = ctx.createGain(); lfoGain.gain.value = 250;
    lfo.connect(lfoGain); lfoGain.connect(padFilter.frequency); lfo.start();
    const pads = [98, 146.83, 196, 220].map((f, i) => {
      const o = ctx.createOscillator(); o.type = i % 2 ? 'triangle' : 'sine';
      o.frequency.value = f; o.detune.value = (i - 1.5) * 4; o.connect(padFilter); o.start();
      return o;
    });
    const length = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    const rain = ctx.createBufferSource(); rain.buffer = buffer; rain.loop = true;
    const rainFilter = ctx.createBiquadFilter(); rainFilter.type = 'bandpass'; rainFilter.frequency.value = 1800; rainFilter.Q.value = 0.6;
    const rainGain = ctx.createGain(); rainGain.gain.value = 0.025;
    rain.connect(rainFilter); rainFilter.connect(rainGain); rainGain.connect(master); rain.start();
    const scale = [261.63, 293.66, 329.63, 392, 440];
    let step = 2; let octave = 1; let next = ctx.currentTime + 0.8;
    const pluck = (t, f, v) => {
      const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = f;
      const o2 = ctx.createOscillator(); o2.type = 'sine'; o2.frequency.value = f * 2;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(v, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 2.2);
      const g2 = ctx.createGain(); g2.gain.value = 0.25;
      o.connect(g); o2.connect(g2); g2.connect(g); g.connect(dry); g.connect(delay);
      o.start(t); o2.start(t); o.stop(t + 2.4); o2.stop(t + 2.4);
    };
    const moves = [-2, -1, -1, 1, 1, 2, 0];
    const gaps = [0.6, 0.9, 1.2, 1.8, 2.4];
    const tick = () => {
      while (next < ctx.currentTime + 0.6) {
        step += moves[Math.floor(Math.random() * moves.length)];
        if (step < 0) { step += 5; octave = Math.max(0, octave - 1); }
        if (step > 4) { step -= 5; octave = Math.min(1, octave + 1); }
        const f = scale[step] * (octave ? 1 : 0.5);
        pluck(next, f, 0.09 + Math.random() * 0.05);
        if (Math.random() < 0.25) pluck(next + 0.18, f * 1.5, 0.04);
        next += gaps[Math.floor(Math.random() * gaps.length)];
      }
    };
    tick();
    const timer = setInterval(tick, 200);
    state.fm = { ctx, master, timer };
    return true;
  }

export function stopHarbourFm(state) {
    const fm = state.fm;
    if (!fm) return;
    state.fm = null;
    clearInterval(fm.timer);
    void fm.ctx.close().catch(() => {});
  }
