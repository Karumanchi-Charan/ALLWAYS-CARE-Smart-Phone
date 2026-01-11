import { GoogleGenAI, Type, Chat } from "@google/genai";
import { SymptomAnalysis, AppointmentPrep, ForumDiscussion, WearableData, WearableInsight, HealthPlan, LifestyleData, PredictiveAnalysis, HolisticInsight, GenomicMarkerExplanation, MedicalResource, MedicineInfo, Doctor, HealthRecordAnalysis, ParsedVoiceCommand, View, AshaWorker, MedicalCamp, HealthSchemeInfo, HealthTipsResponse } from '../types';

/**
 * Robustly extracts and parses JSON from a model response.
 * Handles potential text wrapping or markdown characters.
 */
function extractJson(text: string | undefined): any {
  if (!text) return null;
  const trimmed = text.trim();
  
  // Attempt direct parse first
  try {
    return JSON.parse(trimmed);
  } catch (e) {
    // If direct parse fails, find first '{' or '[' and last matching '}' or ']'
    let cleaned = trimmed.replace(/```json/g, "").replace(/```/g, "").trim();
    const firstBrace = cleaned.indexOf('{');
    const firstBracket = cleaned.indexOf('[');
    let start = -1;
    if (firstBrace !== -1 && firstBracket !== -1) {
      start = Math.min(firstBrace, firstBracket);
    } else {
      start = firstBrace !== -1 ? firstBrace : firstBracket;
    }
    
    const lastBrace = cleaned.lastIndexOf('}');
    const lastBracket = cleaned.lastIndexOf(']');
    const end = Math.max(lastBrace, lastBracket);
    
    if (start !== -1 && end !== -1 && end > start) {
      cleaned = cleaned.substring(start, end + 1);
    }
    
    try { 
      return JSON.parse(cleaned); 
    } catch (innerError) { 
      console.error("Gemini Response parsing failed. Text:", text);
      return null; 
    }
  }
}

// Model Selection based on Task Type
const PRIMARY_TEXT_MODEL = 'gemini-3-flash-preview';
const REASONING_MODEL = 'gemini-3-pro-preview';
const VISION_MODEL = 'gemini-2.5-flash-image';
const MAPS_MODEL = 'gemini-2.5-flash';

export const analyzeSymptoms = async (symptoms: string, language: string): Promise<SymptomAnalysis> => {
  const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
  try {
    const response = await ai.models.generateContent({ 
        model: REASONING_MODEL, 
        contents: [{ parts: [{ text: `User symptoms in ${language}: "${symptoms}". Perform a detailed medical analysis and return the result strictly as JSON.` }] }], 
        config: { 
            systemInstruction: "You are a world-class medical diagnostic assistant. Output valid JSON matching the requested schema. Be precise and empathetic.",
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
                                severity: { type: Type.STRING, description: "Low, Medium, High, or Critical" } 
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
                                urgency: { type: Type.STRING, description: "Immediate, Soon, or General" } 
                            }, 
                            required: ["action", "urgency"] 
                        } 
                    },
                    importantNote: { type: Type.STRING },
                    suggestedSpecialty: { type: Type.STRING },
                    confidenceScore: { type: Type.NUMBER },
                    carePathRisk: { type: Type.STRING, description: "Low, Medium, or High" },
                    interactionWarnings: { type: Type.ARRAY, items: { type: Type.STRING } }
                },
                required: ["potentialConditions", "recommendations", "importantNote", "suggestedSpecialty", "confidenceScore", "carePathRisk"]
            }
        } 
    });

    const result = extractJson(response.text);
    if (!result) throw new Error("Could not parse AI analysis results.");
    return result;
  } catch (error) {
    console.error("analyzeSymptoms Error:", error);
    throw error;
  }
};

export const generateDoctorNote = async (symptoms: string, analysis: SymptomAnalysis, language: string): Promise<string> => {
    const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
    const response = await ai.models.generateContent({
        model: PRIMARY_TEXT_MODEL,
        contents: [{ parts: [{ text: `Create a professional doctor's clinical summary for these symptoms: "${symptoms}" and analysis: ${JSON.stringify(analysis)}. Language: ${language}.` }] }]
    });
    return response.text || "Summary unavailable.";
};

export const identifyMedicineFromImage = async (base64Image: string, language: string): Promise<any> => {
    const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
    try {
        const response = await ai.models.generateContent({ 
            model: VISION_MODEL,
            contents: [{
                parts: [
                    { inlineData: { mimeType: 'image/jpeg', data: base64Image } },
                    { text: `Identify the medicine in this image and provide usage, timing, and safety in ${language}. Return result as JSON.` }
                ]
            }],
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
                    required: ["detected"]
                }
            }
        });
        return extractJson(response.text);
    } catch (error) {
        console.error("identifyMedicine Vision Error:", error);
        throw error;
    }
};

