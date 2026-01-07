
import { GoogleGenAI, Type, Chat } from "@google/genai";
import { SymptomAnalysis, AppointmentPrep, ForumDiscussion, WearableData, WearableInsight, HealthPlan, LifestyleData, PredictiveAnalysis, HolisticInsight, GenomicMarkerExplanation, MedicalResource, MedicineInfo, Doctor, HealthRecordAnalysis, ParsedVoiceCommand, View, AshaWorker, MedicalCamp, HealthSchemeInfo, HealthTipsResponse } from '../types';

/**
 * Helper to get a fresh Gemini instance with the current API Key.
 * Obtains the key exclusively from process.env.API_KEY.
 */
const getAi = () => {
    // Standardize access to process.env for various environments
    const apiKey = typeof process !== 'undefined' ? process.env.API_KEY : (window as any).process?.env?.API_KEY;
    return new GoogleGenAI({ apiKey: apiKey || '' });
};

const modelPro = "gemini-3-pro-preview";
const modelFlash = "gemini-3-flash-preview";
const modelMaps = "gemini-2.5-flash"; // Maps grounding is only supported in Gemini 2.5 series

function extractJson(text: string | undefined): any {
    if (!text) return null;
    // Remove markdown code blocks (e.g., ```json ... ```)
    const cleaned = text.replace(/```json/g, "").replace(/```/g, "").trim();
    try {
        return JSON.parse(cleaned);
    } catch (error) {
        // Fallback: try to find the start and end of the JSON object
        const firstBrace = cleaned.indexOf('{');
        const lastBrace = cleaned.lastIndexOf('}');
        if (firstBrace !== -1 && lastBrace !== -1) {
            try {
                return JSON.parse(cleaned.substring(firstBrace, lastBrace + 1));
            } catch (e) {
                console.error("JSON Parse Error:", e);
            }
        }
        return null;
    }
}

const validViews: View[] = [
    'dashboard', 'ai-assistant', 'telemedicine', 'forum', 'wearables', 
    'price-comparison', 'mental-health', 'health-plan', 'predictive-analytics', 
    'genomic-analysis', 'ai-insights', 'favorites', 'cart', 
    'resource-finder', 'symptom-checker', 'appointment-prep', 'health-records', 
    'asha-connect', 'medical-camps', 'medicine-identifier', 'vitals', 'inclusive-bridge'
];

export const analyzeSymptoms = async (symptoms: string, language: string): Promise<SymptomAnalysis> => {
  const ai = getAi();
  try {
    const response = await ai.models.generateContent({ 
        model: modelPro, 
        contents: `Analyze these symptoms: "${symptoms}". Language: ${language}.`, 
        config: { 
            systemInstruction: `You are a clinical assistant. 
            Keep 'severity' enum: 'Low', 'Medium', 'High', 'Critical'. 
            Keep 'urgency' enum: 'Immediate', 'Soon', 'General'.
            Translate names/descriptions into ${language}. 
            Output ONLY valid JSON.`,
            responseMimeType: "application/json", 
            responseSchema: {
                type: Type.OBJECT,
                properties: {
                    potentialConditions: { 
                        type: Type.ARRAY, 
                        items: { 
                            type: Type.OBJECT, 
                            properties: { 
                                name: { type: Type.STRING }, 
                                description: { type: Type.STRING }, 
                                severity: { type: Type.STRING, enum: ['Low', 'Medium', 'High', 'Critical'] } 
                            }, 
                            required: ["name", "description", "severity"] 
                        } 
                    },
                    recommendations: { 
                        type: Type.ARRAY, 
                        items: { 
                            type: Type.OBJECT, 
                            properties: { 
                                action: { type: Type.STRING }, 
                                urgency: { type: Type.STRING, enum: ['Immediate', 'Soon', 'General'] } 
                            }, 
                            required: ["action", "urgency"] 
                        } 
                    },
                    importantNote: { type: Type.STRING },
                    suggestedSpecialty: { type: Type.STRING }
                },
                required: ["potentialConditions", "recommendations", "importantNote", "suggestedSpecialty"]
            }
        } 
    });
    
    const result = extractJson(response.text);
    if (!result) throw new Error("Invalid AI response");
    return result;
  } catch (error) { 
    console.error("Analysis Failed:", error);
    throw new Error("Unable to analyze symptoms. Please verify your API Key and connection."); 
  }
};

