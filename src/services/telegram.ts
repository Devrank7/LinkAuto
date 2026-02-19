import * as fs from "node:fs";
import * as path from "node:path";
import { AppConfig } from "../types/index.js";
import { log } from "../utils/logger.js";

export class TelegramSender {
  private botToken: string;
  private chatIds: string[];

  constructor(config: AppConfig) {
    this.botToken = config.telegramBotToken;
    this.chatIds = config.telegramChatIds;
  }

  async sendJsonFile(filePath: string, caption: string): Promise<void> {
    const fileBuffer = fs.readFileSync(filePath);
    const fileName = path.basename(filePath);

    for (const chatId of this.chatIds) {
      log.info(`Sending ${fileName} to Telegram chat ${chatId}...`);

      const formData = new FormData();
      formData.append("chat_id", chatId);
      formData.append("caption", caption.substring(0, 1024));
      formData.append(
        "document",
        new Blob([fileBuffer], { type: "application/json" }),
        fileName
      );

      const response = await fetch(
        `https://api.telegram.org/bot${this.botToken}/sendDocument`,
        { method: "POST", body: formData }
      );

      if (!response.ok) {
        const errorText = await response.text();
        log.error(
          `Telegram sendDocument failed for chat ${chatId}: ${errorText}`
        );
        throw new Error(`Telegram API error: ${response.status}`);
      }

      log.info(`  → Sent to chat ${chatId}`);

      // Small delay between sends to different chats
      if (this.chatIds.length > 1) {
        await new Promise((r) => setTimeout(r, 500));
      }
    }
  }

  async sendMessage(text: string): Promise<void> {
    for (const chatId of this.chatIds) {
      try {
        const response = await fetch(
          `https://api.telegram.org/bot${this.botToken}/sendMessage`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              chat_id: chatId,
              text,
              parse_mode: "Markdown",
            }),
          }
        );

        if (!response.ok) {
          log.warn(`Telegram sendMessage failed for chat ${chatId}`);
        }
      } catch (err) {
        log.warn(`Telegram sendMessage error for chat ${chatId}: ${err}`);
      }
    }
  }
}
