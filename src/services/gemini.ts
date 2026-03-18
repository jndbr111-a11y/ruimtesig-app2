import { GoogleGenAI, Modality, ThinkingLevel, Type } from "@google/genai";
import { TranscriptSegment } from './db';

const apiKey = import.meta.env.VITE_GEMINI_API_KEY;

if (!apiKey) {
  console.error("Gemini API Key is missing. Please set VITE_GEMINI_API_KEY in your environment.");
}

export const ai = new GoogleGenAI({ apiKey: apiKey || '' });

export interface TranscriptionResult {
  text: string;
  segments: TranscriptSegment[];
}

/**
 * Improve notes content
 */
export async function improveNotes(notes: string, language: string = 'en') {
  try {
    const prompt = `Verbeter die volgende notas om dit meer professioneel en duidelik te maak, maar behou die oorspronklike betekenis:
         Notas: ${notes}`;
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: language === 'af' ? prompt : `Improve the following notes to make them more professional and clear, while keeping the original meaning:\nNotes: ${notes}`,
      config: {
        systemInstruction: language === 'af'
          ? "Jy is 'n professionele redakteur. Verbeter die teks in suiwer Afrikaans."
          : "You are a professional editor. Improve the text in English."
      }
    });
    return response.text;
  } catch (error) {
    console.error("Improve Notes error:", error);
    throw error;
  }
}

/**
 * Thinking Mode for complex queries
 */
export async function thinkingChat(query: string, context: string = '', language: string = 'en') {
  try {
    const prompt = `Context: ${context}\n\nQuestion: ${query}`;
    const response = await ai.models.generateContent({
      model: "gemini-3.1-pro-preview",
      contents: prompt,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.HIGH },
        systemInstruction: language === 'af'
          ? "Jy is 'n hoogs intelligente assistent met diep redeneringsvermoëns. Gebruik suiwer Afrikaans en gee deeglike antwoorde."
          : "You are a highly intelligent assistant with deep reasoning capabilities. Provide thorough and well-reasoned answers in English."
      }
    });
    return response.text;
  } catch (error) {
    console.error("Thinking Chat error:", error);
    throw error;
  }
}

/**
 * Fast AI response for low-latency tasks
 */
export async function fastChat(query: string, context: string = '', language: string = 'en') {
  try {
    const prompt = `Context: ${context}\n\nQuestion: ${query}`;
    const response = await ai.models.generateContent({
      model: "gemini-3.1-flash-lite-preview",
      contents: prompt,
      config: {
        systemInstruction: language === 'af' 
          ? "Jy is 'n vinnige assistent. Gee kort en kragtige antwoorde in suiwer Afrikaans. Moenie Nederlands gebruik nie."
          : "You are a fast assistant. Provide concise and punchy answers in English."
      }
    });
    return response.text;
  } catch (error) {
    console.error("Fast Chat error:", error);
    throw error;
  }
}

/**
 * Search Grounding for accurate and up-to-date information
 */
export async function searchWeb(query: string, language: string = 'en') {
  try {
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: query,
      config: {
        tools: [{ googleSearch: {} }],
        systemInstruction: language === 'af'
          ? "Gebruik Google Search om akkurate inligting te verskaf in suiwer Afrikaans. Maak seker dat die taalgebruik korrekte Afrikaans is en nie Nederlands nie."
          : "Use Google Search to provide accurate and up-to-date information in English."
      }
    });
    return {
      text: response.text,
      sources: response.candidates?.[0]?.groundingMetadata?.groundingChunks?.map((chunk: any) => ({
        title: chunk.web?.title,
        url: chunk.web?.uri
      })).filter((s: any) => s.url) || []
    };
  } catch (error) {
    console.error("Search Web error:", error);
    throw error;
  }
}

/**
 * Maps Grounding for location-based information
 */
