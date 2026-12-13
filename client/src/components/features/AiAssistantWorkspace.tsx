import { FormEvent, useRef, useState } from "react";
import { Bot, Camera, ImagePlus, MessageSquarePlus, Mic, MicOff, Send, SendToBack, Volume2 } from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";

type Language = "English" | "Kannada" | "Hindi" | "Telugu" | "Tamil";

interface AiAssistantWorkspaceProps {
  crop: string;
  stage: string;
  soilMoisture: number;
  threshold: number;
  recommendation: string;
  temperature: number;
  rainProbability: number;
  preferredLanguage: Language;
  onOpenInbox?: () => void;
}

export default function AiAssistantWorkspace({
  crop,
  stage,
  soilMoisture,
  threshold,
  recommendation,
  temperature,
  rainProbability,
  preferredLanguage,
  onOpenInbox,
}: AiAssistantWorkspaceProps) {
  const [selectedConvId, setSelectedConvId] = useState<number | null>(null);
  const [language, setLanguage] = useState<Language>(preferredLanguage);
  const [question, setQuestion] = useState("");
  const [imageDataUrl, setImageDataUrl] = useState<string | null>(null);
  const [recording, setRecording] = useState(false);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const utils = trpc.useUtils();
  const convQuery = trpc.assistant.conversations.useQuery();
  const activeConvId = selectedConvId ?? (convQuery.data?.[0]?.id ? Number(convQuery.data[0].id) : null);

  const messagesQuery = trpc.assistant.messages.useQuery(
    { conversationId: activeConvId ?? 0 },
    { enabled: Boolean(activeConvId) },
  );

  const createConvMutation = trpc.assistant.createConversation.useMutation({
    onSuccess: (conv) => {
      const id = Number((conv as Record<string, unknown>)?.id);
      if (id) setSelectedConvId(id);
      void utils.assistant.conversations.invalidate();
    },
  });

  const askMutation = trpc.assistant.ask.useMutation({
    onSuccess: (res) => {
      setQuestion("");
      setImageDataUrl(null);
      if (res.conversationId) setSelectedConvId(res.conversationId);
      void utils.assistant.conversations.invalidate();
      void utils.assistant.messages.invalidate();
    },
    onError: (err) => toast.error(err.message || "Assistant could not reply"),
  });

  const escalateMutation = trpc.assistant.escalate.useMutation({
    onSuccess: (res) => {
      toast.success(res.message);
      void utils.assistant.inbox.invalidate();
    },
    onError: (err) => toast.error(err.message),
  });

  const transcribeMutation = trpc.assistant.transcribeAudio.useMutation({
    onSuccess: (res) => {
      if (res.text) setQuestion((prev) => (prev ? `${prev} ${res.text}` : res.text));
      else toast.info("Could not detect clear speech — try speaking closer to the mic.");
    },
    onError: (err) => toast.error(err.message),
  });

  const speak = (text: string) => {
    if (!("speechSynthesis" in window)) {
      toast.error("Voice playback is not supported in this browser.");
      return;
    }
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    const codeMap: Record<Language, string> = {
      English: "en-IN",
      Kannada: "kn-IN",
      Hindi: "hi-IN",
      Telugu: "te-IN",
      Tamil: "ta-IN",
    };
    utter.lang = codeMap[language];
    window.speechSynthesis.speak(utter);
  };

  const toggleVoiceInput = async () => {
    if (recording && recorderRef.current) {
      recorderRef.current.stop();
      setRecording(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      const chunks: BlobPart[] = [];
      rec.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunks, { type: "audio/webm" });
        const reader = new FileReader();
        reader.onload = () => {
          if (typeof reader.result === "string") {
            transcribeMutation.mutate({ audioDataUrl: reader.result, language });
          }
        };
        reader.readAsDataURL(blob);
      };
      recorderRef.current = rec;
      rec.start();
      setRecording(true);
      toast.info("Listening... click mic again to transcribe.");
    } catch {
      toast.error("Microphone permission denied.");
    }
  };

  const handleImagePick = (file?: File) => {
    if (!file) return;
    if (file.size > 7 * 1024 * 1024) {
      toast.error("Choose a leaf/crop photo under 7 MB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") setImageDataUrl(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleSend = (e: FormEvent) => {
    e.preventDefault();
    const clean = question.trim();
    if (!clean) return;
    askMutation.mutate({
      conversationId: activeConvId ?? undefined,
      question: clean,
      language,
      crop,
      stage,
      soilMoisture,
      threshold,
      recommendation,
      temperature,
      rainProbability,
      ...(imageDataUrl ? { imageDataUrl } : {}),
    });
  };

  const quickPrompts: Record<Language, string[]> = {
    English: [
      "My tomato leaves are turning yellow. What should I do?",
      "Should I irrigate today based on soil moisture?",
      "Suggest organic & NPK fertilizer schedule for this stage",
      "Which crop gives better profit with limited borewell water?",
    ],
    Kannada: [
      "ನನ್ನ ಟೊಮೆಟೊ ಎಲೆಗಳು ಹಳದಿಯಾಗುತ್ತಿವೆ. ಏನು ಮಾಡಬೇಕು?",
      "ಇಂದಿನ ತೇವಾಂಶಕ್ಕೆ ನೀರು ಕೊಡಬೇಕೇ?",
      "ಈ ಹಂತಕ್ಕೆ ಸೂಕ್ತ ರಸಗೊಬ್ಬರ ಸಲಹೆ ಕೊಡಿ",
    ],
    Hindi: [
      "मेरे टमाटर की पत्तियां पीली हो रही हैं। क्या करूं?",
      "आज सिंचाई करना सही रहेगा या नहीं?",
      "इस फसल के लिए खाद और NPK की सही सलाह दें",
    ],
    Telugu: ["నా టమోటా ఆకులు పసుపు రంగులోకి మారుతున్నాయి. ఏం చేయాలి?", "ఈరోజు నీరు పెట్టాలా?"],
    Tamil: ["என் தக்காளி இலைகள் மஞ்சளாக மாறுகின்றன. என்ன செய்ய வேண்டும்?", "இன்று நீர்ப்பாசனம் செய்யலாமா?"],
  };

  const messages = (messagesQuery.data ?? []) as Array<{
    id: number;
    role: "user" | "assistant";
    content: string;
    imageUrl?: string | null;
    providerMode?: string;
    createdAt: string;
  }>;

  return (
    <div className="ecosystem-workspace-grid">
      <aside className="soft-panel" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
          <strong>Conversations</strong>
          <button
            type="button"
            className="primary-btn small-btn"
            onClick={() =>
              createConvMutation.mutate({
                title: `${crop} Advisory (${new Date().toLocaleDateString()})`,
                language,
                cropContext: crop,
              })
            }
          >
            <MessageSquarePlus size={14} /> New Chat
          </button>
        </div>

        <label className="field-label">
          <span>Assistant Language</span>
          <select value={language} onChange={(e) => setLanguage(e.target.value as Language)}>
            <option value="English">English</option>
            <option value="Kannada">ಕನ್ನಡ (Kannada)</option>
            <option value="Hindi">हिन्दी (Hindi)</option>
            <option value="Telugu">తెలుగు (Telugu)</option>
            <option value="Tamil">தமிழ் (Tamil)</option>
          </select>
        </label>

        <div className="conv-list">
          {(convQuery.data ?? []).map((c: Record<string, unknown>) => {
            const cid = Number(c.id);
            return (
              <button
                key={cid}
                type="button"
                className={`conv-item ${activeConvId === cid ? "is-active" : ""}`}
                onClick={() => setSelectedConvId(cid)}
              >
                <strong>{String(c.title)}</strong>
                <small>{String(c.language)} · {String(c.cropContext || crop)}</small>
              </button>
            );
          })}
          {!convQuery.data?.length && (
            <p className="muted-note">Ask your first question on the right — your conversation history is saved automatically.</p>
          )}
        </div>

        {onOpenInbox && (
          <button type="button" className="ghost-btn" onClick={onOpenInbox}>
            <SendToBack size={14} /> Agronomist Inbox
          </button>
        )}
      </aside>

      <section className="soft-panel" style={{ display: "flex", flexDirection: "column", gap: 14, minHeight: 520 }}>
        <div className="card-header">
          <div>
            <h3>AI Agriculture Assistant</h3>
            <small>
              Context: {crop} ({stage}) · Moisture {soilMoisture}% · Rain {rainProbability}% · Advisory tool (not a lab diagnosis)
            </small>
          </div>
          <span className="pill-badge">Multilingual + Voice + Photo</span>
        </div>

        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          {(quickPrompts[language] ?? quickPrompts.English).map((prompt) => (
            <button
              key={prompt}
              type="button"
              className="chip-btn"
              onClick={() => setQuestion(prompt)}
            >
              {prompt}
            </button>
          ))}
        </div>

        <div className="chat-thread-box" style={{ flex: 1, minHeight: 280, maxHeight: 420, overflowY: "auto", display: "flex", flexDirection: "column", gap: 10 }}>
          {messages.length === 0 ? (
            <div className="empty-state-box">
              <Bot size={28} />
              <strong>Ask Namma Rytha AI anything about your farm</strong>
              <p>Type in {language}, tap the microphone to speak, or attach a crop photo to get clear step-by-step guidance.</p>
            </div>
          ) : (
            messages.map((m) => (
              <div key={m.id} className={`chat-bubble ${m.role === "user" ? "is-user" : "is-assistant"}`}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, marginBottom: 4 }}>
                  <small><strong>{m.role === "user" ? "You" : "Namma Rytha AI"}</strong></small>
                  {m.role === "assistant" && (
                    <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                      <span className="micro-tag">{m.providerMode === "live-llm" ? "Vision/LLM" : "Agronomic Guide"}</span>
                      <button type="button" className="icon-chip" aria-label="Read aloud" onClick={() => speak(m.content)}>
                        <Volume2 size={13} />
                      </button>
                    </div>
                  )}
                </div>
                {m.imageUrl && (
                  <img src={m.imageUrl} alt="Uploaded crop leaf" style={{ maxWidth: 180, borderRadius: 10, marginBottom: 6 }} />
                )}
                <p style={{ margin: 0, whiteSpace: "pre-wrap" }}>{m.content}</p>
              </div>
            ))
          )}
        </div>

        {imageDataUrl && (
          <div style={{ display: "flex", alignItems: "center", gap: 10, padding: 8, borderRadius: 10, background: "var(--green-soft)" }}>
            <img src={imageDataUrl} alt="Selected crop photo" style={{ width: 48, height: 48, objectFit: "cover", borderRadius: 8 }} />
            <small>Crop photo attached — AI will include visual symptom guidance.</small>
            <button type="button" className="ghost-btn small-btn" onClick={() => setImageDataUrl(null)}>Remove</button>
          </div>
        )}

        <form onSubmit={handleSend} style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <input
            ref={fileRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            style={{ display: "none" }}
            onChange={(e) => handleImagePick(e.target.files?.[0])}
          />
          <button type="button" className="ghost-btn" title="Attach crop photo" onClick={() => fileRef.current?.click()}>
            <ImagePlus size={16} /> <Camera size={14} />
          </button>
          <button
            type="button"
            className={`ghost-btn ${recording ? "is-recording" : ""}`}
            title="Voice question"
            onClick={toggleVoiceInput}
            disabled={transcribeMutation.isPending}
          >
            {recording ? <MicOff size={16} /> : <Mic size={16} />}
          </button>
          <input
            type="text"
            style={{ flex: 1, minWidth: 220 }}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder={`Ask in ${language} about leaves, fertilizer, irrigation, or prices...`}
          />
          <button type="submit" className="primary-btn" disabled={askMutation.isPending || !question.trim()}>
            <Send size={15} /> {askMutation.isPending ? "Thinking..." : "Ask AI"}
          </button>
          <button
            type="button"
            className="ghost-btn"
            disabled={escalateMutation.isPending || !question.trim()}
            onClick={() =>
              escalateMutation.mutate({
                question: question.trim(),
                crop,
                language,
                ...(imageDataUrl ? { imageDataUrl } : {}),
              })
            }
          >
            Ask Agronomist
          </button>
        </form>
      </section>
    </div>
  );
}
