
import React from 'react';
import type { MedicalResource } from '../../types';
import { useFavorites } from '../../hooks/useFavorites';
import { LoadingSpinner } from '../../components/LoadingSpinner';

const StarIcon = ({isFavorite}: {isFavorite: boolean}) => <svg xmlns="http://www.w3.org/2000/svg" className={`w-6 h-6 transition-colors ${isFavorite ? 'text-yellow-400 fill-current' : 'text-slate-400'}`} viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M11.049 2.927c.3-.921 1.603-.921 1.902 0l1.519 4.674a1 1 0 00.95.69h4.915c.969 0 1.371 1.24.588 1.81l-3.976 2.888a1 1 0 00-.363 1.118l1.518 4.674c.3.922-.755 1.688-1.538 1.118l-3.976-2.888a1 1 0 00-1.176 0l-3.976 2.888c-.783.57-1.838-.196-1.538-1.118l1.518-4.674a1 1 0 00-.363-1.118l-3.976-2.888c-.783-.57-.38-1.81.588-1.81h4.914a1 1 0 00.951-.69l1.519-4.674z" /></svg>;
const MapPinIcon = () => <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" /></svg>;

interface ResourceFinderStepProps {
    resources: MedicalResource[];
    onBookResource: (r: MedicalResource) => void;
    isLowConnectivity: boolean;
    isLoading: boolean;
}

export const ResourceFinderStep: React.FC<ResourceFinderStepProps> = ({ resources, onBookResource, isLowConnectivity, isLoading }) => {
    const { addFavorite, removeFavorite, isFavorite } = useFavorites();

    if (isLoading) return <LoadingSpinner text="Consulting Google Maps Grounding..." />;
    
    return (
        <div className="space-y-4">
            {resources.length > 0 ? (
                <>
                    <div className="bg-orange-50 border-l-4 border-orange-400 p-4 mb-4 rounded-r-xl flex items-center gap-3">
                        <MapPinIcon />
                        <p className="text-xs font-bold text-orange-800 uppercase tracking-widest">Local results grounded in Google Maps</p>
                    </div>
                    {resources.map(res => (
                        <div key={res.id} className="bg-white p-6 rounded-[24px] shadow-sm border border-slate-200">
                            <div className="flex justify-between items-start">
                                <div>
                                    <h3 className="font-black text-xl text-slate-800">{res.name}</h3>
                                    <p className="text-xs font-black text-cyan-600 uppercase tracking-widest mt-1">{res.type}</p>
                                    <p className="mt-3 text-slate-600 font-medium text-sm">{res.address}</p>
                                    
                                    {res.mapsUri && (
                                        <a 
                                            href={res.mapsUri} 
                                            target="_blank" 
                                            rel="noopener noreferrer" 
                                            className="mt-4 inline-flex items-center gap-2 bg-slate-900 text-white text-[10px] font-black px-3 py-1.5 rounded-full hover:bg-black transition-all"
                                        >
                                            <MapPinIcon /> VIEW ON GOOGLE MAPS
                                        </a>
                                    )}
                                </div>
                                <button onClick={() => isFavorite(res.id) ? removeFavorite(res.id) : addFavorite(res)} className="p-2 hover:bg-slate-50 rounded-full">
                                    <StarIcon isFavorite={isFavorite(res.id)} />
                                </button>
                            </div>
                            {(res.type.toLowerCase().includes('hospital') || res.type.toLowerCase().includes('clinic')) && (
                                <button onClick={() => onBookResource(res)} className="mt-6 w-full bg-cyan-600 text-white font-black py-4 rounded-xl hover:bg-cyan-700 shadow-lg active:scale-95 transition-all">
                                    BOOK APPOINTMENT
                                </button>
                            )}
                        </div>
                    ))}
                </>
            ) : (
                <div className="text-center text-slate-400 py-12 font-bold uppercase tracking-widest border-2 border-dashed rounded-[32px]">
                    <p>No facilities found nearby via Google Maps Grounding.</p>
                </div>
            )}
        </div>
    );
};
