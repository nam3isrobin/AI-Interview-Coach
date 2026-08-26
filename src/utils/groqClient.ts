import Groq from "groq-sdk";

export const groq = new Groq({ apiKey: process.env.GROQ_API_KEY || "dummy" });
export const CHAT_MODEL = "qwen/qwen3.6-27b";