export async function searchMaps(query: string, location?: { lat: number, lng: number }) {
  try {
    const config: any = {
      tools: [{ googleMaps: {} }]
    };

    if (location) {
      config.toolConfig = {
        retrievalConfig: {
          latLng: {
            latitude: location.lat,
            longitude: location.lng
          }
        }
      };
    }

    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: query,
      config
    });

    return {
      text: response.text,
      places: response.candidates?.[0]?.groundingMetadata?.groundingChunks?.map((chunk: any) => ({
        title: chunk.maps?.title,
        url: chunk.maps?.uri
      })).filter((p: any) => p.url) || []
    };
  } catch (error) {
    console.error("Search Maps error:", error);
    throw error;
  }
}

/**
 * Text-to-Speech (TTS) generation
 */
export async function generateSpeech(text: string, voice: 'Kore' | 'Puck' | 'Charon' | 'Fenrir' | 'Zephyr' = 'Kore') {
  try {
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash-preview-tts",
      contents: [{ parts: [{ text }] }],
      config: {
        responseModalities: [Modality.AUDIO],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName: voice }
          }
        }
      }
    });

    const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
    return base64Audio || null;
  } catch (error) {
    console.error("TTS error:", error);
    throw error;
  }
}

export async function transcribeAudio(
  audioBlob: Blob, 
  language: string = 'en', 
  context: string = '',
  dialect: string = '',
  model: string = 'gemini-3-flash-preview',
  participants: string[] = [],
  urls: string[] = []
): Promise<TranscriptionResult> {
  console.log('transcribeAudio called', { blobType: audioBlob.type, blobSize: audioBlob.size, language, model, participants, urls });
  try {
    // Convert Blob to Base64
    const reader = new FileReader();
    const base64Promise = new Promise<string>((resolve, reject) => {
      reader.onloadend = () => {
        const base64 = (reader.result as string).split(',')[1];
        resolve(base64);
      };
      reader.onerror = reject;
    });
    reader.readAsDataURL(audioBlob);
    const base64Data = await base64Promise;
    console.log('Audio converted to base64, length:', base64Data.length);

    const isAfrikaans = language?.toLowerCase().startsWith('af');
    let prompt = isAfrikaans 
      ? "Transkribeer die volgende oudio-vergaderingopname in suiwer Afrikaans. Moenie Nederlands gebruik nie. "
      : "Transcribe the following audio meeting recording. ";

    if (dialect) {
      prompt += `\nPlease pay special attention to the ${dialect} dialect/accent. Transcribe exactly what is said, preserving local idioms if possible. `;
    }

    prompt += `
    CRITICAL: This is a recording of a virtual meeting (Google Meet/Teams). 
    There are multiple speakers. One is the local user (microphone) and others are remote participants (system audio).
    
    DIARIZATION & COMPLETENESS INSTRUCTIONS:
    1. Identify EVERY speaker. It is vital that no participant is left out.
    2. Label speakers accurately. Use these names if possible: ${participants.length > 0 ? participants.join(', ') : 'Identify names from context'}.
    3. If names are mentioned in the audio (e.g., "Hi John"), use those names (e.g., 'John:', 'Sarah:'). 
    4. If names are unknown, use 'Speaker 1:', 'Speaker 2:', etc. 
    5. Ensure the transcript is FULL and COMPLETE. Do not summarize. Transcribe every sentence spoken by every person.
    6. Remote participants (often quieter) MUST be captured. Listen carefully for all voices.
    7. Maintain a consistent speaker label for the same person throughout.
    8. If a speaker is identified later in the meeting, go back and ensure they are labeled correctly from the start.
    `;
    
    if (context) {
      prompt += `\n\nContext and keywords to help with accuracy (names, technical terms, topic): ${context}`;
      prompt += "\nPlease use this context to correct any phonetic misinterpretations, especially for diverse accents or background noise.";
    }

    if (urls && urls.length > 0) {
      prompt += `\n\nReference URLs for context: ${urls.join(', ')}`;
      prompt += "\nUse the information from these URLs to ensure technical terms, company names, and project details are transcribed correctly.";
    }

    prompt += `\n\nReturn the output as a JSON object with the following structure:
    {
      "text": "The full transcription text...",
      "segments": [
        {
          "speaker": "Speaker Name",
          "text": "What they said...",
          "confidence": "High" | "Medium" | "Low"
        }
      ]
    }`;

    const config: any = {
      responseMimeType: "application/json",
      systemInstruction: language === 'af'
        ? "Jy is 'n kundige transkribeerder. Transkribeer die oudio akkuraat in suiwer Afrikaans. Moenie Nederlands of Engels gebruik nie, tensy dit spesifiek in die oudio gesê word."
        : "You are an expert transcriber. Transcribe the audio accurately in English."
    };

    if (urls && urls.length > 0) {
      config.tools = [{ urlContext: {} }];
    }

    console.log('Calling Gemini API...');
    const response = await ai.models.generateContent({
      model: model,
      contents: {
        parts: [
          {
            inlineData: {
              mimeType: audioBlob.type || 'audio/webm',
              data: base64Data
            }
          },
          { text: prompt }
        ]
      },
      config
    });
    console.log('Gemini API response received');

    try {
      const result = JSON.parse(response.text);
      // Ensure segments have confidence if missing
      if (result.segments) {
        result.segments = result.segments.map((s: any) => ({
          ...s,
          confidence: s.confidence || 'Medium'
        }));
      }
      return result;
    } catch (e) {
      console.error("Failed to parse JSON response", e);
      return {
        text: response.text,
        segments: []
      };
    }
  } catch (error) {
    console.error("Transcription error:", error);
    throw error;
  }
}

