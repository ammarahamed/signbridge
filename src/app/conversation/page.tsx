'use client';

import { useState, useRef, useEffect, useMemo } from 'react';
import { Mic, Square, Volume2 } from 'lucide-react';
import { translateToSigns } from '@/lib/signs/translate';
import { SpellPlayer } from '@/components/hand/SpellPlayer';

// Minimal typings for the Web Speech API (not in the standard DOM lib).
interface SpeechRecognitionAlternative { transcript: string }
interface SpeechRecognitionResult { 0: SpeechRecognitionAlternative; isFinal: boolean }
interface SpeechRecognitionEventLike { resultIndex: number; results: ArrayLike<SpeechRecognitionResult> }
interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start(): void;
  stop(): void;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  onend: (() => void) | null;
  onerror: ((e: { error: string }) => void) | null;
}
type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

// Hide macOS novelty/joke voices from the picker.
const NOVELTY = new Set([
  'Albert', 'Bad News', 'Bahh', 'Bells', 'Boing', 'Bubbles', 'Cellos', 'Good News',
  'Jester', 'Organ', 'Superstar', 'Trinoids', 'Whisper', 'Wobble', 'Zarvox', 'Junior',
  'Kathy', 'Princess', 'Deranged', 'Hysterical', 'Pipe Organ', 'Ralph', 'Fred',
]);

function rankVoice(v: SpeechSynthesisVoice): number {
  const n = v.name;
  if (n === 'Google US English') return 0;
  if (/google/i.test(n)) return 1;
  if (/natural|premium|enhanced|neural/i.test(n)) return 2;
  if (n === 'Samantha') return 3;
  if (!v.localService) return 4;
  return 5;
}

