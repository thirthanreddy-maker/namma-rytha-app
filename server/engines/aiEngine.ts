import { ENV } from "../_core/env";
import { invokeLLM, type Message } from "../_core/llm";
import { KARNATAKA_MANDI_BENCHMARKS, resolveCropProfile } from "./agronomyData";

export type AssistantContext = {
  question: string;
  language: "English" | "Kannada" | "Hindi" | "Telugu" | "Tamil";
  crop: string;
  stage: string;
  soilMoisture: number;
  threshold: number;
  recommendation: string;
  temperature: number;
  rainProbability: number;
  farmLocation?: string;
  imageDataUrl?: string;
  history?: Array<{ role: "user" | "assistant"; content: string }>;
};

export function hasConfiguredLLM(): boolean {
  return Boolean(ENV.forgeApiKey || ENV.geminiApiKey || ENV.openaiApiKey);
}

async function callDirectGemini(
  messages: Array<{ role: string; text: string; imageDataUrl?: string }>,
  jsonSchema?: Record<string, unknown>,
) {
  const apiKey = ENV.geminiApiKey;
  if (!apiKey) return null;

  const contents = messages
    .filter((m) => m.role !== "system")
    .map((m) => {
      const parts: Array<Record<string, unknown>> = [{ text: m.text }];
      if (m.imageDataUrl) {
        const match = m.imageDataUrl.match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,(.+)$/);
        if (match) {
          parts.push({ inlineData: { mimeType: match[1], data: match[2] } });
        }
      }
      return { role: m.role === "assistant" ? "model" : "user", parts };
    });

  const systemMsg = messages.find((m) => m.role === "system")?.text;

  const body: Record<string, unknown> = {
    contents,
    ...(systemMsg ? { systemInstruction: { parts: [{ text: systemMsg }] } } : {}),
    generationConfig: {
      temperature: 0.3,
      maxOutputTokens: 900,
      ...(jsonSchema ? { responseMimeType: "application/json", responseSchema: jsonSchema } : {}),
    },
  };

  const resp = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
  );
  if (!resp.ok) throw new Error(`Gemini error ${resp.status}`);
  const data = (await resp.json()) as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> };
  return data.candidates?.[0]?.content?.parts?.[0]?.text ?? null;
}

async function callDirectOpenAI(messages: Array<{ role: string; text: string; imageDataUrl?: string }>) {
  const apiKey = ENV.openaiApiKey;
  if (!apiKey) return null;

  const formatted = messages.map((m) => {
    if (m.imageDataUrl) {
      return {
        role: m.role,
        content: [
          { type: "text", text: m.text },
          { type: "image_url", image_url: { url: m.imageDataUrl } },
        ],
      };
    }
    return { role: m.role, content: m.text };
  });

  const resp = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({ model: "gpt-4o-mini", messages: formatted, max_tokens: 700, temperature: 0.3 }),
  });
  if (!resp.ok) throw new Error(`OpenAI error ${resp.status}`);
  const data = (await resp.json()) as { choices?: Array<{ message?: { content?: string } }> };
  return data.choices?.[0]?.message?.content ?? null;
}

