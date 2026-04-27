import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Bot } from 'grammy';

@Injectable()
export class TelegramClient {
  private readonly enabled: boolean;
  private readonly hasToken: boolean;
  private readonly chatId: string | null;
  private readonly bot: Bot | null;

  constructor(private readonly configService: ConfigService) {
    const enabledFlag =
      (this.configService.get<string>('TELEGRAM_ENABLED') ?? 'false').toLowerCase() === 'true';
    const token = this.configService.get<string>('TELEGRAM_BOT_TOKEN') ?? null;
    const chatId = this.configService.get<string>('TELEGRAM_CHAT_ID') ?? null;

    this.enabled = enabledFlag;
    this.hasToken = Boolean(token);
    this.chatId = chatId;
    this.bot = enabledFlag && token ? new Bot(token) : null;
  }

  isReady(): boolean {
    return this.enabled && this.bot !== null && this.chatId !== null;
  }

  async sendSignalAlert(message: string): Promise<void> {
    if (!this.isReady() || this.bot === null || this.chatId === null) {
      throw new Error(this.getNotReadyReason());
    }

    await this.bot.api.sendMessage(this.chatId, message);
  }

  async sendMessage(message: string): Promise<void> {
    if (!this.isReady() || this.bot === null || this.chatId === null) {
      throw new Error(this.getNotReadyReason());
    }

    await this.bot.api.sendMessage(this.chatId, message, {
      link_preview_options: {
        is_disabled: true,
      },
    });
  }

  private getNotReadyReason(): string {
    const reasons: string[] = [];

    if (!this.enabled) {
      reasons.push('TELEGRAM_ENABLED is false');
    }
    if (!this.hasToken) {
      reasons.push('TELEGRAM_BOT_TOKEN is missing');
    }
    if (!this.chatId) {
      reasons.push('TELEGRAM_CHAT_ID is missing');
    }

    if (reasons.length === 0) {
      return 'telegram is not ready';
    }

    return `telegram is not configured: ${reasons.join(', ')}`;
  }
}
