import callerScripts from "@/data/callerScripts.json";

export type AudioLang = "en" | "hi";

export type GameAudioEvent =
  | "start"
  | "claim_in"
  | "valid_win"
  | "bogey"
  | "fullhouse"
  | "tie_split"
  | "pause"
  | "gameover";

interface CallerScriptBook {
  numbers: Record<string, string>;
  events: Record<GameAudioEvent, string>;
}

const SCRIPTS: Record<AudioLang, CallerScriptBook> = callerScripts as Record<
  AudioLang,
  CallerScriptBook
>;

const SILENT_WAV_DATA_URI =
  "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA";

/**
 * Manages FullHouse caller audio (`public/audio/en/` & `public/audio/hi/`),
 * matching rhyme subtitles from `src/data/callerScripts.json`, persistent
 * unlocked HTMLAudioElement playback, live language/mute toggling, and
 * graceful Web Speech fallback if an MP3 fails to load.
 */
export class AudioManager {
  private lang: AudioLang = "hi";
  private muted = false;
  private unlocked = false;
  private audio: HTMLAudioElement | null = null;
  private audioCtx: AudioContext | null = null;
  private playToken = 0;

  getLanguage(): AudioLang {
    return this.lang;
  }

  setLanguage(lang: AudioLang): void {
    this.lang = lang;
  }

  isMuted(): boolean {
    return this.muted;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) {
      this.stop();
    }
  }

  isUnlocked(): boolean {
    return this.unlocked;
  }

  private getOrCreateAudio(): HTMLAudioElement | null {
    if (typeof window === "undefined" || typeof Audio === "undefined") {
      return null;
    }
    if (!this.audio) {
      this.audio = new Audio();
      this.audio.preload = "auto";
    }
    return this.audio;
  }

  /**
   * Unlocks Web Audio and the persistent HTMLAudioElement on user gesture
   * (required by mobile Safari and Chrome). Safe to call repeatedly and in SSR.
   */
  unlockAudio(): void {
    if (this.unlocked || typeof window === "undefined") {
      return;
    }

    try {
      const AudioCtx =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.audioCtx ??= new AudioCtx();
        if (this.audioCtx.state === "suspended") {
          void this.audioCtx.resume().catch(() => {});
        }
        const buffer = this.audioCtx.createBuffer(1, 1, 22050);
        const source = this.audioCtx.createBufferSource();
        source.buffer = buffer;
        source.connect(this.audioCtx.destination);
        source.start(0);
      }

      const el = this.getOrCreateAudio();
      if (el && el.paused && !el.src) {
        el.src = SILENT_WAV_DATA_URI;
        el.load();
        const p = el.play();
        if (p && typeof p.then === "function") {
          void p
            .then(() => {
              el.pause();
              try {
                el.currentTime = 0;
              } catch {
                // ignore
              }
            })
            .catch(() => {
              // ignore silent unlock rejection in headless/restricted environments
            });
        }
      }

      this.unlocked = true;
    } catch {
      // Ignore environments without Web Audio / HTMLAudio support
    }
  }

  getNumberScript(n: number, lang: AudioLang = this.lang): string {
    const line = SCRIPTS[lang].numbers[String(n)];
    if (line) return line;
    return lang === "en" ? `Number ${n}` : `Number ${n}!`;
  }

  getEventScript(event: GameAudioEvent, lang: AudioLang = this.lang): string {
    return SCRIPTS[lang].events[event] ?? "";
  }

  stop(): void {
    this.playToken++;
    if (this.audio) {
      try {
        this.audio.pause();
        this.audio.currentTime = 0;
      } catch {
        // Ignore cleanup errors
      }
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore synthesis cancel errors
      }
    }
  }

  async playNumber(n: number): Promise<void> {
    if (this.muted || typeof window === "undefined") return;
    const src = `/audio/${this.lang}/${n}.mp3`;
    const fallbackText = this.getNumberScript(n, this.lang);
    await this.playClipWithFallback(src, fallbackText);
  }

  async playEvent(event: GameAudioEvent): Promise<void> {
    if (this.muted || typeof window === "undefined") return;
    const src = `/audio/${this.lang}/${event}.mp3`;
    const fallbackText = this.getEventScript(event, this.lang);
    await this.playClipWithFallback(src, fallbackText);
  }

  private async playClipWithFallback(src: string, fallbackText: string): Promise<void> {
    const token = ++this.playToken;
    const el = this.getOrCreateAudio();

    if (!el) {
      this.speakFallback(fallbackText);
      return;
    }

    // Cleanly stop any currently playing clip on the persistent element
    try {
      el.pause();
      el.currentTime = 0;
    } catch {
      // Ignore if currentTime cannot be reset before media loads
    }

    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore synthesis cancel errors
      }
    }

    const onError = () => {
      if (token !== this.playToken || this.muted) return;
      console.error(`[AudioManager] Failed to load audio clip: ${src}`, el.error);
      this.speakFallback(fallbackText);
    };
    el.addEventListener("error", onError, { once: true });

    el.src = src;
    el.load();

    try {
      const playPromise = el.play();
      if (playPromise && typeof playPromise.then === "function") {
        await playPromise;
      }
      this.unlocked = true;
    } catch (err) {
      el.removeEventListener("error", onError);
      if (token !== this.playToken || this.muted) return;
      if (err instanceof DOMException && err.name === "AbortError") {
        return;
      }
      console.error(`[AudioManager] Playback failed for ${src}:`, err);
      this.speakFallback(fallbackText);
    }
  }

  private speakFallback(text: string): void {
    if (
      this.muted ||
      !text ||
      typeof window === "undefined" ||
      !("speechSynthesis" in window) ||
      typeof SpeechSynthesisUtterance === "undefined"
    ) {
      return;
    }

    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = "en-IN";
      utterance.rate = 1.06;
      window.speechSynthesis.speak(utterance);
    } catch {
      // Ignore if speechSynthesis is blocked
    }
  }
}

export const audioManager = new AudioManager();
