// Wind, water, rumble and fire, all shaped from one loop of noise.
export const createSound = () => {
  let audio = null;
  let layers = null;

  const start = () => {
    audio = new AudioContext();
    const buffer = audio.createBuffer(1, audio.sampleRate * 4, audio.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const master = audio.createGain();
    master.gain.value = 0.5;
    master.connect(audio.destination);
    const layer = (type, frequency, q, rate) => {
      const source = new AudioBufferSourceNode(audio, { buffer, loop: true, playbackRate: rate });
      const filter = new BiquadFilterNode(audio, { type, frequency, Q: q });
      const gain = new GainNode(audio, { gain: 0 });
      source.connect(filter).connect(gain).connect(master);
      source.start();
      return { filter, gain };
    };
    layers = {
      wind: layer('bandpass', 420, 0.8, 0.7),
      water: layer('lowpass', 700, 0.3, 1),
      rumble: layer('lowpass', 70, 1.2, 0.5),
      rush: layer('bandpass', 900, 2.5, 1.3),
    };
  };

  const toggle = async (on) => {
    if (on && !audio) start();
    if (audio) await (on ? audio.resume() : audio.suspend());
  };

  const update = (scene, { time, rush, space }) => {
    if (!audio || audio.state !== 'running') return;
    const set = (param, value) => param.setTargetAtTime(value, audio.currentTime, 0.15);
    const ground = 1 - space;
    const swell = 0.6 + 0.4 * Math.sin(time * 0.6);
    set(layers.wind.gain.gain, ground * (0.05 + 0.12 * Math.max(scene.dune, scene.ice, 1 - scene.sea)));
    set(layers.water.gain.gain, ground * Math.min(1, scene.sea) * (1 - scene.lava) * 0.2 * swell);
    set(layers.rumble.gain.gain, ground * Math.min(1, scene.lava + scene.shake + scene.ejecta * 0.7) * 1.3 + space * 0.12);
    set(layers.rush.gain.gain, rush * 0.22);
    set(layers.rush.filter.frequency, 400 + rush * 1500);
  };

  return { toggle, update };
};
