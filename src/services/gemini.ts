import { GoogleGenAI } from "@google/genai";
import { AppConfig } from "../types/index.js";
import { log } from "../utils/logger.js";

export class GeminiClient {
  private ai: GoogleGenAI;
  private model: string;

  constructor(config: AppConfig) {
    this.ai = new GoogleGenAI({ apiKey: config.geminiApiKey });
    this.model = config.geminiModel;
  }

  async generate(prompt: string): Promise<string> {
    log.debug(`Gemini request (${prompt.length} chars)`);

    const response = await this.ai.models.generateContent({
      model: this.model,
      contents: prompt,
    });

    const text = response.text;
    if (!text) throw new Error("Gemini returned empty response");

    log.debug(`Gemini response (${text.length} chars)`);
    return text;
  }
}
