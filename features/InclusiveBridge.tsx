
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useLanguage } from '../context/LanguageContext';
import { useLiveAudio } from '../context/LiveAudioContext';
import { speak } from '../utils/tts';
import { rephraseMessage, describeEnvironment } from '../services/geminiService';
import { SignLanguageInterpreter } from '../components/SignLanguageInterpreter';
import { DictationButton } from '../components/DictationButton';

const VisionHUDOverlay = ({ mode }: { mode: 'vision' | 'sign' }) => (
    <div className="absolute inset-0 pointer-events-none border-[16px] border-cyan-500/20 rounded-[40px]">
        <div className="absolute top-4 left-4 flex items-center gap-2">
            <div className={`w-2 h-2 rounded-full animate-pulse ${mode === 'vision' ? 'bg-orange-500' : 'bg-red-500'}`} />
            <span className="text-[10px] font-black text-cyan-400 uppercase tracking-widest bg-slate-900/80 px-2 py-1 rounded">
                {mode === 'vision' ? 'Spatial Guide Active' : 'Sign Interpreter Active'}
            </span>
        </div>
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-32 h-1 bg-cyan-400/50 blur-sm animate-pulse" />
        <div className="absolute bottom-4 right-4 text-[10px] font-mono text-cyan-400/60 text-right">
            GEMINI_2.5_PRO: ENABLED<br/>
            HAPTIC_GUIDE: ON
        </div>
    </div>
);