/**
 * Deep summarization using a thinking model
 */
export async function deepSummarizeText(text: string, language: string = 'en', urls?: string[]) {
  try {
    const config: any = {
      model: "gemini-3.1-pro-preview",
      contents: `Please provide a deep, comprehensive summary of the following meeting transcript. 
      Analyze the key themes, nuanced discussions, and provide detailed action items.
      
      Transcript: ${text}`,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.HIGH },
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            summary: { type: Type.STRING },
            executiveSummary: { type: Type.STRING },
            technicalMinutes: { type: Type.STRING },
            followUpEmail: { type: Type.STRING },
            actionItems: {
              type: Type.ARRAY,
              items: { type: Type.STRING }
            },
            sentiment: { type: Type.STRING },
            decisions: { type: Type.STRING },
            risks: { type: Type.STRING },
            productivityScore: { type: Type.NUMBER }
          }
        }
      }
    };

    if (urls && urls.length > 0) {
      config.config.tools = [{ urlContext: {} }];
      config.contents = `Context URLs: ${urls.join(', ')}\n\n${config.contents}`;
    }

    const response = await ai.models.generateContent(config);
    return JSON.parse(response.text);
  } catch (error) {
    console.error("Deep Summarization error:", error);
    throw error;
  }
}

export async function summarizeText(text: string, language: string = 'en', urls: string[] = []) {
  try {
    const prompt = language === 'af'
      ? `Analiseer die volgende vergaderingtranskripsie en verskaf 'n professionele uitvoerende verslag in suiwer Afrikaans.
         BELANGRIK: Alle velde in die JSON-afvoer MOET in Afrikaans wees.
         Formateer die afvoer as JSON:
         {
           "summary": "'n Kort paragraaf wat die hoofdoel van die vergadering opsom.",
           "executiveSummary": "'n Hoë-vlak opsomming vir besige bestuurders. Gebruik maksimum 6 kolpunte. Fokus op die belangrikste uitkomste.",
           "keyDecisions": ["Lys van belangrike besluite wat tydens die vergadering geneem is"],
           "discussionTopics": ["Lys van hoofbesprekingspunte"],
           "risks": ["Potensiële risiko's of bekommernisse geïdentifiseer"],
           "technicalMinutes": "'n Gedetailleerde rekord van tegniese besprekings en spesifikasies.",
           "followUpEmail": "'n Professionele konsep-e-pos aan deelnemers.",
           "actionItems": [
             { "task": "Beskrywing van taak", "assignee": "Persoon verantwoordelik", "dueDate": "Sperdatum (indien genoem)", "status": "pending" }
           ],
           "sentiment": "Ontleding van die vergadering se atmosfeer (bv. Positief, Gespanne, Samewerkend)",
           "productivityScore": 85,
           "decisions": ["Herhaal die sleutelbesluite hier vir databasis-storing"]
         }
         Transkripsie:
         ${text}`
      : `Analyze the following meeting transcript and provide a professional executive report.
         Format the output as JSON:
         {
           "summary": "A brief paragraph summarizing the main purpose of the meeting.",
           "executiveSummary": "A high-level summary for busy executives. Use maximum 6 bullet points. Focus on the most important outcomes.",
           "keyDecisions": ["List of key decisions made during the meeting"],
           "discussionTopics": ["List of main discussion topics"],
           "risks": ["Potential risks or concerns identified"],
           "technicalMinutes": "A detailed record of technical discussions and specifications.",
           "followUpEmail": "A professional draft email to participants.",
           "actionItems": [
             { "task": "Task description", "assignee": "Person responsible", "dueDate": "Deadline (if mentioned)", "status": "pending" }
           ],
           "sentiment": "Analysis of the meeting atmosphere (e.g., Positive, Tense, Collaborative)",
           "productivityScore": 85,
           "decisions": ["Repeat the key decisions here for database storage"]
         }
         Transcript:
         ${text}`;

    const config: any = {
      responseMimeType: "application/json",
      systemInstruction: language === 'af'
        ? "Jy is 'n professionele skrywer wat spesialiseer in sake-notules. Jy MOET slegs suiwer Afrikaans gebruik. Vermy enige Engelse of Nederlandse woorde in jou antwoord."
        : "You are a professional writer specializing in business minutes. Provide accurate summaries in English."
    };

    if (urls && urls.length > 0) {
      config.tools = [{ urlContext: {} }];
    }

    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: prompt,
      config
    });
    
    try {
      return JSON.parse(response.text);
    } catch (e) {
      console.error("Failed to parse summary JSON", e);
      // Fallback to a simple object if JSON parsing fails
      return {
        summary: response.text,
        executiveSummary: response.text,
        technicalMinutes: "",
        followUpEmail: "",
        actionItems: [],
        sentiment: "Unknown",
        productivityScore: 0,
        keyDecisions: [],
        risks: []
      };
    }
  } catch (error) {
    console.error("Summarization error:", error);
    throw error;
  }
}