export const findMedicalResources = async (query: string, language: string, latitude?: number, longitude?: number): Promise<MedicalResource[]> => {
    const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
    try {
        const response = await ai.models.generateContent({ 
            model: MAPS_MODEL, 
            contents: [{ parts: [{ text: `Find medical resources related to "${query}" in ${language}.` }] }], 
            config: { 
                tools: [{ googleMaps: {} }],
                toolConfig: {
                    retrievalConfig: {
                        latLng: latitude && longitude ? { latitude, longitude } : undefined
                    }
                }
            } 
        });

        const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
        const resources: MedicalResource[] = [];

        chunks.forEach((chunk: any, idx: number) => {
            if (chunk.maps) {
                resources.push({
                    id: `map-${idx}-${Date.now()}`,
                    name: chunk.maps.title || "Health Facility",
                    address: "Grounded via Maps",
                    type: query.toLowerCase().includes('pharmacy') ? 'Pharmacy' : 'Clinic',
                    phone: "N/A",
                    distance: "Nearby",
                    communityVerified: true,
                    mapsUri: chunk.maps.uri,
                    stockLevel: 'Available'
                });
            }
        });
        return resources;
    } catch (error) {
        console.error("findResources Grounding Error:", error);
        return [];
    }
};

export const parseVoiceCommand = async (transcript: string, language: string): Promise<ParsedVoiceCommand & { autonomousAction: string }> => {
    const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
    try {
        const response = await ai.models.generateContent({ 
            model: PRIMARY_TEXT_MODEL, 
            contents: [{ parts: [{ text: transcript }] }], 
            config: { 
                systemInstruction: `Map this voice command to a specific intent. Language: ${language}. Return JSON.`,
                responseMimeType: "application/json", 
                responseSchema: {
                    type: Type.OBJECT,
                    properties: {
                        intent: { type: Type.STRING },
                        entities: { type: Type.OBJECT, properties: { symptom: { type: Type.STRING }, view: { type: Type.STRING } } },
                        autonomousAction: { type: Type.STRING }
                    },
                    required: ["intent", "entities", "autonomousAction"]
                }
            } 
        });
        return extractJson(response.text) || { intent: 'UNKNOWN', entities: {}, autonomousAction: "I'm listening." };
    } catch (error) { return { intent: 'UNKNOWN', entities: {}, autonomousAction: "Check your neural link." }; }
};

export const createHealthChatSession = (language: string): Chat => {
    const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
    return ai.chats.create({ 
        model: PRIMARY_TEXT_MODEL, 
        config: { systemInstruction: `You are the empathetic AllWays Care assistant. Language: ${language}. Help with health queries.` } 
    });
};

export const describeEnvironment = async (base64Image: string, language: string): Promise<string> => {
    const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
    try {
        const response = await ai.models.generateContent({
            model: VISION_MODEL,
            contents: [{
                parts: [
                    { inlineData: { mimeType: 'image/jpeg', data: base64Image } },
                    { text: `Describe the environment in ${language} for a visually impaired user. Focus on signs, entrances, or hazards.` }
                ]
            }]
        });
        return response.text || "Scanning environment...";
    } catch (error) {
        return "Environmental link failed.";
    }
};

export const getEmergencyAdvice = async (topic: string, language: string): Promise<string> => {
    const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
    const response = await ai.models.generateContent({
        model: PRIMARY_TEXT_MODEL,
        contents: [{ parts: [{ text: `Concise emergency first aid steps for ${topic} in ${language}.` }] }]
    });
    return response.text || "Contact emergency services immediately.";
};

export const getHealthTips = async (language: string): Promise<HealthTipsResponse> => {
    const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
    const response = await ai.models.generateContent({
        model: PRIMARY_TEXT_MODEL,
        contents: [{ parts: [{ text: `Provide 5 health tips in ${language}. Return as JSON.` }] }],
        config: {
            responseMimeType: "application/json",
            responseSchema: {
                type: Type.OBJECT,
                properties: { tips: { type: Type.ARRAY, items: { type: Type.STRING } } },
                required: ["tips"]
            }
        }
    });
    return extractJson(response.text) || { tips: [] };
};

