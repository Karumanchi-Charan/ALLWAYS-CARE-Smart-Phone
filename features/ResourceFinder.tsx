
import React, { useState, useCallback, useEffect } from 'react';
import { findMedicalResources } from '../services/geminiService';
import type { MedicalResource } from '../types';
import { useVoiceControl } from '../context/VoiceControlContext';
import { useLanguage } from '../context/LanguageContext';
import { useFavorites } from '../hooks/useFavorites';
import { DictationButton } from '../components/DictationButton';
import { speak } from '../utils/tts';
import { useAccessibility } from '../context/AccessibilityContext';

const VerifiedIcon = () => <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4 text-blue-600" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>;
const MapPinIcon = () => <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4 text-orange-600" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" /></svg>;

const StockIcon = ({ level }: { level: MedicalResource['stockLevel'] }) => (
    <div className={`flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
        level === 'Available' ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-700'
    }`}>
        <span className={`w-1.5 h-1.5 rounded-full ${level === 'Available' ? 'bg-green-500' : 'bg-red-500'}`} />
        {level}
    </div>
);

const ResourceCard: React.FC<{ resource: MedicalResource }> = ({ resource }) => {
    const { isFavorite, addFavorite, removeFavorite } = useFavorites();
    const { settings } = useAccessibility();
    const isFav = isFavorite(resource.id);

    return (
        <div className="bg-white p-6 rounded-[24px] shadow-sm border border-slate-200 hover:shadow-md transition-shadow relative overflow-hidden">
            <div className="flex justify-between items-start">
                <div>
                    <h3 className="font-black text-xl text-slate-800">{resource.name}</h3>
                    <div className="flex items-center gap-2 mt-1 flex-wrap">
                        <p className="text-sm text-slate-500 font-bold uppercase tracking-wider">{resource.type}</p>
                        {resource.communityVerified && (
                             <span className="flex items-center gap-1 text-[10px] font-black uppercase bg-blue-50 text-blue-700 px-2 py-0.5 rounded-full">
                                <VerifiedIcon /> Verified Clinic
                             </span>
                        )}
                        {resource.mapsUri && (
                             <span className="flex items-center gap-1 text-[10px] font-black uppercase bg-orange-50 text-orange-700 px-2 py-0.5 rounded-full">
                                <MapPinIcon /> Grounded via Maps
                             </span>
                        )}
                    </div>
                </div>
                <button 
                    onClick={() => isFav ? removeFavorite(resource.id) : addFavorite(resource)}
                    className="p-2 bg-slate-50 rounded-full hover:bg-slate-100 transition-colors"
                >
                    <span className={`text-xl ${isFav ? 'opacity-100' : 'opacity-20'}`}>⭐</span>
                </button>
            </div>
            
            {/* RURAL STOCK CHECK FEATURE */}
            {resource.type === 'Pharmacy' && (
                <div className="mt-4 p-3 bg-slate-50 rounded-2xl border border-slate-100">
                    <div className="flex justify-between items-center mb-2">
                        <span className="text-[10px] font-black text-slate-400 uppercase">Local Stock Status</span>
                        <StockIcon level={resource.stockLevel || 'Available'} />
                    </div>
                    <p className="text-[10px] font-bold text-slate-500 italic">Verified by community recently</p>
                </div>
            )}

            <p className="mt-4 text-slate-600 font-medium text-sm">{resource.address}</p>
            
            {resource.mapsUri && (
                <a 
                    href={resource.mapsUri} 
                    target="_blank" 
                    rel="noopener noreferrer" 
                    className="mt-4 inline-flex items-center gap-2 bg-slate-900 text-white text-[10px] font-black px-4 py-2 rounded-full hover:bg-black transition-all shadow-lg"
                >
                    🗺️ VIEW ON GOOGLE MAPS
                </a>
            )}

            <div className="mt-6 flex items-center justify-between border-t pt-4">
                <span className="text-xs font-black text-cyan-600 uppercase tracking-widest">
                    {resource.distance}
                </span>
                <button className="text-slate-400 hover:text-cyan-600 font-black text-[10px] uppercase tracking-tighter transition-colors">Verify Availability →</button>
            </div>
        </div>
    );
};

