type UiSound = 'click' | 'success' | 'rest' | 'warning';

let audioContext: AudioContext | null = null;

function contextForBrowser(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioContextCtor = window.AudioContext
    ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioContextCtor) return null;
  audioContext ??= new AudioContextCtor();
  if (audioContext.state === 'suspended') void audioContext.resume();
  return audioContext;
}

/** Tiny local-only cues. They are created only from a user action, so browsers do not block them. */
export function playUiSound(kind: UiSound): void {
  const context = contextForBrowser();
  if (!context) return;
  const settings: Record<UiSound, { frequency: number; duration: number; volume: number; type: OscillatorType }> = {
    click: { frequency: 520, duration: 0.035, volume: 0.018, type: 'sine' },
    success: { frequency: 660, duration: 0.09, volume: 0.028, type: 'sine' },
    rest: { frequency: 740, duration: 0.14, volume: 0.03, type: 'sine' },
    warning: { frequency: 220, duration: 0.12, volume: 0.024, type: 'triangle' },
  };
  const setting = settings[kind];
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  const start = context.currentTime;
  oscillator.type = setting.type;
  oscillator.frequency.setValueAtTime(setting.frequency, start);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(setting.volume, start + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + setting.duration);
  oscillator.connect(gain).connect(context.destination);
  oscillator.start(start);
  oscillator.stop(start + setting.duration + 0.01);
}
