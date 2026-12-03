// One adaptive generation's Langfuse trace, relayed through Rails. The
// browser is the only party that sees the whole gateway call, so it reports
// the outcome; Rails supplies the user and bounds the payload. The id is
// minted here so the caller has it before the relay answers, and posting
// never blocks or fails the caller.

import HttpClient from '@cdo/apps/util/HttpClient';

import {
  countAdaptive,
  httpStatus,
  reportAdaptiveError,
} from '../../observability';

const TRACE_URL = '/adaptive/traces';
const MAX_ERROR_MESSAGE_LENGTH = 1_000;

/** Trace names Rails accepts; each is one kind of shell generation. */
export type TraceName =
  | 'adaptive-instructions'
  | 'adaptive-validation'
  | 'adaptive-effort'
  | 'adaptive-project';

export type TraceOutcome = 'success' | 'schema_mismatch' | 'error';

/** Flat context Rails allowlists onto the trace, such as pathway and step ids. */
export type TraceMetadata = {
  [key: string]: string | number | boolean | undefined;
};

export interface TraceUsage {
  input?: number;
  output?: number;
  total?: number;
}

/** A Langfuse prompt version, which links the generation that compiled it. */
export interface LangfusePromptRef {
  name: string;
  version: number;
}

export interface TraceStart {
  name: TraceName;
  /** The adaptive level, which Rails checks access against. */
  levelId: number | null;
  model: string;
  prompt: string;
  metadata: TraceMetadata;
  langfusePrompt?: LangfusePromptRef;
}

export interface TraceEnd {
  outcome: TraceOutcome;
  /** The parsed output, or the ill-fitting raw output on a schema mismatch. */
  output?: unknown;
  usage?: TraceUsage;
  errorMessage?: string;
  /** The gateway's response id, for finding the call in its logs. */
  responseId?: string;
}

export interface Trace {
  /** 32 hex characters. */
  traceId: string;
  /** Relays the call's outcome. Fire-and-forget. */
  end(details: TraceEnd): void;
}

interface TracePayload extends Omit<TraceEnd, 'responseId'> {
  traceId: string;
  traceName: TraceName;
  levelId: number | null;
  model: string;
  prompt: string;
  /** Epoch milliseconds. */
  startedAt: number;
  endedAt: number;
  metadata: TraceMetadata;
  langfusePrompt?: LangfusePromptRef;
}

/** Starts timing a generation under a fresh trace id. */
export function startTrace(start: TraceStart): Trace {
  const traceId = newTraceId();
  const startedAt = Date.now();
  return {
    traceId,
    end: ({outcome, output, usage, errorMessage, responseId}) => {
      void postTrace({
        traceId,
        traceName: start.name,
        levelId: start.levelId,
        model: start.model,
        prompt: start.prompt,
        output,
        outcome,
        usage,
        errorMessage: errorMessage?.slice(0, MAX_ERROR_MESSAGE_LENGTH),
        startedAt,
        endedAt: Date.now(),
        metadata: {...start.metadata, responseId},
        langfusePrompt: start.langfusePrompt,
      });
    },
  };
}

// Not crypto.randomUUID: jsdom lacks it, so the unit tests would have to mock it.
function newTraceId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
}

// A failed post is reported, never thrown.
async function postTrace(payload: TracePayload): Promise<void> {
  try {
    await HttpClient.post(TRACE_URL, JSON.stringify(payload), true, {
      'Content-Type': 'application/json',
    });
    countAdaptive('Adaptive.TracePost', {Outcome: 'ok'});
  } catch (error) {
    const status = httpStatus(error);
    countAdaptive('Adaptive.TracePost', {Outcome: 'error', Status: status});
    reportAdaptiveError('Adaptive trace post failed', error, {
      traceId: payload.traceId,
      status,
    });
  }
}