export const generateForumDiscussion = async (topic: string, language: string): Promise<ForumDiscussion> => {
    const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
    const response = await ai.models.generateContent({
        model: PRIMARY_TEXT_MODEL,
        contents: [{ parts: [{ text: `Simulate a healthy discussion about ${topic} in ${language}. Return JSON.` }] }],
        config: {
            responseMimeType: "application/json",
            responseSchema: {
                type: Type.OBJECT,
                properties: {
                    topic: { type: Type.STRING },
                    posts: { 
                        type: Type.ARRAY, 
                        items: { 
                            type: Type.OBJECT, 
                            properties: { author: { type: Type.STRING }, body: { type: Type.STRING } }, 
                            required: ["author", "body"] 
                        } 
                    }
                },
                required: ["topic", "posts"]
            }
        }
    });
    return extractJson(response.text);
};

export const analyzeHealthRecord = async (text: string, language: string, image?: { data: string, mimeType: string }): Promise<HealthRecordAnalysis> => {
    const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
    const parts: any[] = [{ text: `Explain this medical document in ${language} and extract prescriptions. Return JSON.` }];
    if (image) parts.unshift({ inlineData: { mimeType: image.mimeType, data: image.data } });
    if (text) parts.push({ text: `Content: ${text}` });

    const response = await ai.models.generateContent({
        model: REASONING_MODEL,
        contents: [{ parts }],
        config: {
            responseMimeType: "application/json",
            responseSchema: {
                type: Type.OBJECT,
                properties: {
                    explanation: { type: Type.STRING },
                    prescribedMedications: { 
                        type: Type.ARRAY, 
                        items: { 
                            type: Type.OBJECT, 
                            properties: { name: { type: Type.STRING }, dosage: { type: Type.STRING }, frequency: { type: Type.STRING } }, 
                            required: ["name", "dosage", "frequency"] 
                        } 
                    }
                },
                required: ["explanation", "prescribedMedications"]
            }
        }
    });
    return extractJson(response.text);
};

export const analyzeWearableData = async (data: WearableData, language: string): Promise<WearableInsight> => {
    const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
    const response = await ai.models.generateContent({
        model: PRIMARY_TEXT_MODEL,
        contents: [{ parts: [{ text: `Analyze steps: ${data.steps}, sleep: ${data.sleepHours} in ${language}. Return JSON.` }] }],
        config: {
            responseMimeType: "application/json",
            responseSchema: {
                type: Type.OBJECT,
                properties: { headline: { type: Type.STRING }, detail: { type: Type.STRING }, suggestion: { type: Type.STRING } },
                required: ["headline", "detail", "suggestion"]
            }
        }
    });
    return extractJson(response.text);
};

export const getHolisticInsights = async (journal: string, language: string): Promise<HolisticInsight> => {
    const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
    const response = await ai.models.generateContent({
        model: REASONING_MODEL,
        contents: [{ parts: [{ text: `Analyze this health journal: "${journal}" in ${language}. Provide holistic insights as JSON.` }] }],
        config: {
            responseMimeType: "application/json",
            responseSchema: {
                type: Type.OBJECT,
                properties: {
                    keyThemes: { type: Type.ARRAY, items: { type: Type.STRING } },
                    potentialConnections: { type: Type.ARRAY, items: { type: Type.STRING } },
                    gentleSuggestions: { type: Type.ARRAY, items: { type: Type.STRING } }
                },
                required: ["keyThemes", "potentialConnections", "gentleSuggestions"]
            }
        }
    });
    return extractJson(response.text);
};