function generateAgronomicAssistantFallback(ctx: AssistantContext): string {
  const q = ctx.question.toLowerCase();
  const profile = resolveCropProfile(ctx.crop);
  const mandi = KARNATAKA_MANDI_BENCHMARKS[0]!.pricesByCrop[profile.crop];
  const isKannada = ctx.language === "Kannada";
  const isHindi = ctx.language === "Hindi";
  const hasImageNote = ctx.imageDataUrl
    ? isKannada
      ? " (ನೀವು ಕಳುಹಿಸಿದ ಚಿತ್ರವನ್ನು ದಾಖಲಿಸಲಾಗಿದೆ; ನಿಖರ ದೃಶ್ಯ ಪರೀಕ್ಷೆಗಾಗಿ Gemini/Vision AI ಕೀ ಅಥವಾ 'Diagnose Crop' ಬಳಸಿ.)"
      : isHindi
        ? " (आपकी भेजी गई फोटो प्राप्त हुई; विस्तृत विजन जांच के लिए Vision AI या 'Diagnose Crop' का उपयोग करें।)"
        : " (Photo noted — without a live Vision API key, this is a conservative symptom check; use Diagnose Crop or escalate to an agronomist for confirmation.)"
    : "";

  if (q.includes("suitable") || q.includes("which crop") || q.includes("ಯಾವ ಬೆಳೆ") || q.includes("ಸೂಕ್ತ") || q.includes("कौन सी फसल")) {
    if (isKannada) {
      return `ನಿಮ್ಮ ${ctx.farmLocation || "ಕೋಲಾರ ಪ್ರದೇಶದ"} ಭೂಮಿಗೆ ಮತ್ತು ${ctx.rainProbability}% ಮಳೆ ಸಾಧ್ಯತೆಗೆ, ಕಡಿಮೆ ನೀರಿನಲ್ಲಿ ಬೆಳೆಯುವ ರಾಗಿ (${profile.crop === "Ragi" ? "ಪ್ರಸ್ತುತ ಬೆಳೆ" : "ಉತ್ತಮ ಪರ್ಯಾಯ"}) ಮತ್ತು ಹನಿ ನೀರಾವರಿ ಇದ್ದರೆ ಟೊಮೆಟೊ ಅಥವಾ ಮೆಣಸಿನಕಾಯಿ ಉತ್ತಮವಾಗಿದೆ. ನೀರಾವರಿ ಲಭ್ಯತೆಯ ಪ್ರಕಾರ 'Profit Planner' ನಲ್ಲಿ ಬೆಳೆ ಹೋಲಿಕೆ ಮಾಡಿ.${hasImageNote}`;
    }
    if (isHindi) {
      return `आपकी भूमि और ${ctx.rainProbability}% बारिश के पूर्वानुमान को देखते हुए, कम पानी में रागी या मूंगफली सुरक्षित विकल्प हैं, और ड्रिप सिंचाई होने पर टमाटर या मिर्च अच्छा मुनाफा दे सकते हैं।${hasImageNote}`;
    }
    return `For ${ctx.farmLocation || "Karnataka"} soils (${ctx.temperature}°C, ${ctx.rainProbability}% rain), Ragi and Groundnut perform well if irrigation is limited. With reliable drip water, ${profile.crop} and Chilli deliver higher returns. Compare exact ROI in Profit Planner.${hasImageNote}`;
  }

  if (q.includes("yellow") || q.includes("leaf") || q.includes("leaves") || q.includes("ಹಳದಿ") || q.includes("ಎಲೆ") || q.includes("पील") || ctx.imageDataUrl) {
    if (isKannada) {
      return `${profile.kannadaName} ಬೆಳೆಯ ಎಲೆಗಳು ಹಳದಿಯಾಗಲು 3 ಮುಖ್ಯ ಕಾರಣಗಳಿರಬಹುದು: 1) ಸಾರಜನಕ (Nitrogen) ಕೊರತೆ (ಕೆಳಗಿನ ಹಳೆಯ ಎಲೆಗಳು ಮೊದಲು ಹಳದಿಯಾಗುತ್ತವೆ), 2) ಹೆಚ್ಚು ನೀರು ನಿಂತು ಬೇರು ಒತ್ತಡ (ಪ್ರಸ್ತುತ ತೇವಾಂಶ ${ctx.soilMoisture}%), ಅಥವಾ 3) ಆರಂಭಿಕ ಬ್ಲೈಟ್. ದಯವಿಟ್ಟು ತಪಾಸಣೆಗಾಗಿ 'Diagnose Crop' ನಲ್ಲಿ ಎಲೆಯ ಸ್ಪಷ್ಟ ಫೋಟೋ ಅಪ್‌ಲೋಡ್ ಮಾಡಿ ಅಥವಾ ತಜ್ಞರ ಸಲಹೆ ಪಡೆಯಿರಿ.${hasImageNote}`;
    }
    if (isHindi) {
      return `${ctx.crop} की पत्तियां पीली पड़ने के 3 संभावित कारण हो सकते हैं: 1) नाइट्रोजन की कमी (निचली पत्तियां पीली), 2) अधिक पानी से जड़ तनाव (वर्तमान नमी ${ctx.soilMoisture}%), या 3) शुरुआती झुलसा रोग। कृपया स्पष्ट पत्ती की फोटो भेजें और पुष्टि के लिए कृषि विशेषज्ञ से सलाह लें।${hasImageNote}`;
    }
    if (ctx.language === "Telugu") {
      return `${ctx.crop} ఆకులు పసుపు రంగులోకి మారడానికి 3 ప్రధాన కారణాలు ఉండవచ్చు: 1) నత్రజని లోపం, 2) అధిక నీటి వల్ల వేరు ఒత్తిడి (తేమ ${ctx.soilMoisture}%), లేదా 3) ఆకు మచ్చ తెగులు. నిర్ధారణ కోసం వ్యవసాయ నిపుణుల సలహా తీసుకోండి.${hasImageNote}`;
    }
    if (ctx.language === "Tamil") {
      return `${ctx.crop} இலைகள் மஞ்சளாக மாற 3 முக்கிய காரணங்கள் இருக்கலாம்: 1) நைட்ரஜன் குறைபாடு, 2) அதிக நீரால் வேர் அழுத்தம் (ஈரப்பதம் ${ctx.soilMoisture}%), அல்லது 3) இலைப் புள்ளி நோய். உறுதிப்படுத்த வேளாண் நிபுணரை அணுகவும்.${hasImageNote}`;
    }
    return `Yellowing leaves in ${ctx.crop} commonly point to 3 possible causes (not a confirmed diagnosis): (1) Nitrogen deficiency if older lower leaves pale first, (2) Root waterlogging if soil moisture stays high (currently ${ctx.soilMoisture}%), or (3) early fungal blight or sap-sucking pests. Quick check: Do spots have brown rings, and is water pooling around stems? Inspect undersides of leaves and request an agronomist review before spraying chemicals.${hasImageNote}`;
  }

  if (q.includes("irrigat") || q.includes("water") || q.includes("ನೀರು") || q.includes("ನೀರಾವರಿ") || q.includes("सिंचाई") || q.includes("पानी") || q.includes("నీరు") || q.includes("నీటిపారుదల") || q.includes("நீர்") || q.includes("தண்ணீர்")) {
    if (isKannada) {
      return `ಪ್ರಸ್ತುತ ಮಣ್ಣಿನ ತೇವಾಂಶ ${ctx.soilMoisture}% ಇದೆ (ನಿಗದಿತ ಮಿತಿ ${ctx.threshold}%). ಮಳೆ ಸಾಧ್ಯತೆ ${ctx.rainProbability}% ಇರುವುದರಿಂದ ಸಲಹೆ: ${ctx.soilMoisture < ctx.threshold && ctx.rainProbability < 50 ? "4 ಗಂಟೆಗಳ ಒಳಗೆ ಹಗುರವಾಗಿ ನೀರು ಕೊಡಿ." : ctx.rainProbability >= 50 ? "ಮಳೆ ಬರುವ ಸಾಧ್ಯತೆ ಇರುವುದರಿಂದ ಸದ್ಯಕ್ಕೆ ನೀರಾವರಿ ಮುಂದೂಡಿ." : "ತೇವಾಂಶ ಉತ್ತಮವಾಗಿದೆ, ಇಂದು ನೀರು ಬೇಡ."}`;
    }
    if (isHindi) {
      return `वर्तमान मिट्टी की नमी ${ctx.soilMoisture}% है (लक्ष्य ${ctx.threshold}%) और बारिश की संभावना ${ctx.rainProbability}% है। सलाह: ${ctx.recommendation}`;
    }
    if (ctx.language === "Telugu") {
      return `ప్రస్తుత నేల తేమ ${ctx.soilMoisture}% (పరిమితి ${ctx.threshold}%), వర్షం అవకాశం ${ctx.rainProbability}%. సలహా: ${ctx.soilMoisture < ctx.threshold && ctx.rainProbability < 50 ? "4 గంటల్లో తేలికపాటి నీటిపారుదల చేయండి." : ctx.rainProbability >= 50 ? "వర్షం అవకాశం ఉన్నందున ప్రస్తుతానికి నీరు పెట్టడం వాయిదా వేయండి." : "తేమ సరిగ్గా ఉంది, ఈరోజు నీరు అవసరం లేదు."}`;
    }
    if (ctx.language === "Tamil") {
      return `தற்போதைய மண் ஈரப்பதம் ${ctx.soilMoisture}% (வரம்பு ${ctx.threshold}%), மழை வாய்ப்பு ${ctx.rainProbability}%. ஆலோசனை: ${ctx.soilMoisture < ctx.threshold && ctx.rainProbability < 50 ? "4 மணி நேரத்திற்குள் லேசான நீர்ப்பாசனம் செய்யவும்." : ctx.rainProbability >= 50 ? "மழை வாய்ப்பு உள்ளதால் தற்போது நீர்ப்பாசனத்தை ஒத்திவைக்கவும்." : "ஈரப்பதம் நன்றாக உள்ளது, இன்று நீர் தேவையில்லை."}`;
    }
    return `Your ${ctx.crop} soil moisture is ${ctx.soilMoisture}% (threshold ${ctx.threshold}%), with ${ctx.rainProbability}% rain forecast. Advisory: ${ctx.recommendation}`;
  }

  if (q.includes("fertiliz") || q.includes("npk") || q.includes("urea") || q.includes("compost") || q.includes("ಗೊಬ್ಬರ") || q.includes("खाद")) {
    if (isKannada) {
      return `${profile.kannadaName} (${ctx.stage}) ಬೆಳೆಗೆ ಮಣ್ಣು ಪರೀಕ್ಷೆಯ ಆಧಾರದ ಮೇಲೆ ಸಮತೋಲಿತ ಸಾರಜನಕ, ರಂಜಕ ಮತ್ತು ಪೊಟ್ಯಾಶ್ (NPK) ಹಂತ ಹಂತವಾಗಿ ನೀಡಿ. ಒದ್ದೆ ಮಣ್ಣಿನಲ್ಲಿ ಅತಿಯಾದ ಯೂರಿಯಾ ಬಳಸಬೇಡಿ; ಸಾವಯವ ಕಾಂಪೋಸ್ಟ್ ಸೇರಿಸಿ.`;
    }
    if (isHindi) {
      return `${ctx.crop} (${ctx.stage}) के लिए मिट्टी जांच के अनुसार संतुलित NPK और गोबर की खाद या कम्पोस्ट दें। अधिक सिंचाई वाले खेत में अतिरिक्त यूरिया डालने से पहले जल निकासी जांचें।`;
    }
    return `For ${profile.crop} in ${ctx.stage}, log your latest NPK & pH values under Soil Health first so dosage matches real deficits. Prefer split NPK doses alongside well-decomposed compost rather than heavy single urea applications.`;
  }

  if (q.includes("price") || q.includes("market") || q.includes("mandi") || q.includes("ದರ") || q.includes("ಮಾರುಕಟ್ಟೆ") || q.includes("भाव") || q.includes("मंडी")) {
    if (isKannada) {
      return `ಪ್ರಸ್ತುತ ಮಾದರಿ ಮಾರುಕಟ್ಟೆ ಮಾಹಿತಿ (Demo Snapshot): ಕೋಲಾರ APMC ನಲ್ಲಿ ${profile.kannadaName} ದರ ಕ್ವಿಂಟಲ್‌ಗೆ ಸುಮಾರು ₹${mandi.modal.toLocaleString("en-IN")} (ಕನಿಷ್ಠ ₹${mandi.min.toLocaleString("en-IN")} - ಗರಿಷ್ಠ ₹${mandi.max.toLocaleString("en-IN")}) ಇದೆ. ಸಾಗಾಣಿಕೆ ವೆಚ್ಚ ಕಳೆದು ನಿಮ್ಮ ಲಾಭವನ್ನು 'Market Rates' ನಲ್ಲಿ ಲೆಕ್ಕ ಹಾಕಿ.`;
    }
    if (isHindi) {
      return `वर्तमान मंडी संदर्भ भाव (डेमो डेटा): कोलार मंडी में ${ctx.crop} का मॉडल भाव ₹${mandi.modal.toLocaleString("en-IN")}/क्विंटल (₹${mandi.min.toLocaleString("en-IN")}–₹${mandi.max.toLocaleString("en-IN")}) है। परिवहन खर्च के साथ तुलना 'Market Rates' में देखें।`;
    }
    return `Reference mandi snapshot: ${profile.crop} modal price at Kolar APMC is ₹${mandi.modal.toLocaleString("en-IN")}/quintal (range ₹${mandi.min.toLocaleString("en-IN")}–₹${mandi.max.toLocaleString("en-IN")}). Use Market Rates to compare transport costs and live feeds when configured.`;
  }

  if (q.includes("expense") || q.includes("cost") || q.includes("reduce") || q.includes("save") || q.includes("ಖರ್ಚು") || q.includes("ವೆಚ್ಚ") || q.includes("खर्च")) {
    if (isKannada) {
      return `ಬೇಸಾಯದ ಖರ್ಚು ಕಡಿಮೆ ಮಾಡಲು 4 ಉಪಾಯಗಳು: 1) ಮಣ್ಣು ಪರೀಕ್ಷೆ ಮಾಡಿಸಿ ಅಗತ್ಯವಿರುವಷ್ಟು ಮಾತ್ರ ರಸಗೊಬ್ಬರ ಬಳಸಿ, 2) ಸಾವಯವ ಗೊಬ್ಬರ/ಕಾಂಪೋಸ್ಟ್‌ಗಾಗಿ 'Waste Exchange' ಬಳಸಿ, 3) ಮಳೆ ಮುನ್ಸೂಚನೆ ನೋಡಿ ನೀರಾವರಿ ಮಾಡಿ ಪಂಪ್ ವಿದ್ಯುತ್ ಉಳಿಸಿ, 4) ನೇರ ಖರೀದಿದಾರರ ಜೊತೆ 'Mandi Negotiation' ಬಳಸಿ.`;
    }
    return `4 practical ways to reduce ${profile.crop} cultivation expenses: (1) Test soil NPK before applying extra Urea/DAP, (2) Source low-cost compost or crop mulch via Waste Exchange, (3) Follow weather-aware irrigation schedules, and (4) Compare net mandi offers after transport.`;
  }

  if (isKannada) {
    return `${profile.kannadaName} (${ctx.stage} ಹಂತ): ತೇವಾಂಶ ${ctx.soilMoisture}%, ತಾಪಮಾನ ${ctx.temperature}°C, ಮಳೆ ಸಾಧ್ಯತೆ ${ctx.rainProbability}%. ಪ್ರಸ್ತುತ ಸಲಹೆ: ${ctx.recommendation} ಹೆಚ್ಚಿನ ತಪಾಸಣೆಗಾಗಿ ತಜ್ಞರನ್ನು ಸಂಪರ್ಕಿಸಿ.`;
  }
  if (isHindi) {
    return `${ctx.crop} (${ctx.stage}): मिट्टी की नमी ${ctx.soilMoisture}% (लक्ष्य ${ctx.threshold}%), तापमान ${ctx.temperature}°C, बारिश की संभावना ${ctx.rainProbability}%। सलाह: ${ctx.recommendation}`;
  }
  return `Context for ${ctx.crop} (${ctx.stage}): Moisture is ${ctx.soilMoisture}% (target ${ctx.threshold}%), temperature ${ctx.temperature}°C, ${ctx.rainProbability}% rain chance. ${ctx.recommendation} Ask about irrigation, leaf yellowing, fertilizers, soil health, or mandi prices.`;
}