/**
 * Uses Gemini 2.5 Flash for Google Maps Grounding.
 * NOTE: Prohibited from using responseMimeType/responseSchema when using googleMaps tool.
 */
export const findMedicalResources = async (query: string, language: string, latitude?: number, longitude?: number): Promise<MedicalResource[]> => {
    const ai = getAi();
    try {
        const response = await ai.models.generateContent({ 
            model: modelMaps, 
            contents: `Find medical resources for: "${query}". Near: ${latitude}, ${longitude}. Language: ${language}.`, 
            config: { 
                tools: [{ googleMaps: {} }],
                toolConfig: { 
                    retrievalConfig: { 
                        latLng: (latitude !== undefined && longitude !== undefined) ? { latitude, longitude } : undefined 
                    } 
                }
            } 
        });

        // Extract grounding chunks manually from metadata
        const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
        const resources: MedicalResource[] = [];

        chunks.forEach((chunk: any, index: number) => {
            if (chunk.maps) {
                resources.push({
                    id: `map-res-${index}`,
                    name: chunk.maps.title || "Medical Facility",
                    address: chunk.maps.address || "Click for details",
                    type: 'Clinic',
                    phone: "N/A",
                    distance: "Nearby",
                    communityVerified: true,
                    mapsUri: chunk.maps.uri
                });
            }
        });

        // If specific map chunks are missing, the response text often contains mentions
        if (resources.length === 0 && response.text) {
             console.log("No explicit map chunks, checking raw response for resource mentions.");
        }

        return resources;
    } catch (error) { 
        console.error("Resource finder failed:", error);
        return [];
    }
};

export const parseVoiceCommand = async (transcript: string, language: string): Promise<ParsedVoiceCommand & { autonomousAction: string }> => {
    const ai = getAi();
    try {
        const response = await ai.models.generateContent({ 
            model: modelFlash, 
            contents: `Parse: "${transcript}". Lang: ${language}.`, 
            config: { 
                systemInstruction: `Map user input to intents. Views: ${validViews.join(', ')}.`,
                responseMimeType: "application/json", 
                responseSchema: {
                    type: Type.OBJECT,
                    properties: {
                        intent: { type: Type.STRING, enum: ['CHECK_SYMPTOMS', 'FIND_RESOURCE', 'NAVIGATE', 'ADD_TO_CART', 'IDENTIFY_MEDICINE', 'CONFIRM', 'UNKNOWN'] },
                        entities: { type: Type.OBJECT, properties: { symptom: { type: Type.STRING }, resource: { type: Type.STRING }, medicine: { type: Type.STRING }, view: { type: Type.STRING } } },
                        autonomousAction: { type: Type.STRING }
                    },
                    required: ["intent", "entities", "autonomousAction"]
                }
            } 
        });
        return extractJson(response.text) || { intent: 'UNKNOWN', entities: {}, autonomousAction: "I didn't quite catch that." };
    } catch (error) {
        return { intent: 'UNKNOWN', entities: {}, autonomousAction: "Connectivity error." };
    }
};

export const identifyMedicineFromImage = async (base64Image: string, language: string): Promise<any> => {
    const ai = getAi();
    try {
        const response = await ai.models.generateContent({ 
            model: modelFlash,
            contents: { parts: [{ text: `Identify medicine in this image. Language: ${language}.` }, { inlineData: { mimeType: 'image/jpeg', data: base64Image } }] },
            config: {
                responseMimeType: "application/json",
                responseSchema: {
                    type: Type.OBJECT,
                    properties: {
                        detected: { type: Type.BOOLEAN },
                        name: { type: Type.STRING },
                        details: { type: Type.STRING },
                        usage: { type: Type.STRING },
                        safety: { type: Type.STRING },
                        timing: { type: Type.STRING }
                    },
                    required: ["detected", "name", "details", "usage", "safety", "timing"]
                }
            }
        });
        return extractJson(response.text) || { detected: false };
    } catch (error) { 
        throw new Error("Visual identification failed."); 
    }
};

