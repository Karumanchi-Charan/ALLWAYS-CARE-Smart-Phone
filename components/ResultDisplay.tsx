
import React, { useState } from 'react';
import type { SymptomAnalysis } from '../types';
import { useLanguage } from '../context/LanguageContext';
import { generateDoctorNote } from '../services/geminiService';

interface ResultDisplayProps {
  analysis: SymptomAnalysis;
  symptoms?: string;
}

const getSeverityClass = (severity: 'Low' | 'Medium' | 'High' | 'Critical') => {
  switch (severity) {
    case 'Low': return 'bg-green-100 text-green-800';
    case 'Medium': return 'bg-yellow-100 text-yellow-800';
    case 'High': return 'bg-orange-100 text-orange-800';
    case 'Critical': return 'bg-red-100 text-red-800';
    default: return 'bg-slate-100 text-slate-800';
  }
};

const getRiskColor = (risk: string) => {
    switch (risk) {
        case 'Low': return 'text-green-600';
        case 'Medium': return 'text-orange-600';
        case 'High': return 'text-red-600';
        default: return 'text-slate-600';
    }
}

export const ResultDisplay: React.FC<ResultDisplayProps> = ({ analysis, symptoms }) => {
  const { t, language } = useLanguage();
  const [doctorNote, setDoctorNote] = useState<string | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);

  const handleGenerateNote = async () => {
    if (!symptoms && !analysis) return;
    setIsGenerating(true);
    try {
        const note = await generateDoctorNote(symptoms || "Patient symptoms", analysis, language);
        setDoctorNote(note);
    } catch (e) {
        console.error("Note generation failed", e);
    } finally {
        setIsGenerating(false);
    }
  };

  return (
    <div className="mt-8 bg-white p-8 rounded-[32px] shadow-xl border border-slate-100 animate-fade-in">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6 mb-8 border-b pb-6">
          <div>
            <h2 className="text-3xl font-black text-slate-800">{t('symptomChecker.resultsTitle')}</h2>
            <p className="text-slate-500 font-bold uppercase tracking-widest text-[10px] mt-1">Grounded Clinical Analysis</p>
          </div>
          <div className="flex flex-col items-end gap-1">
             <div className="flex items-center gap-3">
                <span className="text-xs font-black text-slate-400 uppercase">Risk Level:</span>
                <span className={`text-xl font-black ${getRiskColor(analysis.carePathRisk)}`}>{analysis.carePathRisk}</span>
             </div>
             <div className="w-48 h-2 bg-slate-100 rounded-full overflow-hidden mt-1">
                <div 
                    className="h-full bg-cyan-500 transition-all duration-1000" 
                    style={{ width: `${analysis.confidenceScore || 0}%` }} 
                />
             </div>
             <p className="text-[9px] font-black text-slate-400 uppercase">AI Confidence: {analysis.confidenceScore}%</p>
          </div>
      </div>
      
      {analysis.interactionWarnings && analysis.interactionWarnings.length > 0 && (
          <div className="mb-8 p-4 bg-red-50 border-2 border-red-100 rounded-2xl flex items-start gap-4">
              <span className="text-2xl animate-pulse">⚠️</span>
              <div>
                  <h4 className="font-black text-red-800 uppercase text-xs tracking-widest mb-1">Medication Interaction Alerts</h4>
                  <ul className="text-sm text-red-700 font-bold space-y-1">
                      {analysis.interactionWarnings.map((w, i) => <li key={i}>• {w}</li>)}
                  </ul>
              </div>
          </div>
      )}

      <div className="mb-8">
        <h3 className="text-xl font-black text-slate-800 mb-4 uppercase tracking-tight">{t('symptomChecker.potentialConditions')}</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {analysis.potentialConditions.map((condition, index) => (
            <div key={index} className="p-5 bg-slate-50 rounded-2xl border-2 border-slate-100 hover:border-cyan-200 transition-all">
              <div className="flex justify-between items-start mb-2">
                <h4 className="text-lg font-black text-slate-800 leading-tight">{condition.name}</h4>
                <span className={`px-2.5 py-0.5 text-[10px] font-black uppercase rounded-full ${getSeverityClass(condition.severity)}`}>
                  {condition.severity}
                </span>
              </div>
              <p className="text-sm text-slate-600 font-medium leading-relaxed">{condition.description}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="mb-8 p-6 bg-cyan-50 rounded-[24px] border-2 border-cyan-100">
        <h3 className="text-xl font-black text-cyan-900 mb-4 uppercase tracking-tight">{t('symptomChecker.recommendations')}</h3>
        <ul className="space-y-3">
          {analysis.recommendations.map((rec, index) => (
            <li key={index} className="flex items-center gap-4 bg-white p-4 rounded-xl shadow-sm">
                <span className={`w-3 h-3 rounded-full flex-shrink-0 ${rec.urgency === 'Immediate' ? 'bg-red-500 animate-ping' : 'bg-cyan-500'}`} />
                <div>
                    <p className="text-[10px] font-black text-slate-400 uppercase">{rec.urgency}</p>
                    <p className="text-slate-800 font-black">{rec.action}</p>
                </div>
            </li>
          ))}
        </ul>
      </div>

      <div className="flex flex-col sm:flex-row gap-4 pt-6 border-t border-slate-100">
          <button 
            onClick={handleGenerateNote}
            disabled={isGenerating}
            className="flex-1 bg-slate-900 text-white font-black py-4 px-6 rounded-2xl hover:bg-black transition-all flex items-center justify-center gap-3 shadow-lg"
          >
              {isGenerating ? 'GENERATING NOTE...' : '📄 CREATE DOCTOR\'S SUMMARY'}
          </button>
          <div className="flex-1 text-center">
            <p className="text-[10px] font-black text-slate-400 uppercase mb-2">Primary Recommendation</p>
            <span className="px-6 py-2 bg-indigo-100 text-indigo-700 rounded-full font-black text-sm uppercase tracking-widest">
                {analysis.suggestedSpecialty}
            </span>
          </div>
      </div>

      {doctorNote && (
          <div className="mt-8 p-6 bg-slate-50 border-2 border-dashed border-slate-200 rounded-[24px] animate-slide-up">
              <div className="flex justify-between items-center mb-4">
                  <h4 className="font-black text-slate-900 uppercase tracking-widest">Clinical Patient Summary</h4>
                  <button onClick={() => window.print()} className="text-[10px] font-black text-cyan-600 underline">PRINT / PDF</button>
              </div>
              <div className="prose prose-slate max-w-none text-sm font-medium leading-relaxed italic text-slate-700 whitespace-pre-wrap">
                  {doctorNote}
              </div>
          </div>
      )}
    </div>
  );
};