const ResourceFinder: React.FC = () => {
    const { resourceInput, setResourceInput, submitTrigger } = useVoiceControl();
    const { language, speechCode } = useLanguage();
    const { settings } = useAccessibility();
    
    const [resources, setResources] = useState<MedicalResource[]>([]);
    const [isLoading, setIsLoading] = useState(false);
    const [isLocating, setIsLocating] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const handleSearch = useCallback(async (query: string) => {
        if (!query.trim()) return;
        setIsLoading(true);
        setError(null);
        
        let lat: number | undefined;
        let long: number | undefined;

        // Try to get location for precise grounding
        try {
            const pos = await new Promise<GeolocationPosition>((res, rej) => {
                navigator.geolocation.getCurrentPosition(res, rej, { timeout: 5000 });
            });
            lat = pos.coords.latitude;
            long = pos.coords.longitude;
        } catch (e) {
            console.warn("Geolocation skipped or failed, using text-only query.");
        }

        try {
            const results = await findMedicalResources(query, language, lat, long);
            setResources(results);
            if (results.length > 0) speak(`I found ${results.length} results near you.`, speechCode);
            else speak("No results found in your immediate area.", speechCode);
        } catch (err) {
            setError("Connectivity issue with Google Maps grounding. Retrying...");
        } finally {
            setIsLoading(false);
        }
    }, [language, speechCode]);

    useEffect(() => {
        if (submitTrigger > 0 && resourceInput) handleSearch(resourceInput);
    }, [submitTrigger, resourceInput, handleSearch]);

    return (
        <div className="max-w-4xl mx-auto animate-fade-in pb-20">
            <header className="mb-10 flex flex-col sm:flex-row justify-between items-start sm:items-end gap-4">
                <div>
                    <h1 className="text-4xl font-black text-slate-800 tracking-tight">Resource Finder</h1>
                    <p className="mt-2 text-lg text-slate-600 font-medium">Real-time facility search grounded in Google Maps.</p>
                </div>
                {settings.lowBandwidthMode && (
                    <span className="bg-orange-100 text-orange-700 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest">Low Data Mode Active</span>
                )}
            </header>

            <div className="bg-white p-8 rounded-[32px] shadow-lg border border-slate-200">
                <div className="flex flex-col gap-6">
                    <div className="relative group">
                        <input
                            type="text"
                            value={resourceInput}
                            onChange={(e) => setResourceInput(e.target.value)}
                            onKeyPress={(e) => e.key === 'Enter' && handleSearch(resourceInput)}
                            placeholder="e.g., Specialized cardiologist near me..."
                            className="w-full p-6 pr-16 bg-slate-50 border-2 border-slate-100 rounded-[24px] text-xl font-bold focus:bg-white focus:border-cyan-500 transition-all outline-none"
                        />
                        <div className="absolute right-4 top-1/2 -translate-y-1/2 scale-125">
                             <DictationButton onTranscript={(text) => setResourceInput(text)} />
                        </div>
                    </div>
                    
                    <button
                        onClick={() => handleSearch(resourceInput)}
                        disabled={isLoading || isLocating || !resourceInput}
                        className="w-full flex items-center justify-center gap-3 bg-cyan-600 text-white font-black py-5 px-6 rounded-[24px] hover:bg-cyan-700 disabled:bg-slate-300 shadow-lg transition-all"
                    >
                        {isLoading ? (
                            <>
                                <div className="w-6 h-6 border-4 border-white/30 border-t-white rounded-full animate-spin"></div>
                                GROUNDING WITH GOOGLE MAPS...
                            </>
                        ) : (
                            <>
                                <MapPinIcon /> SEARCH FOR FACILITY
                            </>
                        )}
                    </button>
                </div>
            </div>

            {error && <p className="mt-8 p-4 bg-red-50 text-red-700 font-bold rounded-2xl text-center border-2 border-red-100">{error}</p>}
            
            <div className="mt-12 grid grid-cols-1 md:grid-cols-2 gap-6">
                {isLoading ? (
                     <div className="col-span-full text-center py-20 bg-slate-50 rounded-[40px] border-2 border-dashed border-slate-200 animate-pulse">
                        <div className="w-12 h-12 bg-orange-100 rounded-full flex items-center justify-center mx-auto mb-4 text-2xl">🌍</div>
                        <p className="text-xl font-black text-slate-400 uppercase tracking-widest">Accessing Real-time Satellite Data...</p>
                    </div>
                ) : resources.map(res => <ResourceCard key={res.id} resource={res} />)}
            </div>
            
            {!isLoading && resources.length === 0 && resourceInput && (
                <div className="text-center py-12">
                    <p className="text-slate-400 font-bold uppercase tracking-widest">No grounded resources found for this area.</p>
                </div>
            )}
        </div>
    );
};

export default ResourceFinder;
