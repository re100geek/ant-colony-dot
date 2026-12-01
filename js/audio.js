const volume = 0.25;
const repeatDelay = 0.08;
const chips={build:[330,495],upgrade:[262,392,523],alert:[370,220],combat:[210,132],hit:[150,96],paper:[510,440,510],coin:[650,890]};


export function createAudio() {
  let context;
  let master;
  let noise;
  let rain = null;
  let enabled = false;
  const played = new Map();

  function prepare() {
    const Audio = globalThis.AudioContext ?? globalThis.webkitAudioContext;
    if (!Audio) return false;
    context = new Audio();
    master = context.createGain();
    master.gain.value = 0;
    master.connect(context.destination);
    noise = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
    const samples = noise.getChannelData(0);
    let pink = 0;
    for (let i = 0; i < samples.length; i++) {
      pink = 0.94 * pink + 0.06 * (Math.random() * 2 - 1);
      samples[i] = pink * 2.5;
    }
    return true;
  }

  function setRain(active) {
    if (rain && (!active || !enabled)) {
      rain.stop();
      rain = null;
    }
    if (!active || !enabled || rain || context?.state !== 'running') return;
    const gain = context.createGain();
    gain.gain.value = 0.035;
    gain.connect(master);
    rain = context.createBufferSource();
    rain.buffer = noise;
    rain.loop = true;
    rain.connect(gain);
    rain.onended = () => gain.disconnect();
    rain.start();
  }

  async function setEnabled(value) {
    enabled = value;
    if (!value) {
      if (master) master.gain.value = 0;
      setRain(false);
      return true;
    }
    try {
      if (!context && !prepare()) throw Error('audio');
      await context.resume();
      master.gain.value = enabled ? volume : 0;
      return true;
    } catch {
      enabled = false;
      return false;
    }
  }

  function envelope(source, at, duration, amplitude) {
    const gain = context.createGain();
    gain.gain.setValueAtTime(amplitude, at);
    gain.gain.exponentialRampToValueAtTime(0.001, at + duration);
    source.connect(gain);
    gain.connect(master);
    source.onended = () => gain.disconnect();
  }

  function tone(frequency, at, duration, amplitude, type='triangle') {
    const oscillator = context.createOscillator();
    oscillator.frequency.value = frequency;
    oscillator.type=type;
    envelope(oscillator, at, duration, amplitude);
    oscillator.start(at);
    oscillator.stop(at + duration);
  }

  function emit(name) {
    if (!enabled || context?.state !== 'running') return;
    const at = context.currentTime;
    if (at - (played.get(name) ?? -1) < repeatDelay) return;
    played.set(name, at);
    if (name === 'dig') {
      const source = context.createBufferSource();
      source.buffer = noise;
      const filter = context.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 440;
      source.connect(filter);
      envelope(filter, at, 0.040, 0.18);
      source.onended = () => filter.onended();
      source.start(at);
      source.stop(at + 0.040);
    }
    if(chips[name]) {
      const wave=['alert','combat','hit'].includes(name)?'square':'triangle';
      chips[name].forEach((f,i)=>tone(f,at+i*0.011,0.010,0.09,wave));
    }
    if (name === 'hit') {
      const crack = context.createBufferSource();
      crack.buffer = noise;
      const filter = context.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 900;
      crack.connect(filter);
      envelope(filter, at, 0.05, 0.16);
      crack.start(at);
      crack.stop(at + 0.05);
    }
    if (name === 'step') tone(135, at, 0.025, 0.014);
    if (name === 'hatch') tone(495, at, 0.13, 0.085);
    if (name === 'food') {
      tone(360, at, 0.13, 0.09);
      tone(480, at + 0.065, 0.15, 0.07);
    }
  }

  return { setEnabled, setRain, emit };
}
