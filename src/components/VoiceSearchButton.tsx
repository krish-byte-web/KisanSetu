import { useState } from 'react';
import { Mic, MicOff } from 'lucide-react';
import { useApp } from '../context/AppContext';

export function VoiceSearchButton({ onResult, className = '' }: { onResult: (text: string) => void; className?: string }) {
  const { lang, notify, t } = useApp();
  const [listening, setListening] = useState(false);

  const handleVoice = () => {
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SR) {
      notify('Voice search is not supported in this browser. Please type your crop name.', 'info');
      return;
    }
    const recognition = new SR();
    recognition.lang = lang === 'hi' ? 'hi-IN' : lang === 'mr' ? 'mr-IN' : 'en-IN';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
    setListening(true);
    recognition.onresult = (event: any) => {
      const transcript = event.results?.[0]?.[0]?.transcript || '';
      if (transcript) {
        onResult(transcript);
        notify(`Heard: "${transcript}"`, 'success');
      }
      setListening(false);
    };
    recognition.onerror = () => {
      setListening(false);
      notify('Could not capture voice. Check microphone permission or type directly.', 'error');
    };
    recognition.onend = () => setListening(false);
    recognition.start();
  };

  return (
    <button
      type="button"
      onClick={handleVoice}
      title={t('voiceSearch')}
      aria-label={t('voiceSearch')}
      className={`inline-flex items-center justify-center rounded-xl transition-colors cursor-pointer ${
        listening ? 'bg-red-600 text-white animate-pulse' : 'text-stone-500 hover:bg-emerald-50 hover:text-emerald-800'
      } ${className}`}
    >
      {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
    </button>
  );
}
