import React, { createContext, useContext, useRef, useState, useCallback } from 'react';
import { GoogleGenAI, Modality, Type } from '@google/genai';
import { useLanguage } from './LanguageContext';
import { createPcmBlob, decodeBase64, decodeAudioData } from '../utils/audio-processor';
import type { View } from '../types';

interface LiveAudioContextType {
  isLiveActive: boolean;
  isConnecting: boolean;
  startLiveSession: (instructionOverride?: any) => Promise<void>;
  stopLiveSession: () => void;
  sendVideoFrame: (base64: string) => void;
  audioLevel: number;
  inputTranscription: string;
  outputTranscription: string;
}

const LiveAudioContext = createContext<LiveAudioContextType | undefined>(undefined);

const VALID_VIEWS: View[] = [
    'dashboard', 'ai-assistant', 'telemedicine', 'forum', 'wearables', 'price-comparison', 
    'mental-health', 'health-plan', 'predictive-analytics', 'genomic-analysis', 'ai-insights', 
    'favorites', 'cart', 'resource-finder', 'symptom-checker', 'appointment-prep', 
    'health-records', 'emergency-mode', 'medication-reminders', 'profile', 'asha-connect', 
    'medical-camps', 'family-hub', 'health-schemes', 'quick-communicate', 'vitals', 
    'medicine-identifier', 'inclusive-bridge'
];

const VIEW_MAP: Record<string, View> = {
    'home': 'dashboard', 'start': 'dashboard', 'main': 'dashboard', 'dashboard': 'dashboard',
    'heart rate': 'vitals', 'blood pressure': 'vitals', 'vitals': 'vitals', 'monitor': 'vitals',
    'symptoms': 'ai-assistant', 'check symptoms': 'ai-assistant', 'diagnose': 'ai-assistant',
    'medicine': 'price-comparison', 'pharmacy': 'price-comparison', 'buy': 'price-comparison',
    'checkout': 'cart', 'basket': 'cart', 'shopping cart': 'cart', 'cart': 'cart',
    'reports': 'health-records', 'records': 'health-records',
    'bridge': 'inclusive-bridge', 'sign language': 'inclusive-bridge',
    'camera': 'medicine-identifier', 'identify medicine': 'medicine-identifier'
};

interface VoiceActions {
    onNavigate: (view: View) => void;
    onAddToCart: (name: string, qty: number) => void;
    onAddReminder: (name: string, time: string, dosage: string) => void;
    onTriggerEmergency: () => void;
}

