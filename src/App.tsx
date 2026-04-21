/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Monitor, 
  StopCircle, 
  Mic, 
  MicOff, 
  Volume2, 
  VolumeX, 
  Languages,
  ArrowRight,
  Loader2,
  Sparkles
} from 'lucide-react';
import { useScreenCapture } from './hooks/useScreenCapture';

// --- Types ---
interface Message {
  role: 'user' | 'assistant';
  content: string;
}

const BACKEND_URL = `http://${window.location.hostname}:8000`;

export default function App() {
  const { stream, startCapture, stopCapture, captureFrame } = useScreenCapture();
  
  const [messages, setMessages] = useState<Message[]>([]);
  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [autoExplain, setAutoExplain] = useState(false);
  const [language, setLanguage] = useState('en-US');
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);

  const recognitionRef = useRef<any>(null);
  const chatContainerRef = useRef<HTMLDivElement>(null);
  const autoExplainTimerRef = useRef<NodeJS.Timeout | null>(null);

  // --- Scroll to bottom ---
  useEffect(() => {
    if (chatContainerRef.current) {
      chatContainerRef.current.scrollTop = chatContainerRef.current.scrollHeight;
    }
  }, [messages]);

  // --- Speech Recognition Setup ---
  useEffect(() => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (SpeechRecognition) {
      recognitionRef.current = new SpeechRecognition();
      recognitionRef.current.continuous = false;
      recognitionRef.current.interimResults = false;
      recognitionRef.current.lang = language;

      recognitionRef.current.onresult = (event: any) => {
        const transcript = event.results[0][0].transcript;
        handleUserMessage(transcript);
      };

      recognitionRef.current.onend = () => {
        setIsListening(false);
      };
    }
  }, [language]);

  const toggleListening = () => {
    if (isListening) {
      recognitionRef.current?.stop();
    } else {
      window.speechSynthesis.cancel(); // Stop talking when user starts talking
      setIsSpeaking(false);
      recognitionRef.current?.start();
      setIsListening(true);
    }
  };

  useEffect(() => {
    const loadVoices = () => {
      const availableVoices = window.speechSynthesis.getVoices();
      setVoices(availableVoices);
    };

    if (window.speechSynthesis.onvoiceschanged !== undefined) {
      window.speechSynthesis.onvoiceschanged = loadVoices;
    }
    loadVoices();
  }, []);

  // --- Speech Synthesis ---
  const speak = (text: string) => {
    if (!window.speechSynthesis) return;

    window.speechSynthesis.cancel();

    const utterance = new SpeechSynthesisUtterance(text);

    // Keep your existing language toggle (English / Hindi)
    utterance.lang = language;

    const currentVoices =
      voices.length > 0
        ? voices
        : window.speechSynthesis.getVoices();

    let selectedVoice: SpeechSynthesisVoice | undefined;

    // 1. Try Indian female voice (Hindi)
    selectedVoice = currentVoices.find(v =>
      v.lang === "hi-IN" &&
      (
        v.name.includes("Google") ||
        v.name.includes("Kalpana") ||
        v.name.includes("Swara") ||
        v.name.includes("Heera")
      )
    );

    // 2. Try English female voice
    if (!selectedVoice) {
      selectedVoice = currentVoices.find(v => {
        const name = v.name.toLowerCase();
        return (
          v.lang.startsWith("en") &&
          (
            name.includes("female") ||
            name.includes("zira") ||
            name.includes("samantha") ||
            name.includes("victoria") ||
            name.includes("karen") ||
            name.includes("google uk english female")
          )
        );
      });
    }

    // 3. Fallback -> any voice of selected language
    if (!selectedVoice) {
      selectedVoice = currentVoices.find(v =>
        v.lang.startsWith(language.split("-")[0])
      );
    }

    // Apply selected voice
    if (selectedVoice) {
      utterance.voice = selectedVoice;
    }

    utterance.onstart = () => setIsSpeaking(true);
    utterance.onend = () => setIsSpeaking(false);
    window.speechSynthesis.speak(utterance);
  };

  // --- LLM Processing (via FastAPI backend) ---
  const handleUserMessage = async (text: string) => {
    if (!text.trim() || isProcessing) return;

    setMessages(prev => [...prev, { role: 'user', content: text }]);
    await generateAIResponse(text);
  };

  const generateAIResponse = async (prompt?: string) => {
    if (isProcessing) return;
    setIsProcessing(true);

    try {
      const frameBase64 = captureFrame();
      const response = await fetch(`${BACKEND_URL}/api/analyze`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          prompt: prompt || 'Explain what you see on my screen right now in a concise way.',
          language,
          image_base64: frameBase64 || null,
        }),
      });

      if (!response.ok) {
        throw new Error(`Backend request failed with status ${response.status}`);
      }

      const data = await response.json();
      const fullContent = data?.response || 'I could not generate a response right now.';
      setMessages(prev => [...prev, { role: 'assistant', content: fullContent }]);
      speak(fullContent);
    } catch (err) {
      console.error("Backend LLM Error:", err);
      setMessages(prev => [...prev, { role: 'assistant', content: "Sorry, I encountered an error analyzing your screen." }]);
    } finally {
      setIsProcessing(false);
    }
  };

  // --- Auto Explain Loop ---
  useEffect(() => {
    if (autoExplain && stream && !isProcessing) {
      autoExplainTimerRef.current = setInterval(() => {
        if (!isProcessing && !isListening && !isSpeaking) {
          generateAIResponse();
        }
      }, 15000); // Check every 15 seconds if auto-explain is on
    } else {
      if (autoExplainTimerRef.current) clearInterval(autoExplainTimerRef.current);
    }
    return () => {
      if (autoExplainTimerRef.current) clearInterval(autoExplainTimerRef.current);
    };
  }, [autoExplain, stream, isProcessing, isListening, isSpeaking]);

  return (
    <div className="min-h-screen bg-bg-deep text-text-primary font-sans selection:bg-accent-cyan/30">
      <div className="relative z-10 max-w-7xl mx-auto px-6 py-6 h-screen flex flex-col">
        {/* Header */}
        <header className="flex items-center justify-between h-16 border-b border-glass-border backdrop-blur-md px-4 mb-6 rounded-2xl glass">
          <div className="flex items-center space-x-3">
            <div className="w-8 h-8 rounded-lg btn-gradient flex items-center justify-center">
              <Sparkles className="w-5 h-5 text-white" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-white">VisionAI <span className="text-accent-cyan">Live</span></h1>
            </div>
          </div>

          <div className="flex items-center space-x-4">
            <div className="hidden md:flex items-center space-x-2 px-3 py-1.5 rounded-full bg-accent-cyan/10 border border-accent-cyan/30 text-accent-cyan text-xs font-semibold">
              <div className="w-1.5 h-1.5 bg-accent-cyan rounded-full animate-pulse" />
              <span>Live Analysis • Low Latency</span>
            </div>

            <button 
              onClick={() => setLanguage(l => l === 'en-US' ? 'hi-IN' : 'en-US')}
              className="flex items-center space-x-2 px-3 py-1.5 rounded-lg glass border border-glass-border hover:bg-white/10 transition-colors text-text-secondary"
            >
              <Languages className="w-4 h-4 text-accent-cyan" />
              <span className="text-xs font-medium uppercase">{language === 'en-US' ? 'English' : 'Hindi'}</span>
            </button>
            
            {!stream ? (
              <button 
                onClick={startCapture}
                className="flex items-center space-x-2 px-5 py-2 rounded-lg btn-gradient hover:opacity-90 transition-all shadow-lg shadow-accent-cyan/10 hover:scale-105 active:scale-95"
              >
                <Monitor className="w-4 h-4" />
                <span className="text-sm">Share Screen</span>
              </button>
            ) : (
              <button 
                onClick={stopCapture}
                className="flex items-center space-x-2 px-5 py-2 rounded-lg glass border border-glass-border hover:bg-red-500/10 text-white font-semibold transition-all"
              >
                <StopCircle className="w-4 h-4 text-red-500" />
                <span className="text-sm">Stop Sharing</span>
              </button>
            )}
          </div>
        </header>

        {/* Main Content */}
        <div className="flex-1 grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-6 overflow-hidden mb-6">
          
          {/* Left Side: Visual Preview & Controls */}
          <div className="flex flex-col space-y-6 overflow-hidden pr-1">
            <div className="flex-1 glass-card overflow-hidden relative group">
              {!stream ? (
                <div className="h-full flex flex-col items-center justify-center p-12 text-center">
                  <div className="w-16 h-16 rounded-2xl bg-white/5 flex items-center justify-center mb-6 border border-glass-border">
                    <Monitor className="w-8 h-8 text-text-secondary" />
                  </div>
                  <h2 className="text-xl font-semibold mb-2">Visual Assistant Ready</h2>
                  <p className="text-text-secondary text-sm max-w-sm mb-4">Share your screen to begin. I'll analyze every detail in real-time.</p>
                  
                  <div className="bg-accent-cyan/10 border border-accent-cyan/20 p-4 rounded-xl mb-8 max-w-sm text-center">
                    <p className="text-[10px] text-accent-cyan font-bold uppercase tracking-wider mb-2 flex items-center justify-center gap-1">
                      <Sparkles className="w-3 h-3" /> Troubleshooting
                    </p>
                    <p className="text-[11px] text-text-secondary leading-relaxed">
                      If sharing fails, click <span className="text-white font-bold">\"Open in New Tab\"</span> at the top right of the preview header to bypass frame restrictions.
                    </p>
                  </div>

                  <button 
                    onClick={startCapture}
                    className="px-8 py-3 rounded-xl btn-gradient text-white font-bold transition-all"
                  >
                    Start Capture
                  </button>
                </div>
              ) : (
                <>
                  <div className="absolute top-0 left-0 right-0 p-3 bg-black/40 border-b border-glass-border backdrop-blur-md z-20 flex justify-between items-center text-[11px] text-text-secondary uppercase tracking-widest px-4 font-mono">
                    <span>Active Session</span>
                    <span className="text-accent-cyan">Scanning Surface...</span>
                  </div>
                  <video 
                    autoPlay 
                    playsInline 
                    className="w-full h-full object-contain"
                    ref={(el) => { if (el) el.srcObject = stream; }}
                  />
                  
                  {isProcessing && (
                    <div className="absolute inset-0 bg-black/20 backdrop-blur-[1px] flex items-center justify-center z-30">
                      <div className="px-6 py-3 rounded-2xl glass border border-accent-cyan/30 flex items-center space-x-3 shadow-2xl">
                        <Loader2 className="w-5 h-5 animate-spin text-accent-cyan" />
                        <span className="text-sm font-semibold tracking-wide">Analyzing...</span>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>

            <div className="grid grid-cols-[1fr_auto] gap-4">
               <button 
                onClick={() => setAutoExplain(!autoExplain)}
                disabled={!stream}
                className={`p-4 rounded-xl border transition-all flex items-center justify-center space-x-3 ${
                  autoExplain 
                  ? 'bg-accent-cyan/10 border-accent-cyan/40 text-accent-cyan shadow-[0_0_15px_rgba(0,242,255,0.1)]' 
                  : 'glass border-glass-border text-text-secondary hover:bg-white/5'
                }`}
              >
                <div className={`w-1.5 h-1.5 rounded-full ${autoExplain ? 'bg-accent-cyan animate-pulse' : 'bg-white/20'}`} />
                <span className="text-sm font-bold tracking-tight uppercase">{autoExplain ? 'Auto-Explaining active' : 'Turn on Auto-Explain'}</span>
              </button>
              
              <button 
                onClick={() => generateAIResponse()}
                disabled={!stream || isProcessing}
                className="w-14 h-14 rounded-xl btn-gradient flex items-center justify-center hover:scale-105 active:scale-95 disabled:opacity-50 transition-all shadow-lg"
              >
                <ArrowRight className="w-6 h-6" />
              </button>
            </div>
          </div>

          {/* Right Side: Chat & Voice */}
          <div className="flex flex-col h-full space-y-4 overflow-hidden">
            <div className="glass-card flex flex-col items-start px-5 py-4 border-b-0 rounded-b-none">
              <h3 className="text-sm font-bold uppercase tracking-[0.2em] text-accent-cyan">Assistant</h3>
              <p className="text-[10px] text-text-secondary">Contexual Real-time Vision</p>
            </div>
            
            <div 
              ref={chatContainerRef}
              className="flex-1 glass border-glass-border p-4 overflow-y-auto space-y-4 scrollbar-hide border-t-0"
            >
              {messages.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center space-y-4 opacity-20">
                  <Mic className="w-8 h-8" />
                  <p className="text-xs uppercase tracking-widest font-mono">Standby</p>
                </div>
              ) : (
                <AnimatePresence initial={false}>
                  {messages.map((m, i) => (
                    <motion.div 
                      key={i}
                      initial={{ opacity: 0, x: m.role === 'user' ? 20 : -20 }}
                      animate={{ opacity: 1, x: 0 }}
                      className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
                    >
                      <div className={`max-w-[90%] p-3.5 rounded-xl border text-sm leading-relaxed ${
                        m.role === 'user' 
                        ? 'bg-white/5 border-glass-border text-text-primary' 
                        : 'bg-accent-cyan/5 border-accent-cyan/20 text-text-primary border-l-2 border-l-accent-cyan'
                      }`}>
                        {m.content || "..."}
                      </div>
                    </motion.div>
                  ))}
                </AnimatePresence>
              )}
            </div>

            {/* Interaction Area */}
            <div className="glass-card p-5 !rounded-t-none border-t-0">
              <div className="flex flex-col items-center space-y-6">
                
                {/* Voice Meter */}
                <div className="h-10 border-x border-white/5 px-8 flex items-center justify-center gap-1">
                  {(isListening || isSpeaking) ? (
                    [0.4, 1.2, 0.8, 1.8, 1.0, 1.4, 0.6, 1.1].map((h, i) => (
                      <motion.div 
                        key={i}
                        animate={{ height: (isSpeaking ? h * 20 : h * 12) + (Math.random() * 5) }}
                        transition={{ repeat: Infinity, duration: 0.4, ease: "easeInOut" }}
                        className={`w-1 rounded-full ${isSpeaking ? 'bg-accent-purple' : 'bg-accent-cyan'}`}
                      />
                    ))
                  ) : (
                    <div className="text-[10px] font-mono text-text-secondary uppercase tracking-[0.25em]">
                      Awaiting Input
                    </div>
                  )}
                </div>

                <div className="flex items-center space-x-3 w-full">
                  <button 
                    onClick={() => {
                      window.speechSynthesis.cancel();
                      setIsSpeaking(false);
                    }}
                    className={`p-3 rounded-xl transition-all border ${
                      isSpeaking ? 'bg-accent-cyan/20 border-accent-cyan text-accent-cyan' : 'glass border-glass-border text-text-secondary'
                    }`}
                  >
                    {isSpeaking ? <Volume2 className="w-5 h-5" /> : <VolumeX className="w-5 h-5" />}
                  </button>

                  <button 
                    onClick={toggleListening}
                    disabled={!stream || isProcessing}
                    className={`flex-1 py-4 px-6 rounded-xl flex items-center justify-center space-x-3 transition-all transform active:scale-95 shadow-xl ${
                      isListening 
                      ? 'bg-red-500 text-white animate-pulse' 
                      : 'btn-gradient shadow-accent-cyan/5'
                    } disabled:opacity-20`}
                  >
                    {isListening ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
                    <span className="font-bold tracking-tight uppercase text-sm">{isListening ? 'Listening' : 'Ask Question'}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Info Strip */}
        <div className="flex items-center justify-between px-6 py-3 glass border border-glass-border rounded-xl text-[10px] text-text-secondary uppercase tracking-[0.2em] font-mono">
          <span>Performance: Core v2.4</span>
          <div className="flex items-center space-x-4">
            <span>Edge Nodes</span>
            <div className="w-1 h-1 bg-accent-cyan rounded-full" />
            <span>Target: &lt; 3s</span>
          </div>
        </div>
      </div>
    </div>
  );
}