export async function generateAssistantReply(
  ctx: AssistantContext,
): Promise<{ answer: string; providerMode: "live-llm" | "agronomic-fallback" }> {
  const systemPrompt = `You are Namma Rytha, an experienced Indian agricultural scientist and friendly farm advisor. Reply strictly in ${ctx.language} using clear, simple, practical sentences (under 140 words). Use the farmer's real context without inventing readings. Never present uncertain AI diagnoses as confirmed lab results; suggest clarifying questions and agronomist confirmation for serious crop symptoms. Context: Crop ${ctx.crop} (${ctx.stage}), Soil Moisture ${ctx.soilMoisture}%, Threshold ${ctx.threshold}%, Temp ${ctx.temperature}°C, Rain Chance ${ctx.rainProbability}%, Current Recommendation: ${ctx.recommendation}.`;

  const recentHistory = (ctx.history ?? []).slice(-6);

  try {
    if (ENV.forgeApiKey) {
      const llmMessages: Message[] = [
        { role: "system", content: systemPrompt },
        ...recentHistory.map((h) => ({ role: h.role as "user" | "assistant", content: h.content })),
        ctx.imageDataUrl
          ? {
              role: "user",
              content: [
                { type: "text", text: ctx.question },
                { type: "image_url", image_url: { url: ctx.imageDataUrl, detail: "auto" } },
              ],
            }
          : { role: "user", content: ctx.question },
      ];
      const response = await invokeLLM({
        model: "claude-haiku-4-5",
        messages: llmMessages,
        max_tokens: 550,
      });
      const raw = response.choices[0]?.message?.content;
      if (typeof raw === "string" && raw.trim()) {
        return { answer: raw.trim(), providerMode: "live-llm" };
      }
    }
    if (ENV.geminiApiKey) {
      const answer = await callDirectGemini([
        { role: "system", text: systemPrompt },
        ...recentHistory.map((h) => ({ role: h.role, text: h.content })),
        { role: "user", text: ctx.question, imageDataUrl: ctx.imageDataUrl },
      ]);
      if (answer?.trim()) return { answer: answer.trim(), providerMode: "live-llm" };
    }
    if (ENV.openaiApiKey) {
      const answer = await callDirectOpenAI([
        { role: "system", text: systemPrompt },
        ...recentHistory.map((h) => ({ role: h.role, text: h.content })),
        { role: "user", text: ctx.question, imageDataUrl: ctx.imageDataUrl },
      ]);
      if (answer?.trim()) return { answer: answer.trim(), providerMode: "live-llm" };
    }
  } catch (error) {
    console.warn("[AI Assistant] Remote LLM failed, using deterministic bilingual engine:", error);
  }

  return {
    answer: generateAgronomicAssistantFallback(ctx),
    providerMode: "agronomic-fallback",
  };
}