export const LiveAudioProvider: React.FC<{ children: React.ReactNode; actions: VoiceActions }> = ({ children, actions }) => {
  const [isLiveActive, setIsLiveActive] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const [audioLevel, setAudioLevel] = useState(0);
  const [inputTranscription, setInputTranscription] = useState('');
  const [outputTranscription, setOutputTranscription] = useState('');
  
  const { language } = useLanguage();
  
  const audioContextRef = useRef<{ input: AudioContext; output: AudioContext } | null>(null);
  const nextStartTimeRef = useRef(0);
  const sourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const scriptProcessorRef = useRef<ScriptProcessorNode | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const sessionRef = useRef<any>(null);

  const stopLiveSession = useCallback(() => {
    if (sessionRef.current) {
        try { sessionRef.current.close(); } catch (e) {}
        sessionRef.current = null;
    }
    if (scriptProcessorRef.current) {
        scriptProcessorRef.current.disconnect();
        scriptProcessorRef.current = null;
    }
    if (streamRef.current) {
        streamRef.current.getTracks().forEach(track => track.stop());
        streamRef.current = null;
    }
    sourcesRef.current.forEach(s => { try { s.stop(); } catch (e) {} });
    sourcesRef.current.clear();
    setIsLiveActive(false);
    setIsConnecting(false);
    setAudioLevel(0);
    setInputTranscription('');
    setOutputTranscription('');
    nextStartTimeRef.current = 0;
  }, []);

  const startLiveSession = useCallback(async (instructionOverride?: any) => {
    if (isLiveActive || isConnecting) return;
    
    // Check for API Key first to prevent flashing
    if (!process.env.API_KEY) {
        console.error("Gemini API Key is missing. Check your environment variables.");
        alert("API Link Failure: Key not found on localhost.");
        return;
    }

    setIsConnecting(true);
    const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

    if (!audioContextRef.current) {
        audioContextRef.current = {
            input: new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 16000 }),
            output: new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 }),
        };
    }

    const { input, output } = audioContextRef.current;
    await input.resume();
    await output.resume();

    const systemInstruction = typeof instructionOverride === 'string' ? instructionOverride : `You are the empathetic AllWays Care medical assistant. Help with navigation and health queries. Language: ${language}.`;

    try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        streamRef.current = stream;
        
        const sessionPromise = ai.live.connect({
            model: 'gemini-2.5-flash-native-audio-preview-12-2025',
            config: {
                responseModalities: [Modality.AUDIO],
                speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Zephyr' } } },
                systemInstruction,
                outputAudioTranscription: {},
                inputAudioTranscription: {},
                tools: [{ 
                    functionDeclarations: [
                        { 
                            name: 'navigate_to_page', 
                            description: 'Navigates the user to a specific health dashboard or tool.',
                            parameters: { 
                                type: Type.OBJECT, 
                                properties: { view: { type: Type.STRING } }, 
                                required: ['view'] 
                            } 
                        }
                    ] 
                }]
            },
            callbacks: {
                onopen: () => {
                    setIsLiveActive(true);
                    setIsConnecting(false);
                    const source = input.createMediaStreamSource(stream);
                    const scriptProcessor = input.createScriptProcessor(4096, 1, 1);
                    scriptProcessorRef.current = scriptProcessor;
                    scriptProcessor.onaudioprocess = (e) => {
                        const inputData = e.inputBuffer.getChannelData(0);
                        let sum = 0;
                        for(let i=0; i<inputData.length; i++) sum += inputData[i] * inputData[i];
                        setAudioLevel(Math.sqrt(sum / inputData.length));
                        const pcmBlob = createPcmBlob(inputData);
                        // Solely rely on sessionPromise resolution
                        sessionPromise.then(session => { if (session) session.sendRealtimeInput({ media: pcmBlob }); });
                    };
                    source.connect(scriptProcessor);
                    scriptProcessor.connect(input.destination);
                },
                onmessage: async (msg: any) => {
                    if (msg.serverContent?.inputTranscription) setInputTranscription(msg.serverContent.inputTranscription.text);
                    if (msg.serverContent?.outputTranscription) setOutputTranscription(msg.serverContent.outputTranscription.text);
                    
                    if (msg.toolCall) {
                        for (const fc of msg.toolCall.functionCalls) {
                            if (fc.name === 'navigate_to_page') {
                                const val = fc.args.view?.toLowerCase().trim() || 'dashboard';
                                const target = VIEW_MAP[val] || (VALID_VIEWS.includes(val as View) ? val as View : 'dashboard');
                                actions.onNavigate(target);
                                sessionPromise.then(s => s?.sendToolResponse({
                                    functionResponses: [{ id: fc.id, name: fc.name, response: { result: "Navigated to " + target } }]
                                }));
                            }
                        }
                    }

                    const modelTurnParts = msg.serverContent?.modelTurn?.parts;
                    if (modelTurnParts) {
                      for (const part of modelTurnParts) {
                        if (part.inlineData?.data) {
                          const raw = decodeBase64(part.inlineData.data);
                          const audioBuffer = await decodeAudioData(raw, output, 24000, 1);
                          const source = output.createBufferSource();
                          source.buffer = audioBuffer;
                          source.connect(output.destination);
                          nextStartTimeRef.current = Math.max(nextStartTimeRef.current, output.currentTime);
                          source.start(nextStartTimeRef.current);
                          nextStartTimeRef.current += audioBuffer.duration;
                          sourcesRef.current.add(source);
                        }
                      }
                    }

                    if (msg.serverContent?.interrupted) {
                        sourcesRef.current.forEach(s => { try { s.stop(); } catch (e) {} });
                        sourcesRef.current.clear();
                        nextStartTimeRef.current = 0;
                    }
                },
                onerror: (e) => { 
                    console.error("Live Audio Context API Error:", e);
                    stopLiveSession(); 
                },
                onclose: () => stopLiveSession(),
            }
        });
        sessionRef.current = await sessionPromise;
    } catch (err: any) {
        console.error("Mic access or session start failed:", err);
        setIsConnecting(false);
        if (err.name === 'NotAllowedError') alert("Microphone access is required for the Voice Assistant.");
    }
  }, [language, isLiveActive, isConnecting, actions, stopLiveSession]);

  const sendVideoFrame = useCallback((base64: string) => {
      if (sessionRef.current) {
          sessionRef.current.sendRealtimeInput({ media: { data: base64, mimeType: 'image/jpeg' } });
      }
  }, []);

  return (
    <LiveAudioContext.Provider value={{ isLiveActive, isConnecting, startLiveSession, stopLiveSession, sendVideoFrame, audioLevel, inputTranscription, outputTranscription }}>
      {children}
    </LiveAudioContext.Provider>
  );
};

export const useLiveAudio = () => {
  const context = useContext(LiveAudioContext);
  if (!context) throw new Error('useLiveAudio must be used within provider');
  return context;
};