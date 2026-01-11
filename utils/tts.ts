
/**
 * Global reference to the current utterance to prevent it from being garbage collected.
 */
let currentUtterance: SpeechSynthesisUtterance | null = null;

/**
 * Uses the browser's SpeechSynthesis API to speak a given text aloud.
 */
export const speak = (text: string, lang: string, onEnd?: () => void): void => {
  if (!('speechSynthesis' in window)) {
    console.warn('Text-to-speech is not supported.');
    if (onEnd) onEnd();
    return;
  }

  // Cancel any existing speech to prevent overlapping and hardware locks
  window.speechSynthesis.cancel();

  const doSpeak = () => {
    const cleanText = text
      .replace(/[\u1F600-\u1F64F]|[\u2700-\u27BF]|[\u1F300-\u1F5FF]|[\u1F680-\u1F6FF]|[\u2600-\u26FF]/g, "")
      .replace(/\*\*(.*?)\*\*/g, "$1")
      .replace(/###/g, "")
      .replace(/\n/g, ". ");

    currentUtterance = new SpeechSynthesisUtterance(cleanText);
    currentUtterance.lang = lang;
    currentUtterance.rate = 1.0;
    currentUtterance.pitch = 1.0;
    currentUtterance.volume = 1.0;
    
    currentUtterance.onend = () => {
      currentUtterance = null;
      if (onEnd) onEnd();
    };

    currentUtterance.onerror = (e) => {
      console.error("TTS Utterance Error:", e);
      currentUtterance = null;
      if (onEnd) onEnd();
    };

    window.speechSynthesis.speak(currentUtterance);
    
    // Chrome/Safari Fix: Sometimes speech gets stuck. This "pokes" the engine.
    if (window.speechSynthesis.paused) {
        window.speechSynthesis.resume();
    }
  };

  // Ensure voices are loaded before speaking
  if (window.speechSynthesis.getVoices().length === 0) {
    window.speechSynthesis.addEventListener('voiceschanged', () => doSpeak(), { once: true });
  } else {
    // Small delay to ensure hardware is ready after .cancel()
    setTimeout(doSpeak, 100);
  }
};

export const stopSpeaking = (): void => {
    if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
        currentUtterance = null;
    }
};
