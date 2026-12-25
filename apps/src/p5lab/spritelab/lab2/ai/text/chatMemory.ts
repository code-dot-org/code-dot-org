export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

// The limit counts exchanges: a question and its answer together.
export const MAX_REMEMBERED_EXCHANGES = 10;

const MESSAGES_PER_EXCHANGE = 2;

export class ChatMemory {
  private limit = 0;
  private messages: ChatMessage[] = [];

  // 0 turns memory off.
  setMemoryLimit(exchanges: unknown): void {
    const requested = Math.round(Number(exchanges));
    this.limit = Number.isFinite(requested)
      ? Math.min(Math.max(requested, 0), MAX_REMEMBERED_EXCHANGES)
      : 0;
    this.truncateHistoryToLimit();
  }

  clearHistory(): void {
    this.messages = [];
  }

  storeMessages(question: string, answer: string): void {
    if (!this.limit) {
      return;
    }
    this.messages.push(
      {role: 'user', content: question},
      {role: 'assistant', content: answer}
    );
    this.truncateHistoryToLimit();
  }

  get history(): ChatMessage[] {
    return [...this.messages];
  }

  private truncateHistoryToLimit(): void {
    const extra = this.messages.length - this.limit * MESSAGES_PER_EXCHANGE;
    if (extra > 0) {
      this.messages = this.messages.slice(extra);
    }
  }
}