export type DiagnosisOutput = {
  likelyCondition: string;
  category: "disease" | "pest" | "nutrient_deficiency" | "healthy" | "unknown";
  confidence: number;
  severity: "low" | "moderate" | "high" | "unknown";
  explanation: string;
  immediateActions: string[];
  preventionSteps: string[];
  needsAgronomist: boolean;
  safetyNote: string;
  providerMode: "live-llm" | "agronomic-fallback";
};

const diagnosisSchemaObj = {
  name: "crop_diagnosis",
  strict: true,
  schema: {
    type: "object",
    properties: {
      likelyCondition: { type: "string" },
      category: { type: "string", enum: ["disease", "pest", "nutrient_deficiency", "healthy", "unknown"] },
      confidence: { type: "number", minimum: 0, maximum: 1 },
      severity: { type: "string", enum: ["low", "moderate", "high", "unknown"] },
      explanation: { type: "string" },
      immediateActions: { type: "array", items: { type: "string" } },
      preventionSteps: { type: "array", items: { type: "string" } },
      needsAgronomist: { type: "boolean" },
      safetyNote: { type: "string" },
    },
    required: ["likelyCondition", "category", "confidence", "severity", "explanation", "immediateActions", "preventionSteps", "needsAgronomist", "safetyNote"],
    additionalProperties: false,
  },
} as const;

