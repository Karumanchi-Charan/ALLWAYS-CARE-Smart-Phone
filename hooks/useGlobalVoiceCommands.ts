
import { useEffect, useRef, useCallback } from 'react';
import type { View } from '../types';
import { useLanguage } from '../context/LanguageContext';
import { 
    parseVoiceCommand, 
    analyzeSymptoms
} from '../services/geminiService';
import { speak, stopSpeaking } from '../utils/tts';
import { useVoiceControl } from '../context/VoiceControlContext';

const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

export const useGlobalVoiceCommands = ({
    setActiveView,
    setToastMessage,
    isListening,
    setIsListening,
    setProcessingCommand,
}: any) => {
    const recognitionRef = useRef<any>(null);
    const { speechCode, langCode } = useLanguage();
    const { 
        setActiveTask, 
        updateTaskData, 
        setAwaitingResponse,
        isDictating
    } = useVoiceControl();

    const aiRespond = useCallback((message: string, shouldListenAfter: boolean = false) => {
        if (isDictating) return;
        setToastMessage(message);
        
        if (recognitionRef.current) {
            try { recognitionRef.current.stop(); } catch (e) {}
        }
        
        speak(message, speechCode, () => {
            if (shouldListenAfter && recognitionRef.current && !isDictating) {
                try { 
                    recognitionRef.current.start(); 
                    setIsListening(true); 
                } catch (e) {
                    setIsListening(false);
                }
            } else { 
                setIsListening(false); 
                setToastMessage(""); 
            }
        });
    }, [speechCode, setToastMessage, setIsListening, isDictating]);

    const handleAutonomousLogic = useCallback(async (command: any) => {
        if (!command) return;

        if (command.intent === 'NAVIGATE' && command.entities.view) {
            setActiveView(command.entities.view);
            aiRespond(`Opening ${command.entities.view.replace(/-/g, ' ')}.`);
            return;
        }

        if (command.intent === 'CHECK_SYMPTOMS' && command.entities.symptom) {
            setActiveView('ai-assistant');
            setToastMessage("Analyzing your symptoms...");
            try {
                const analysis = await analyzeSymptoms(command.entities.symptom, langCode);
                const response = `Based on your description, this might be ${analysis.potentialConditions[0].name}. Should I help you book an appointment?`;
                setActiveTask('booking_flow');
                updateTaskData({ specialty: analysis.suggestedSpecialty });
                setAwaitingResponse('yes_no');
                aiRespond(response, true);
            } catch (err) {
                aiRespond("I'm sorry, I'm having trouble analyzing that right now.");
            }
            return;
        }

        aiRespond(command.autonomousAction || "I heard you.");
    }, [langCode, aiRespond, setActiveView, setActiveTask, updateTaskData, setAwaitingResponse, setToastMessage]);

    useEffect(() => {
        if (!SpeechRecognition) return;

        const initRecognition = () => {
            const recognition = new SpeechRecognition();
            recognition.continuous = false; 
            recognition.lang = speechCode;
            recognition.interimResults = false;
            
            recognition.onresult = async (event: any) => {
                if (isDictating) return;
                const transcript = event.results[0][0].transcript.trim();
                setProcessingCommand(transcript);
                setToastMessage("Thinking..."); 
                
                try {
                    const command = await parseVoiceCommand(transcript, langCode);
                    await handleAutonomousLogic(command);
                } catch (error) {
                    aiRespond("Could you repeat that? I didn't quite catch it.");
                } finally {
                    setProcessingCommand(null);
                }
            };

            recognition.onend = () => {
                // Do not auto-close if we are waiting for AI response 
                // or if it was a silent timeout while still marked as active
                if (isListening && !window.speechSynthesis.speaking && !isDictating) {
                     // Try to restart if user thought it was still on
                     // setIsListening(false); 
                }
            };

            recognition.onerror = (e: any) => {
                if (e.error === 'no-speech' && isListening) {
                    // Normal timeout, ignore error and let onend handle it
                    return;
                }
                console.error("Mic Hardware Error:", e.error);
                setIsListening(false);
                setToastMessage("");
            };

            recognitionRef.current = recognition;
        };

        initRecognition();

        return () => {
            if (recognitionRef.current) {
                try { recognitionRef.current.stop(); } catch (e) {}
            }
        };
    }, [speechCode, langCode, handleAutonomousLogic, aiRespond, isDictating, isListening, setIsListening, setProcessingCommand, setToastMessage]);

    const toggleListening = useCallback(() => {
        if (!recognitionRef.current || isDictating) return;
        
        if (isListening) {
            try { recognitionRef.current.stop(); } catch (e) {}
            setIsListening(false);
            setToastMessage("");
        } else {
            stopSpeaking();
            // Poke audio context to wake it up on localhost
            if (window.AudioContext) {
                const dummy = new AudioContext();
                dummy.resume();
            }
            
            try { 
                recognitionRef.current.start(); 
                setIsListening(true); 
                setToastMessage("Listening...");
            } catch(e) {
                console.error("Failed to start speech rec:", e);
                setIsListening(false);
            }
        }
    }, [isListening, setIsListening, isDictating, setToastMessage]);

    return { toggleListening };
};
