// The chat history behind the memory blocks. Without them every ask AI
// block is its own conversation.

export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

export const MAX_REMEMBERED_MESSAGES = 10;

export class ChatMemory {
  private limit = 0;
  private messages: ChatMessage[] = [];

  // A question and its answer are two messages. 0 turns memory off.
  setMemoryLimit(count: unknown): void {
    const requested = Math.round(Number(count));
    this.limit = Number.isFinite(requested)
      ? Math.min(Math.max(requested, 0), MAX_REMEMBERED_MESSAGES)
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
    const extra = this.messages.length - this.limit;
    if (extra > 0) {
      this.messages = this.messages.slice(extra);
    }
    // An answer with no question above it reads as a reply to nothing.
    if (this.messages[0]?.role === 'assistant') {
      this.messages.shift();
    }
  }
}
