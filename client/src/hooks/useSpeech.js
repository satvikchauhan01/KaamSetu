import { useCallback, useEffect, useRef, useState } from 'react';
import { tk } from '../lib/i18nText.js';

// Voice input through the browser's Web Speech API (paper VI-C). Nothing is
// recorded by KaamSetu: the browser turns speech into text, and only that text is
// sent, exactly like typed text. Chrome and Edge support it; elsewhere the mic
// button simply does not appear.
const Recognition = typeof window !== 'undefined' ? (window.SpeechRecognition || window.webkitSpeechRecognition) : null;

export function useSpeech({ lang = 'en-IN', onText }) {
  const [listening, setListening] = useState(false);
  const [error, setError] = useState(null);
  const rec = useRef(null);
  const onTextRef = useRef(onText);
  onTextRef.current = onText;

  useEffect(() => () => rec.current?.abort(), []);

  const start = useCallback(() => {
    if (!Recognition) return;
    rec.current?.abort();
    const r = new Recognition();
    r.lang = lang;
    r.interimResults = true;
    r.maxAlternatives = 1;
    r.onresult = (e) => {
      const text = Array.from(e.results).map((res) => res[0].transcript).join(' ');
      onTextRef.current(text, e.results[e.results.length - 1].isFinal);
    };
    r.onerror = (e) => {
      setError(e.error === 'not-allowed' ? tk('Microphone permission was denied.') : e.error === 'no-speech' ? tk('No speech was heard. Try again.') : tk('Voice input stopped.'));
      setListening(false);
    };
    r.onend = () => setListening(false);
    setError(null);
    setListening(true);
    rec.current = r;
    r.start();
  }, [lang]);

  const stop = useCallback(() => rec.current?.stop(), []);

  return { supported: Boolean(Recognition), listening, error, start, stop };
}
