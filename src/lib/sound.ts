let context: AudioContext | null = null

/** A short wooden knock, made on the spot so there is no sound file to load. */
export function playMoveSound(kind: 'move' | 'capture' | 'end') {
  try {
    context ??= new AudioContext()
    if (context.state === 'suspended') void context.resume()
    const start = context.currentTime
    const knock = (at: number, pitch: number, volume: number) => {
      const tone = context!.createOscillator()
      const gain = context!.createGain()
      tone.type = 'triangle'
      tone.frequency.setValueAtTime(pitch, at)
      tone.frequency.exponentialRampToValueAtTime(pitch / 2.5, at + 0.06)
      gain.gain.setValueAtTime(volume, at)
      gain.gain.exponentialRampToValueAtTime(0.001, at + 0.09)
      tone.connect(gain).connect(context!.destination)
      tone.start(at)
      tone.stop(at + 0.1)
    }
    knock(start, kind === 'capture' ? 520 : 380, 0.25)
    if (kind === 'capture') knock(start + 0.045, 300, 0.2)
    if (kind === 'end') knock(start + 0.16, 240, 0.25)
  } catch {
    // Sound is optional.
  }
}
