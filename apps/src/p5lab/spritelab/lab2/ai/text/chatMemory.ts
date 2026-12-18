// The chat history behind the memory blocks. Without them every ask AI
// block is its own conversation, which is how the lab works by default.

export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

// Enough for a short back-and-forth without crowding out the question.
export const MAX_REMEMBERED_MESSAGES = 10;

export class ChatMemory {
  private limit = 0;
  private messages: ChatMessage[] = [];

  // A question and its answer are two messages. 0 turns memory off.
  keepLast(count: unknown): void {
    const requested = Math.round(Number(count));
    this.limit = Number.isFinite(requested)
      ? Math.min(Math.max(requested, 0), MAX_REMEMBERED_MESSAGES)
      : 0;
    this.trim();
  }

  clear(): void {
    this.messages = [];
  }

  remember(question: string, answer: string): void {
    if (!this.limit) {
      return;
    }
    this.messages.push(
      {role: 'user', content: question},
      {role: 'assistant', content: answer}
    );
    this.trim();
  }

  get history(): ChatMessage[] {
    return [...this.messages];
  }

  private trim(): void {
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