export const createHealthChatSession = (language: string): Chat => {
    return getAi().chats.create({ 
        model: modelFlash, 
        config: { systemInstruction: `Empathic health assistant. Language: ${language}.` } 
    });
};

export const rephraseMessage = async (text: string, language: string): Promise<string> => {
    try {
        const response = await getAi().models.generateContent({ 
            model: modelFlash, 
            contents: `Rephrase for a doctor: "${text}". Language: ${language}.` 
        });
        return response.text || text;
    } catch (error) { return text; }
};

export const getEmergencyAdvice = async (topic: string, language: string): Promise<string> => {
    const response = await getAi().models.generateContent({ 
        model: modelFlash, 
        contents: `First-aid steps for ${topic} in ${language}.` 
    });
    return response.text || "Seek immediate medical help.";
};

export const generateForumDiscussion = async (topic: string, language: string): Promise<ForumDiscussion> => {
    const response = await getAi().models.generateContent({ 
        model: modelFlash, 
        contents: `Generate forum posts about: ${topic} in ${language}.`, 
        config: { 
            responseMimeType: "application/json", 
            responseSchema: {
                type: Type.OBJECT,
                properties: {
                    topic: { type: Type.STRING },
                    posts: { type: Type.ARRAY, items: { type: Type.OBJECT, properties: { author: { type: Type.STRING }, body: { type: Type.STRING }, isOP: { type: Type.BOOLEAN } }, required: ["author", "body"] } }
                }
            }
        } 
    });
    return extractJson(response.text) || { topic, posts: [] };
};

export const analyzeWearableData = async (data: WearableData, language: string): Promise<WearableInsight> => {
    const response = await getAi().models.generateContent({ 
        model: modelFlash, 
        contents: `Analyze wearable data: Steps: ${data.steps}, Sleep: ${data.sleepHours} in ${language}.`, 
        config: { 
            responseMimeType: "application/json", 
            responseSchema: {
                type: Type.OBJECT,
                properties: { headline: { type: Type.STRING }, detail: { type: Type.STRING }, suggestion: { type: Type.STRING } },
                required: ["headline", "detail", "suggestion"]
            }
        } 
    });
    return extractJson(response.text) || { headline: "Status", detail: "Active", suggestion: "Keep moving!" };
};

export const analyzeHealthRecord = async (recordText: string, language: string, image?: {data: string, mimeType: string}): Promise<HealthRecordAnalysis> => {
    let contents: any = image 
        ? { parts: [{ text: `Analyze health report in ${language}.` }, { inlineData: { mimeType: image.mimeType, data: image.data } }] } 
        : { parts: [{ text: `Analyze report: ${recordText} in ${language}.` }] };
    
    const response = await getAi().models.generateContent({ 
        model: modelPro, 
        contents, 
        config: { 
            responseMimeType: "application/json", 
            responseSchema: {
                type: Type.OBJECT,
                properties: {
                    explanation: { type: Type.STRING },
                    prescribedMedications: { type: Type.ARRAY, items: { type: Type.OBJECT, properties: { name: { type: Type.STRING }, dosage: { type: Type.STRING }, frequency: { type: Type.STRING }, purpose: { type: Type.STRING } }, required: ["name", "dosage", "frequency"] } }
                },
                required: ["explanation", "prescribedMedications"]
            }
        } 
    });
    return extractJson(response.text) || { explanation: "No report found.", prescribedMedications: [] };
};

export const getAppointmentPrep = async (concern: string, language: string): Promise<AppointmentPrep> => {
    const response = await getAi().models.generateContent({ 
        model: modelFlash, 
        contents: `Prep guide for ${concern} in ${language}.`, 
        config: { 
            responseMimeType: "application/json", 
            responseSchema: {
                type: Type.OBJECT,
                properties: {
                    specialist: { type: Type.OBJECT, properties: { type: { type: Type.STRING }, reason: { type: Type.STRING } }, required: ["type", "reason"] },
                    questions: { type: Type.ARRAY, items: { type: Type.STRING } },
                    symptomTips: { type: Type.ARRAY, items: { type: Type.STRING } }
                },
                required: ["specialist", "questions", "symptomTips"]
            }
        } 
    });
    return extractJson(response.text);
};