export const explainGenomicData = async (data: string, language: string): Promise<GenomicMarkerExplanation> => {
    const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
    const response = await ai.models.generateContent({
        model: REASONING_MODEL,
        contents: [{ parts: [{ text: `Explain genomic marker "${data}" in simple terms in ${language}. Return JSON.` }] }],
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

export const getMentalHealthSupport = async (prompt: string, language: string): Promise<string> => {
    const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
    const response = await ai.models.generateContent({
        model: PRIMARY_TEXT_MODEL,
        contents: [{ parts: [{ text: prompt }] }],
        config: { systemInstruction: `You are an empathetic listener. Language: ${language}. Provide supportive feedback.` }
    });
    return response.text || "I'm here for you.";
};

export const getPersonalizedPlan = async (goal: string, preferences: string, language: string): Promise<HealthPlan> => {
    const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
    const response = await ai.models.generateContent({
        model: PRIMARY_TEXT_MODEL,
        contents: [{ parts: [{ text: `Goal: ${goal}. Preferences: ${preferences}. Language: ${language}. Return plan as JSON.` }] }],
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
    const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
    const response = await ai.models.generateContent({
        model: REASONING_MODEL,
        contents: [{ parts: [{ text: `Analyze long-term risks for age ${data.age} with history: ${data.familyHistory} in ${language}. Return JSON.` }] }],
        config: {
            responseMimeType: "application/json",
            responseSchema: {
                type: Type.OBJECT,
                properties: {
                    summary: { type: Type.STRING },
                    potentialRisks: { 
                        type: Type.ARRAY, 
                        items: { 
                            type: Type.OBJECT, 
                            properties: { risk: { type: Type.STRING }, explanation: { type: Type.STRING }, preventionTips: { type: Type.ARRAY, items: { type: Type.STRING } }, riskLevel: { type: Type.STRING } }, 
                            required: ["risk", "explanation", "preventionTips", "riskLevel"] 
                        } 
                    }
                },
                required: ["summary", "potentialRisks"]
            }
        }
    });
    return extractJson(response.text);
};

export const getMedicineInfo = async (name: string, language: string): Promise<MedicineInfo> => {
    const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
    const response = await ai.models.generateContent({
        model: PRIMARY_TEXT_MODEL,
        contents: [{ parts: [{ text: `Info for ${name} in ${language}. Return JSON.` }] }],
        config: {
            responseMimeType: "application/json",
            responseSchema: {
                type: Type.OBJECT,
                properties: { name: { type: Type.STRING }, description: { type: Type.STRING }, price: { type: Type.NUMBER }, requiresPrescription: { type: Type.BOOLEAN } },
                required: ["name", "description", "price", "requiresPrescription"]
            }
        }
    });
    return extractJson(response.text);
};

export const getAppointmentPrep = async (concern: string, language: string): Promise<AppointmentPrep> => {
    const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
    const response = await ai.models.generateContent({
        model: PRIMARY_TEXT_MODEL,
        contents: [{ parts: [{ text: `Prep for visit about "${concern}" in ${language}. Return JSON.` }] }],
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

export const getAvailableDoctors = async (specialty: string, facility: string, date: string, language: string): Promise<Doctor[]> => {
    const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
    const response = await ai.models.generateContent({
        model: PRIMARY_TEXT_MODEL,
        contents: [{ parts: [{ text: `Find doctors for ${specialty} at ${facility} on ${date} in ${language}. Return JSON.` }] }],
        config: {
            responseMimeType: "application/json",
            responseSchema: {
                type: Type.ARRAY,
                items: {
                    type: Type.OBJECT,
                    properties: { id: { type: Type.STRING }, name: { type: Type.STRING }, availableSlots: { type: Type.ARRAY, items: { type: Type.STRING } } },
                    required: ["id", "name", "availableSlots"]
                }
            }
        }
    });
    return extractJson(response.text) || [];
};

export const findAshaWorkers = async (area: string, language: string): Promise<AshaWorker[]> => {
    const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
    const response = await ai.models.generateContent({
        model: PRIMARY_TEXT_MODEL,
        contents: [{ parts: [{ text: `Find ASHA workers for "${area}" in ${language}. Return JSON.` }] }],
        config: {
            responseMimeType: "application/json",
            responseSchema: {
                type: Type.ARRAY,
                items: {
                    type: Type.OBJECT,
                    properties: { id: { type: Type.STRING }, name: { type: Type.STRING }, area: { type: Type.STRING }, phone: { type: Type.STRING }, availability: { type: Type.STRING } },
                    required: ["id", "name", "area", "phone", "availability"]
                }
            }
        }
    });
    return extractJson(response.text) || [];
};

export const getMedicalCamps = async (area: string, language: string): Promise<MedicalCamp[]> => {
    const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
    const response = await ai.models.generateContent({
        model: PRIMARY_TEXT_MODEL,
        contents: [{ parts: [{ text: `Find health camps near "${area}" in ${language}. Return JSON.` }] }],
        config: {
            responseMimeType: "application/json",
            responseSchema: {
                type: Type.ARRAY,
                items: {
                    type: Type.OBJECT,
                    properties: { id: { type: Type.STRING }, name: { type: Type.STRING }, date: { type: Type.STRING }, location: { type: Type.STRING }, services: { type: Type.ARRAY, items: { type: Type.STRING } } },
                    required: ["id", "name", "date", "location", "services"]
                }
            }
        }
    });
    return extractJson(response.text) || [];
};

export const getHealthSchemeInfo = async (profile: any, schemeName: string, language: string): Promise<HealthSchemeInfo> => {
    const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
    const response = await ai.models.generateContent({
        model: PRIMARY_TEXT_MODEL,
        contents: [{ parts: [{ text: `Details for health scheme "${schemeName}" for a ${profile.age}-year-old in ${language}. Return JSON.` }] }],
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

export const rephraseMessage = async (text: string, language: string): Promise<string> => {
    const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
    const response = await ai.models.generateContent({
        model: PRIMARY_TEXT_MODEL,
        contents: [{ parts: [{ text: `Rephrase this medical query in ${language}: "${text}"` }] }]
    });
    return response.text || text;
};