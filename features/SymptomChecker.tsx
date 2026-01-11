
import React, { useState, useCallback, useEffect } from 'react';
import { analyzeSymptoms } from '../services/geminiService';
import type { SymptomAnalysis } from '../types';
import { Header } from '../components/Header';
import { SymptomInput } from '../components/SymptomInput';
import { ResultDisplay } from '../components/ResultDisplay';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { Disclaimer } from '../components/Disclaimer';
import { useVoiceControl } from '../context/VoiceControlContext';
import { useLanguage } from '../context/LanguageContext';
import { useAccessibility } from '../context/AccessibilityContext';
import { speak } from '../utils/tts';

const SymptomChecker: React.FC = () => {
    const { symptomInput, setSymptomInput, submitTrigger } = useVoiceControl();
    const { language, t, speechCode } = useLanguage();
    const { settings } = useAccessibility();
    const [analysis, setAnalysis] = useState<SymptomAnalysis | null>(null);
    const [isLoading, setIsLoading] = useState<boolean>(false);
    const [error, setError] = useState<string | null>(null);

    // Announce page arrival for blind users
    useEffect(() => {
        if (settings.persona === 'blind') {
            speak("You are now in the Symptom Checker. Describe how you are feeling to receive immediate AI insights.", speechCode);
        }
    }, [settings.persona, speechCode]);

    const handleAnalysis = useCallback(async () => {
        const textToAnalyze = symptomInput.trim();
        if (!textToAnalyze) {
            setError(t('symptomChecker.errorEnterSymptoms'));
            if (settings.persona === 'blind') speak("Please enter or dictate your symptoms.", speechCode);
            return;
        }

        setIsLoading(true);
        setError(null);
        setAnalysis(null);

        try {
            const result = await analyzeSymptoms(textToAnalyze, language);
            if (result && result.potentialConditions) {
                setAnalysis(result);
                if (settings.persona === 'blind') {
                    speak(`Analysis complete. I've found ${result.potentialConditions.length} potential conditions. The first one is ${result.potentialConditions[0].name}.`, speechCode);
                }
            } else {
                throw new Error("Received an incomplete analysis from the AI.");
            }
        } catch (err: any) {
            console.error("SymptomChecker Error:", err);
            setError(err.message || t('symptomChecker.errorAnalysis'));
            if (settings.persona === 'blind') speak("I'm sorry, the analysis failed. Please try describing your symptoms again.", speechCode);
        } finally {
            setIsLoading(false);
        }
    }, [symptomInput, language, t, settings.persona, speechCode]);

    useEffect(() => {
        if (submitTrigger > 0 && symptomInput) {
            handleAnalysis();
        }
    }, [submitTrigger, symptomInput, handleAnalysis]);

    return (
        <div className="max-w-4xl mx-auto animate-fade-in pb-20">
            <Header />
            <div className="mt-8">
                <SymptomInput
                    value={symptomInput}
                    onChange={(e) => {
                        setSymptomInput(e.target.value);
                        if (error) setError(null);
                    }}
                    onSubmit={handleAnalysis}
                    isLoading={isLoading}
                />
                
                {error && (
                    <div className="mt-6 p-6 bg-red-50 border-2 border-red-100 rounded-[24px] text-center animate-shake">
                        <div className="text-3xl mb-2">⚠️</div>
                        <p className="text-red-700 font-black uppercase tracking-tight">{error}</p>
                        <button 
                            onClick={handleAnalysis}
                            className="mt-4 text-xs font-bold text-red-600 underline uppercase tracking-widest hover:text-red-800"
                        >
                            Try Again
                        </button>
                    </div>
                )}

                {isLoading && (
                    <div className="mt-12 py-10 bg-white rounded-[40px] shadow-sm border border-slate-100">
                        <LoadingSpinner text="Gemini 2.5 is analyzing your symptoms..." />
                    </div>
                )}

                {analysis && !isLoading && (
                    <div className="animate-slide-up">
                        <ResultDisplay analysis={analysis} />
                    </div>
                )}
            </div>
            <Disclaimer />
        </div>
    );
};

export default SymptomChecker;