function englishVoices(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice[] {
  return voices
    .filter(v => v.lang?.toLowerCase().startsWith('en') && !NOVELTY.has(v.name))
    .sort((a, b) => rankVoice(a) - rankVoice(b) || a.name.localeCompare(b.name));
}

export default function ConversationPage() {
  const [log, setLog] = useState<{ who: 'heard' | 'said'; text: string }[]>([]);
  const [error, setError] = useState('');
  const [showHands, setShowHands] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  const [supported, setSupported] = useState(true);
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState('');
  const [signPhrase, setSignPhrase] = useState('');

  const [typed, setTyped] = useState('');
  const [speaking, setSpeaking] = useState(false);
  const [voiceList, setVoiceList] = useState<SpeechSynthesisVoice[]>([]);
  const [voiceName, setVoiceName] = useState('');

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const voicesRef = useRef<SpeechSynthesisVoice[]>([]);

  useEffect(() => {
    // Speech features are only known in the browser, after the pre-built page loads.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSupported(getRecognitionCtor() !== null);
    const synth = typeof window !== 'undefined' ? window.speechSynthesis : undefined;
    // Voices load asynchronously — grab them now and on the change event.
    const loadVoices = () => {
      if (!synth) return;
      voicesRef.current = synth.getVoices();
      const list = englishVoices(voicesRef.current);
      setVoiceList(list);
      setVoiceName(prev => {
        if (prev) return prev;
        const saved = typeof localStorage !== 'undefined' ? localStorage.getItem('sb-voice') : null;
        if (saved && list.some(v => v.name === saved)) return saved;
        return list[0]?.name ?? '';
      });
    };
    loadVoices();
    synth?.addEventListener?.('voiceschanged', loadVoices);
    return () => {
      recognitionRef.current?.stop();
      synth?.removeEventListener?.('voiceschanged', loadVoices);
      synth?.cancel();
    };
  }, []);

  const startListening = () => {
    const Ctor = getRecognitionCtor();
    if (!Ctor) return;
    const rec = new Ctor();
    rec.lang = 'en-US';
    rec.continuous = true;
    rec.interimResults = true;

    rec.onresult = (e) => {
      let interimChunk = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i];
        const text = res[0].transcript;
        if (res.isFinal) {
          const clean = text.trim();
          if (clean) {
            setLog(l => [...l, { who: 'heard', text: clean }]);
            setSignPhrase(clean);
          }
        } else {
          interimChunk += text;
        }
      }
      setInterim(interimChunk);
    };
    rec.onerror = (e) => {
      setListening(false);
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') setError('The microphone is blocked for this site. Allow it in your browser’s address bar, then try again.');
      else if (e.error === 'network') setError('Speech recognition needs an internet connection.');
      else if (e.error === 'audio-capture') setError('No microphone was found.');
    };
    rec.onend = () => {
      setListening(false);
      setInterim('');
    };

    recognitionRef.current = rec;
    setError('');
    rec.start();
    setListening(true);
  };

  const stopListening = () => {
    recognitionRef.current?.stop();
    setListening(false);
  };

  const speak = () => {
    const text = typed.trim();
    if (!text || typeof window === 'undefined') return;
    window.speechSynthesis.cancel();
    const utt = new SpeechSynthesisUtterance(text);
    utt.lang = 'en-US';
    // Prefer a natural-sounding voice over the robotic browser default.
    const voices = voicesRef.current.length ? voicesRef.current : window.speechSynthesis.getVoices();
    const voice =
      (voiceName && voices.find(v => v.name === voiceName)) ||
      voices.find(v => v.name === 'Google US English') ||
      voices.find(v => v.lang === 'en-US' && /google|natural|premium|enhanced|neural|aria|jenny|samantha/i.test(v.name)) ||
      voices.find(v => v.name === 'Samantha') ||
      voices.find(v => v.lang === 'en-US' && !v.localService) ||
      voices.find(v => v.lang?.startsWith('en')) ||
      null;
    if (voice) utt.voice = voice;
    utt.rate = 1;
    utt.pitch = 1;
    utt.onstart = () => setSpeaking(true);
    utt.onend = () => setSpeaking(false);
    utt.onerror = () => setSpeaking(false);
    window.speechSynthesis.speak(utt);
    setLog(l => [...l, { who: 'said', text }]);
    setTyped('');
  };

  useEffect(() => { end.current?.scrollIntoView({ block: 'nearest' }); }, [log, interim]);

  const phrase = useMemo(() => translateToSigns(signPhrase), [signPhrase]);

  return (
    <div className="wrap py-6 lg:py-10">
      <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Talk</h1>
      <p className="mt-3 max-w-2xl text-lg text-mute">Put this between you. One person speaks and it turns into text. The other types and it is read aloud.</p>

      <section aria-label="Conversation" className="panel mt-6 flex h-[38dvh] min-h-60 flex-col overflow-y-auto p-4 sm:p-6">
        {!log.length && !interim && <p className="m-auto max-w-sm text-center text-lg text-mute">{listening ? 'Listening. Start speaking.' : 'What you both say appears here, in large text.'}</p>}
        <ul className="mt-auto space-y-3" aria-live="polite">
          {log.map((m, i) => (
            <li key={i} className={`max-w-[88%] rounded-2xl px-4 py-3 text-2xl leading-snug sm:text-3xl ${m.who === 'heard' ? 'bg-panel-2' : 'ml-auto w-fit bg-stage text-stage-ink'}`}>
              <span className="block text-sm opacity-75">{m.who === 'heard' ? 'Spoken' : 'Typed'}</span>{m.text}
            </li>
          ))}
        </ul>
        {interim && <p className="mt-3 px-4 text-2xl text-mute sm:text-3xl">{interim}</p>}
        <div ref={end} />
      </section>

      <div className="mt-4 grid items-start gap-4 lg:grid-cols-2">
        <section className="panel p-4 sm:p-5">
          <h2 className="text-xl font-bold">Speak</h2>
          {supported ? (
            <>
              <button onClick={listening ? stopListening : startListening} className={`${listening ? 'btn bg-fix text-[#2a1002]' : 'btn-main'} mt-3 w-full text-lg`}>
                {listening ? <><Square className="h-5 w-5 fill-current" /> Stop listening</> : <><Mic className="h-5 w-5" /> Start listening</>}
              </button>
              {error && <p role="alert" className="mt-3 text-fix">{error}</p>}
              <p className="mt-3 text-sm text-mute">Your browser turns speech into text. Some browsers send the audio to their own speech service to do it.</p>
            </>
          ) : (
            <p className="mt-2 text-mute">This browser can’t turn speech into text. Chrome, Edge and Safari can.</p>
          )}
        </section>
        <section className="panel p-4 sm:p-5">
          <h2 className="text-xl font-bold"><label htmlFor="reply">Type</label></h2>
          <form onSubmit={e => { e.preventDefault(); speak(); }}>
            <textarea id="reply" rows={2} className="field mt-3 resize-none bg-ink" value={typed} onChange={e => setTyped(e.target.value)} placeholder="Write a reply"
              onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); speak(); } }} />
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button className="btn-main disabled:opacity-50" disabled={!typed.trim()}><Volume2 className="h-5 w-5" /> {speaking ? 'Speaking' : 'Say it aloud'}</button>
              {voiceList.length > 1 && (
                <select value={voiceName} aria-label="Voice" className="btn-quiet max-w-48 bg-ink font-normal"
                  onChange={e => { setVoiceName(e.target.value); try { localStorage.setItem('sb-voice', e.target.value); } catch {} }}>
                  {voiceList.map(v => <option key={v.voiceURI} value={v.name} className="bg-ink">{v.name}</option>)}
                </select>
              )}
            </div>
          </form>
        </section>
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        {phrase.steps.length > 0 && <button className="btn-quiet" aria-expanded={showHands} onClick={() => setShowHands(v => !v)}>{showHands ? 'Hide the hands' : 'Fingerspell the last thing spoken'}</button>}
        {log.length > 0 && <button className="btn-quiet" onClick={() => { setLog([]); setInterim(''); setSignPhrase(''); }}>Clear conversation</button>}
      </div>
      {showHands && phrase.steps.length > 0 && <div className="mt-4 max-w-2xl"><SpellPlayer key={signPhrase} translation={phrase} /></div>}
    </div>
  );
}
