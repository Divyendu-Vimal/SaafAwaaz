import type { Lang } from "./types";

// Three sentences read aloud to create "My voice". Each is long enough to give
// the voice model about ten seconds of speech, with a good spread of sounds.
const SENTENCES: Record<Lang, string[]> = {
  en: [
    "Hello, I am calling to book an appointment for tomorrow morning. Could you please tell me what time would suit you best?",
    "My home is near the big park, just behind the bus stand. I would like two plates of food delivered there this evening.",
    "Thank you very much for your help, I really appreciate it. Please call me back later when you are free to talk.",
  ],
  hi: [
    "नमस्ते, मैं कल सुबह का अपॉइंटमेंट लेने के लिए फ़ोन कर रहा हूँ। क्या आप बता सकते हैं कि कौन सा समय ठीक रहेगा?",
    "मेरा घर बड़े पार्क के पास है, बस स्टैंड के ठीक पीछे। आज शाम को वहाँ दो थाली खाना भेज दीजिए।",
    "आपकी मदद के लिए बहुत-बहुत धन्यवाद, मुझे बहुत अच्छा लगा। जब आप खाली हों तो मुझे वापस फ़ोन कीजिए।",
  ],
  both: [
    "Namaste, mujhe kal subah ka appointment book karna hai. Kya aap bata sakte hain ki kaunsa time theek rahega?",
    "Mera ghar bade park ke paas hai, bus stand ke theek peeche. Aaj shaam ko wahan do plate khana bhej dijiye.",
    "Aapki help ke liye bahut bahut thank you, mujhe accha laga. Jab aap free hon toh mujhe wapas call kijiye.",
  ],
};

export const voiceSentences = (lang: Lang) => SENTENCES[lang];
