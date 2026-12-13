let context: AudioContext | undefined;

const tones = {
  pick: [490],
  correct: [659, 988],
  wrong: [294, 196],
};

export function play(cue: keyof typeof tones, volume: number) {
  if (!volume || !window.AudioContext) return;
  try {
    const audio = context ??= new AudioContext();
    if (audio.state === 'suspended') void audio.resume().catch(() => {});
    tones[cue].forEach((frequency, index) => {
      const start = audio.currentTime + index * 0.095;
      const end = start + (cue === 'pick' ? 0.08 : 0.23);
      const note = audio.createOscillator();
      const gain = audio.createGain();
      note.frequency.value = frequency;
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(volume * 0.002, start + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, end);
      note.connect(gain).connect(audio.destination);
      note.start(start);
      note.stop(end);
    });
  } catch {
    context = undefined;
  }
}