export async function askMeetingQuestion(query: string, transcript: string, language: string = 'en') {
  try {
    const prompt = language === 'af'
      ? `Jy is 'n behulpsame assistent. Beantwoord die volgende vraag gebaseer op die verskafde vergaderingtranskripsie. Gebruik professionele, suiwer Afrikaans (nie Nederlands nie).
         
         Vraag: ${query}
         
         Transkripsie:
         ${transcript}`
      : `You are a helpful assistant. Answer the following question based on the provided meeting transcript.
         
         Question: ${query}
         
         Transcript:
         ${transcript}`;

    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: prompt,
      config: {
        tools: [{ googleSearch: {} }]
      }
    });
    return response.text;
  } catch (error) {
    console.error("Ask Meeting Question error:", error);
    throw error;
  }
}

export async function askMyMeetings(query: string, meetings: { title: string, transcript: string, date: Date }[], language: string = 'en') {
  try {
    const context = meetings
      .filter(m => m.transcript)
      .map(m => `Meeting: ${m.title} (${m.date.toDateString()})\nTranscript: ${m.transcript}`)
      .join('\n\n---\n\n');

    const prompt = language === 'af'
      ? `Jy is 'n nuttige assistent wat vrae beantwoord op grond van die volgende vergaderingtranskripsies. Gebruik slegs die verskafde inligting en antwoord in suiwer Afrikaans (vermy Nederlands).\n\nVraag: ${query}\n\nKonteks:\n${context}`
      : `You are a helpful assistant answering questions based on the following meeting transcripts. Use only the provided information.\n\nQuestion: ${query}\n\nContext:\n${context}`;

    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: prompt,
      config: {
        tools: [{ googleSearch: {} }]
      }
    });
    return response.text;
  } catch (error) {
    console.error("Ask AI error:", error);
    throw error;
  }
}