export async function runCropDiagnosisAI(input: {
  imageDataUrl: string;
  crop: string;
  symptoms?: string;
  language: "English" | "Kannada" | "Hindi" | "Telugu" | "Tamil";
  visualHints?: { greenPct: number; yellowPct: number; brownSpotPct: number };
}): Promise<DiagnosisOutput> {
  const sys = `You are an agricultural crop-health assistant for smallholder farmers in India. Analyze the crop photo conservatively. Do not claim certainty from one image. Never prescribe banned/exact chemical dosages. Prefer sanitation, cultural practices, IPM, and agronomist review. Return all explanation and actions in ${input.language}.`;

  try {
    if (ENV.forgeApiKey) {
      const response = await invokeLLM({
        model: "gemini-3-flash-preview",
        messages: [
          { role: "system", content: sys },
          {
            role: "user",
            content: [
              { type: "text", text: `Crop: ${input.crop}. Farmer-reported symptoms: ${input.symptoms || "none provided"}.` },
              { type: "image_url", image_url: { url: input.imageDataUrl, detail: "auto" } },
            ],
          },
        ],
        response_format: { type: "json_schema", json_schema: diagnosisSchemaObj },
        max_tokens: 1100,
      });
      const raw = response.choices[0]?.message?.content;
      const parsed = JSON.parse(typeof raw === "string" ? raw : JSON.stringify(raw)) as Omit<DiagnosisOutput, "providerMode">;
      return { ...parsed, providerMode: "live-llm" };
    }
    if (ENV.geminiApiKey) {
      const raw = await callDirectGemini(
        [
          { role: "system", text: sys },
          {
            role: "user",
            text: `Crop: ${input.crop}. Farmer-reported symptoms: ${input.symptoms || "none provided"}. Return JSON matching schema.`,
            imageDataUrl: input.imageDataUrl,
          },
        ],
        diagnosisSchemaObj.schema as unknown as Record<string, unknown>,
      );
      if (raw) {
        const parsed = JSON.parse(raw) as Omit<DiagnosisOutput, "providerMode">;
        return { ...parsed, providerMode: "live-llm" };
      }
    }
    if (ENV.openaiApiKey) {
      const raw = await callDirectOpenAI([
        { role: "system", text: `${sys} Return strictly valid JSON with keys: likelyCondition, category, confidence, severity, explanation, immediateActions, preventionSteps, needsAgronomist, safetyNote.` },
        {
          role: "user",
          text: `Crop: ${input.crop}. Farmer-reported symptoms: ${input.symptoms || "none provided"}.`,
          imageDataUrl: input.imageDataUrl,
        },
      ]);
      if (raw) {
        const cleanJson = raw.replace(/^```json\s*/i, "").replace(/```\s*$/i, "").trim();
        const parsed = JSON.parse(cleanJson) as Omit<DiagnosisOutput, "providerMode">;
        return { ...parsed, providerMode: "live-llm" };
      }
    }
  } catch (error) {
    console.warn("[CropDiagnosis] Vision LLM unavailable, using visual/symptom fallback:", error);
  }

  const profile = resolveCropProfile(input.crop);
  const sym = (input.symptoms || "").toLowerCase();
  const hints = input.visualHints;
  const highYellow = (hints && hints.yellowPct > 18) || sym.includes("yellow") || sym.includes("pale") || sym.includes("ಹಳದಿ") || sym.includes("पील");
  const highBrown = (hints && hints.brownSpotPct > 10) || sym.includes("spot") || sym.includes("blight") || sym.includes("brown") || sym.includes("rot");
  const isPest = sym.includes("curl") || sym.includes("insect") || sym.includes("hole") || sym.includes("miner") || sym.includes("mite");

  if (isPest) {
    return {
      likelyCondition: `${profile.crop} Sap-Sucking Pest / Leaf Curl Suspected`,
      category: "pest",
      confidence: 0.66,
      severity: "moderate",
      explanation: `Reported symptoms match common vector/pest stress on ${profile.crop}. Notice: External Vision API key is not configured, so this check relies on symptom keywords & visual color profile.`,
      immediateActions: ["Inspect undersides of tender upper leaves with a hand lens.", "Install yellow/blue sticky traps at canopy height."],
      preventionSteps: ["Remove severely curled weed hosts on plot borders.", "Avoid broad-spectrum chemical sprays that kill beneficial ladybugs."],
      needsAgronomist: true,
      safetyNote: "This is a local visual/symptom screening check. Escalate to an agronomist before spraying.",
      providerMode: "agronomic-fallback",
    };
  }

  if (highBrown) {
    const d = profile.commonDiseases[0];
    return {
      likelyCondition: d?.name ?? `${profile.crop} Fungal Leaf Spot Suspected`,
      category: "disease",
      confidence: 0.64,
      severity: "moderate",
      explanation: `${hints ? `Leaf scan detected ~${hints.brownSpotPct}% dark/necrotic spot tones` : "Reported spots/blight symptoms"} consistent with ${d?.name ?? "early foliar blight"} on ${profile.crop}. (Running in local visual check mode without external Vision LLM key.)`,
      immediateActions: [
        "Prune and bag heavily spotted lower leaves away from the plot.",
        "Avoid overhead irrigation late in the afternoon so leaves stay dry overnight.",
      ],
      preventionSteps: [d?.prevention ?? "Increase plant spacing for airflow and mulch soil.", "Monitor adjacent rows after rainfall."],
      needsAgronomist: true,
      safetyNote: "Conservative rule-based assessment. Confirm with an agronomist via the Inbox button before applying fungicides.",
      providerMode: "agronomic-fallback",
    };
  }

  if (highYellow) {
    return {
      likelyCondition: `${profile.crop} Nitrogen / Chlorosis Stress Suspected`,
      category: "nutrient_deficiency",
      confidence: 0.62,
      severity: "low",
      explanation: `${hints ? `Image color check found ~${hints.yellowPct}% yellow-chlorotic leaf pixels` : "Reported yellowing"} often tied to nitrogen deficiency or temporary root saturation in ${profile.crop}. (Local check mode.)`,
      immediateActions: ["Check root-zone drainage to rule out waterlogging.", "Apply compost/vermicompost side-dressing if older leaves yellow first."],
      preventionSteps: ["Schedule balanced NPK split feeding matched to growth stage.", "Run a soil test before heavy urea top-dressing."],
      needsAgronomist: false,
      safetyNote: "Verify soil moisture before adding fertilizer to wet beds.",
      providerMode: "agronomic-fallback",
    };
  }

  return {
    likelyCondition: `${profile.crop} Foliage Appears Stable (First Check)`,
    category: "healthy",
    confidence: 0.72,
    severity: "low",
    explanation: `${hints ? `Leaf greenery index (${hints.greenPct}% healthy green foliage)` : "No strong blight or curl symptoms noted"} indicates generally healthy canopy vigor. (Local visual check mode.)`,
    immediateActions: ["Continue scouting lower leaves twice a week.", "Maintain scheduled irrigation thresholds."],
    preventionSteps: ["Keep crop beds weed-free and mulched.", "Re-scan if weather turns humid (>75%) for 48+ hours."],
    needsAgronomist: false,
    safetyNote: "AI/visual screening does not replace field inspection when conditions change rapidly.",
    providerMode: "agronomic-fallback",
  };
}