export const getMedicineInfo = async (medicine: string, language: string): Promise<MedicineInfo> => {
    const response = await getAi().models.generateContent({ 
        model: modelFlash, 
        contents: `Price and info for ${medicine} in ${language}.`, 
        config: { 
            responseMimeType: "application/json", 
            responseSchema: {
                type: Type.OBJECT,
                properties: {
                    name: { type: Type.STRING },
                    description: { type: Type.STRING },
                    price: { type: Type.NUMBER },
                    requiresPrescription: { type: Type.BOOLEAN }
                },
                required: ["name", "description", "price", "requiresPrescription"]
            }
        } 
    });
    return extractJson(response.text);
};

export const getMentalHealthSupport = async (promptText: string, language: string): Promise<string> => {
    const response = await getAi().models.generateContent({ 
        model: modelPro, 
        contents: `Empathetic support for: "${promptText}" in ${language}.` 
    });
    return response.text || "I'm listening.";
};

export const getPersonalizedPlan = async (goal: string, preferences: string, language: string): Promise<HealthPlan> => {
    const response = await getAi().models.generateContent({ 
        model: modelFlash, 
        contents: `Wellness plan for ${goal} (${preferences}) in ${language}.`, 
        config: { 
            responseMimeType: "application/json", 
            responseSchema: {
                type: Type.OBJECT,
                properties: {
                    goal: { type: Type.STRING },
                    diet: { type: Type.OBJECT, properties: { summary: { type: Type.STRING }, mealSuggestions: { type: Type.ARRAY, items: { type: Type.STRING } } }, required: ["summary", "mealSuggestions"] },
                    exercise: { type: Type.OBJECT, properties: { summary: { type: Type.STRING }, weeklyRoutine: { type: Type.ARRAY, items: { type: Type.STRING } } }, required: ["summary", "weeklyRoutine"] },
                    wellbeing: { type: Type.OBJECT, properties: { summary: { type: Type.STRING }, practices: { type: Type.ARRAY, items: { type: Type.STRING } } }, required: ["summary", "practices"] }
                },
                required: ["goal", "diet", "exercise", "wellbeing"]
            }
        } 
    });
    return extractJson(response.text);
};

export const getPredictiveAnalysis = async (data: LifestyleData, language: string): Promise<PredictiveAnalysis> => {
    const response = await getAi().models.generateContent({ 
        model: modelPro, 
        contents: `Health risk analysis: Age ${data.age} in ${language}.`, 
        config: { 
            responseMimeType: "application/json", 
            responseSchema: {
                type: Type.OBJECT,
                properties: {
                    summary: { type: Type.STRING },
                    potentialRisks: { type: Type.ARRAY, items: { type: Type.OBJECT, properties: { risk: { type: Type.STRING }, explanation: { type: Type.STRING }, preventionTips: { type: Type.ARRAY, items: { type: Type.STRING } }, riskLevel: { type: Type.STRING, enum: ['High', 'Medium', 'Low'] } }, required: ["risk", "explanation", "preventionTips", "riskLevel"] } }
                }
            }
        } 
    });
    return extractJson(response.text);
};

export const explainGenomicData = async (data: string, language: string): Promise<GenomicMarkerExplanation> => {
    const response = await getAi().models.generateContent({ 
        model: modelPro, 
        contents: `Explain genomic marker ${data} in ${language}.`, 
        config: { 
            responseMimeType: "application/json", 
            responseSchema: {
                type: Type.OBJECT,
                properties: { marker: { type: Type.STRING }, gene: { type: Type.STRING }, summary: { type: Type.STRING }, reference_info: { type: Type.STRING } },
                required: ["marker", "gene", "summary", "reference_info"]
            }
        } 
    });
    return extractJson(response.text);
};

