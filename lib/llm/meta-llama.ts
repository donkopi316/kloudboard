import { createOpenAI } from "@ai-sdk/openai";

const DEFAULT_MODEL = "meta-llama/llama-3.1-8b-instruct";

export const metaLlama = createOpenAI({
  apiKey: process.env.OPENROUTER_API_KEY,
  baseURL: process.env.OPENROUTER_BASE_URL || "https://openrouter.ai/api/v1",
});

export const metaLlamaModelName = process.env.META_LLAMAA_MODEL || DEFAULT_MODEL;