const InclusiveBridge: React.FC = () => {
    const { t, language, speechCode } = useLanguage();
    const { startLiveSession, stopLiveSession, isLiveActive, outputTranscription, sendVideoFrame } = useLiveAudio();
    
    const [typedText, setTypedText] = useState('');
    const [isProcessing, setIsProcessing] = useState(false);
    const [isVisionMode, setIsVisionMode] = useState(false);
    const [isSpatialMode, setIsSpatialMode] = useState(false); // NEW: For blind users
    const [spatialDesc, setSpatialDesc] = useState('');
    const [visionError, setVisionError] = useState<string | null>(null);
    
    const videoRef = useRef<HTMLVideoElement>(null);
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const frameTimerRef = useRef<any>(null);

    const handleSpeak = () => {
        if (!typedText.trim()) return;
        speak(typedText, speechCode);
    };

    const handleRephrase = async () => {
        if (!typedText.trim()) return;
        setIsProcessing(true);
        try {
            const rephrased = await rephraseMessage(typedText, language);
            setTypedText(rephrased);
        } catch (e) {
            console.error(e);
        } finally {
            setIsProcessing(false);
        }
    };

    const startBridge = async (mode: 'sign' | 'spatial') => {
        setVisionError(null);
        if (mode === 'sign') setIsVisionMode(true);
        else setIsSpatialMode(true);
        
        const instruction = mode === 'sign' 
            ? `Sign Language and Gesture Interpreter. Translate gestures to text in ${language}.`
            : `Physical Accessibility Guide. Describe the environment for a blind user looking for medical signs or entrances.`;
        
        try {
            const stream = await navigator.mediaDevices.getUserMedia({ 
                video: { facingMode: 'user' },
                audio: true
            });
            
            await startLiveSession(instruction, {}, stream);

            if (videoRef.current) {
                videoRef.current.srcObject = stream;
                videoRef.current.play();
            }
            
            frameTimerRef.current = setInterval(async () => {
                if (videoRef.current && canvasRef.current) {
                    const ctx = canvasRef.current.getContext('2d');
                    if (ctx) {
                        ctx.drawImage(videoRef.current, 0, 0, 320, 240);
                        const base64 = canvasRef.current.toDataURL('image/jpeg', 0.6).split(',')[1];
                        
                        if (mode === 'spatial' && Math.random() > 0.8) {
                            // Periodically get a detailed spatial description
                            const desc = await describeEnvironment(base64, language);
                            setSpatialDesc(desc);
                            speak(desc, speechCode);
                        } else {
                            sendVideoFrame(base64);
                        }
                    }
                }
            }, 1000); 
        } catch (e: any) {
            setVisionError("Hardware access error. Please check permissions.");
            setIsVisionMode(false);
            setIsSpatialMode(false);
        }
    };

    const stopBridge = () => {
        if (frameTimerRef.current) clearInterval(frameTimerRef.current);
        if (videoRef.current?.srcObject) {
            (videoRef.current.srcObject as MediaStream).getTracks().forEach(t => t.stop());
            videoRef.current.srcObject = null;
        }
        stopLiveSession();
        setIsVisionMode(false);
        setIsSpatialMode(false);
    };

    return (
        <div className="max-w-6xl mx-auto space-y-8 animate-fade-in pb-24 font-sans">
            <header className="flex flex-col md:flex-row justify-between items-start gap-4">
                <div>
                    <h1 className="text-4xl font-black text-black tracking-tight uppercase">Inclusive Bridge</h1>
                    <p className="text-slate-700 font-medium mt-1">Universal health communication with AI spatial navigation & sign link.</p>
                </div>
                <div className="flex items-center gap-3">
                    <button 
                        onClick={() => (isVisionMode || isSpatialMode) ? stopBridge() : startBridge('sign')}
                        className={`flex items-center gap-3 px-6 py-3 rounded-2xl font-black text-sm uppercase tracking-widest transition-all shadow-lg active:scale-95 ${(isVisionMode || isSpatialMode) ? 'bg-red-600 text-white' : 'bg-cyan-600 text-white hover:bg-cyan-700'}`}
                    >
                        <span className="text-xl">{(isVisionMode || isSpatialMode) ? '🛑' : '🤟'}</span> 
                        {(isVisionMode || isSpatialMode) ? 'Stop Link' : 'Start Sign Link'}
                    </button>
                    {!isVisionMode && !isSpatialMode && (
                        <button 
                            onClick={() => startBridge('spatial')}
                            className="bg-orange-600 text-white px-6 py-3 rounded-2xl font-black text-sm uppercase tracking-widest transition-all shadow-lg hover:bg-orange-700 active:scale-95"
                        >
                            👁️ Spatial Guide
                        </button>
                    )}
                </div>
            </header>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                <div className="lg:col-span-2 flex flex-col gap-4">
                    <div className={`relative bg-slate-900 aspect-video rounded-[48px] overflow-hidden shadow-2xl border-8 transition-all ${isVisionMode ? 'border-cyan-400' : isSpatialMode ? 'border-orange-400' : 'border-slate-800'}`}>
                        {(isVisionMode || isSpatialMode) ? (
                            <>
                                <video ref={videoRef} autoPlay playsInline muted className="w-full h-full object-cover scale-x-[-1]" />
                                <VisionHUDOverlay mode={isSpatialMode ? 'vision' : 'sign'} />
                                <div className="absolute bottom-8 left-1/2 -translate-x-1/2 w-full px-12 z-20">
                                    <div className="bg-slate-900/90 backdrop-blur-xl border border-white/20 p-6 rounded-[32px] shadow-2xl text-center min-h-[100px] flex items-center justify-center">
                                        {isSpatialMode ? (
                                            <p className="text-orange-400 text-lg font-bold">{spatialDesc || "Scanning for hospital features..."}</p>
                                        ) : outputTranscription ? (
                                            <p className="text-white text-3xl font-black italic tracking-tight animate-fade-in">"{outputTranscription}"</p>
                                        ) : (
                                            <p className="text-cyan-400 text-sm font-black uppercase tracking-[0.3em] animate-pulse">Waiting for Gestures...</p>
                                        )}
                                    </div>
                                </div>
                            </>
                        ) : (
                            <div className="absolute inset-0 flex flex-col items-center justify-center text-center p-12 bg-slate-50">
                                {visionError ? (
                                    <div className="max-w-sm text-center">
                                        <div className="text-6xl mb-6">🚫</div>
                                        <h3 className="text-2xl font-black text-red-600 uppercase mb-2">Access Blocked</h3>
                                        <p className="text-slate-600 font-bold mb-8">{visionError}</p>
                                        <button onClick={() => startBridge('sign')} className="bg-cyan-600 text-white px-10 py-4 rounded-2xl font-black uppercase tracking-widest text-sm shadow-xl">RETRY</button>
                                    </div>
                                ) : (
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 max-w-2xl">
                                        <div className="p-8 bg-white rounded-3xl border-2 border-slate-100 flex flex-col items-center gap-4">
                                            <div className="w-16 h-16 bg-cyan-50 text-cyan-600 rounded-full flex items-center justify-center text-2xl">🤟</div>
                                            <h3 className="font-black uppercase tracking-tight">Sign Link</h3>
                                            <p className="text-xs text-slate-500 font-bold">Translate SL gestures to spoken text.</p>
                                            <button onClick={() => startBridge('sign')} className="w-full bg-cyan-600 text-white py-3 rounded-xl font-black text-xs">ACTIVATE</button>
                                        </div>
                                        <div className="p-8 bg-white rounded-3xl border-2 border-slate-100 flex flex-col items-center gap-4">
                                            <div className="w-16 h-16 bg-orange-50 text-orange-600 rounded-full flex items-center justify-center text-2xl">👁️</div>
                                            <h3 className="font-black uppercase tracking-tight">Spatial Guide</h3>
                                            <p className="text-xs text-slate-500 font-bold">Audio description of physical entrances.</p>
                                            <button onClick={() => startBridge('spatial')} className="w-full bg-orange-600 text-white py-3 rounded-xl font-black text-xs">ACTIVATE</button>
                                        </div>
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                </div>

                <div className="flex flex-col gap-6">
                    <div className="bg-white p-6 rounded-[40px] shadow-xl border border-slate-100 flex-1 flex flex-col min-h-[300px]">
                        <div className="flex justify-between items-center mb-4">
                            <h2 className="text-lg font-black text-black uppercase tracking-tight flex items-center gap-3">
                                <span className="p-2 bg-indigo-50 rounded-xl">💬</span> Talk-for-Me
                            </h2>
                            <DictationButton onTranscript={(v) => setTypedText(v)} />
                        </div>
                        <textarea
                            value={typedText}
                            onChange={(e) => setTypedText(e.target.value)}
                            placeholder="Enter what you want to say..."
                            className="flex-1 w-full p-4 text-xl font-bold bg-slate-50 border-2 border-slate-50 rounded-3xl focus:bg-white focus:border-indigo-500 transition-all outline-none resize-none !text-black"
                        />
                        <div className="grid grid-cols-2 gap-2 mt-4">
                            <button onClick={handleRephrase} disabled={isProcessing || !typedText.trim()} className="py-4 bg-slate-900 text-white text-xs font-black rounded-xl hover:bg-black transition-all">
                                {isProcessing ? '...' : 'REPHRASE'}
                            </button>
                            <button onClick={handleSpeak} disabled={!typedText.trim()} className="py-4 bg-indigo-600 text-white text-xs font-black rounded-xl hover:bg-indigo-700 transition-all">
                                SPEAK ALOUD
                            </button>
                        </div>
                    </div>
                </div>
            </div>
            <canvas ref={canvasRef} width="320" height="240" className="hidden" />
        </div>
    );
};

export default InclusiveBridge;