export const getHolisticInsights = async (journalEntry: string, language: string): Promise<HolisticInsight> => {
    const response = await getAi().models.generateContent({ 
        model: modelFlash, 
        contents: `Holistic insights for: ${journalEntry} in ${language}.`, 
        config: { 
            responseMimeType: "application/json", 
            responseSchema: {
                type: Type.OBJECT,
                properties: { keyThemes: { type: Type.ARRAY, items: { type: Type.STRING } }, potentialConnections: { type: Type.ARRAY, items: { type: Type.STRING } }, gentleSuggestions: { type: Type.ARRAY, items: { type: Type.STRING } } },
                required: ["keyThemes", "potentialConnections", "gentleSuggestions"]
            }
        } 
    });
    return extractJson(response.text);
};

export const getAvailableDoctors = async (specialty: string, resourceName: string, date: string, language: string): Promise<Doctor[]> => {
    const response = await getAi().models.generateContent({ 
        model: modelFlash, 
        contents: `Available ${specialty} at ${resourceName} on ${date} in ${language}.`, 
        config: { 
            responseMimeType: "application/json", 
            responseSchema: {
                type: Type.OBJECT,
                properties: { doctors: { type: Type.ARRAY, items: { type: Type.OBJECT, properties: { id: { type: Type.STRING }, name: { type: Type.STRING }, availableSlots: { type: Type.ARRAY, items: { type: Type.STRING } } }, required: ["id", "name", "availableSlots"] } } }
            }
        } 
    });
    return extractJson(response.text)?.doctors || [];
};

export const findAshaWorkers = async (area: string, language: string): Promise<AshaWorker[]> => {
    const response = await getAi().models.generateContent({ 
        model: modelFlash, 
        contents: `ASHA workers in ${area} in ${language}.`, 
        config: { 
            responseMimeType: "application/json", 
            responseSchema: {
                type: Type.OBJECT,
                properties: { workers: { type: Type.ARRAY, items: { type: Type.OBJECT, properties: { id: { type: Type.STRING }, name: { type: Type.STRING }, area: { type: Type.STRING }, phone: { type: Type.STRING }, availability: { type: Type.STRING } }, required: ["id", "name", "area", "phone", "availability"] } } }
            }
        } 
    });
    return extractJson(response.text)?.workers || [];
};

export const getMedicalCamps = async (area: string, language: string): Promise<MedicalCamp[]> => {
    const response = await getAi().models.generateContent({ 
        model: modelFlash, 
        contents: `Free medical camps in ${area} in ${language}.`, 
        config: { 
            responseMimeType: "application/json", 
            responseSchema: {
                type: Type.OBJECT,
                properties: { camps: { type: Type.ARRAY, items: { type: Type.OBJECT, properties: { id: { type: Type.STRING }, name: { type: Type.STRING }, date: { type: Type.STRING }, location: { type: Type.STRING }, services: { type: Type.ARRAY, items: { type: Type.STRING } } }, required: ["id", "name", "date", "location", "services"] } } }
            }
        } 
    });
    return extractJson(response.text)?.camps || [];
};

export const getHealthSchemeInfo = async (userProfile: { age: string }, schemeName: string, language: string): Promise<HealthSchemeInfo> => {
    const response = await getAi().models.generateContent({ 
        model: modelFlash, 
        contents: `Eligibility for ${schemeName} in ${language}.`, 
        config: { 
            responseMimeType: "application/json", 
            responseSchema: {
                type: Type.OBJECT,
                properties: { schemeName: { type: Type.STRING }, benefits: { type: Type.ARRAY, items: { type: Type.STRING } }, eligibility: { type: Type.ARRAY, items: { type: Type.STRING } }, applicationSteps: { type: Type.ARRAY, items: { type: Type.STRING } } },
                required: ["schemeName", "benefits", "eligibility", "applicationSteps"]
            }
        } 
    });
    return extractJson(response.text);
};

export const getHealthTips = async (language: string): Promise<HealthTipsResponse> => {
    try {
        const response = await getAi().models.generateContent({
            model: modelFlash,
            contents: `5 Daily health tips in ${language}.`,
            config: {
                responseMimeType: "application/json",
                responseSchema: {
                    type: Type.OBJECT,
                    properties: { tips: { type: Type.ARRAY, items: { type: Type.STRING } } },
                    required: ["tips"]
                }
            }
        });
        return extractJson(response.text) || { tips: ["Stay hydrated."] };
    } catch (e) {
        return { tips: ["Consult your doctor regularly."] };
    }
};
