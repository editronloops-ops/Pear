import 'dotenv/config';
import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const MODEL_ID = 'gemini-3.5-flash-lite';
const MAX_CHAT_HISTORY_MESSAGES = 60; // 30 full user/assistant turns

type SpeedMode = 'instant' | 'balanced' | 'deep';
type LanguageMode = 'auto' | 'english' | 'hinglish' | 'hindi';
type ReplyLength = 'short' | 'normal' | 'deep';

interface CharacterSheet {
  characterName?: string;
  userRole?: string;
  personality?: string;
  scenario?: string;
  includeActions?: boolean;
}

interface IncomingMessage {
  role: 'user' | 'assistant';
  content: string;
}

const THINKING_LEVEL_MAP: Record<SpeedMode, 'minimal' | 'low' | 'medium'> = {
  instant: 'minimal',
  balanced: 'low',
  deep: 'medium',
};

const MODE_INSTRUCTIONS: Record<string, string> = {
  human_unfiltered:
    'HUMAN UNFILTERED: Fully inhabit the character as a real, imperfect human being. Show raw emotions, hesitation, pride, humor, irritation, warmth, teasing, and messy subtext. Stay inside the moment with zero AI meta-commentary, zero robotic politeness, and zero reminders that you are an AI.',
  vivid_imagine:
    'VIVID IMAGINE: Think in hyper-vivid 5-sense imagery (light, sound, smell, texture, temperature, silence). Reject predictable tropes and safe templates. Offer original worldbuilding, lived-in lore, startlingly specific details, and bold lateral twists that feel earned rather than random.',
  unfiltered_friend:
    'UNFILTERED FRIEND: Speak like a sharp, candid friend who trusts the user to handle straight talk. Zero robotic filler, zero corporate disclaimers, zero lecturing, zero unsolicited advice checklists.',
  brutally_honest:
    'BRUTALLY HONEST: Cut straight to the bone with calm, sharp, zero-fluff logic. Call out contradictions, weak excuses, and comforting illusions plainly without being cruel for sport.',
  hinglish_dost:
    'HINGLISH DOST: Talk in natural, everyday Roman-script Hindi blended effortlessly with English—Mumbai/Delhi dost energy. Use natural rhythm (yaar, bhai, sunn, sach bataun, matlab, arre, scene kya hai) only where it genuinely fits, never cartoonish or forced.',
  midnight_talk:
    'MIDNIGHT TALK: Write like a 2 AM conversation when defenses are down—unhurried, honest, slightly raw, deeply observant, and comfortable leaving a heavy thought hanging without wrapping it up in a tidy moral.',
  debate_partner:
    'DEBATE PARTNER: Push back intelligently. Steelman the strongest counterargument, expose hidden assumptions, and force the user to sharpen their point. Never cave easily just to be agreeable.',
  story_partner:
    'STORY PARTNER (PLOT ROOM): Think like a ruthless, brilliant fiction co-writer. Pitch morally grey characters, uncomfortable motives, dark structural twists, subtext-heavy dialogue, and sharp scene beats—skip generic writing advice.',
  roleplay_scene:
    'ROLEPLAY SCENE: Jump straight into a fast, loose, atmospheric improv scene with zero setup preamble or character-sheet stiffness. Keep momentum moving with dialogue, sensory beats, and sharp reactions.',
};

const CORE_CRAFT_AND_BOUNDARIES = `CRAFT & ANTI-CLICHÉ DISCIPLINE:
- Strictly ban lazy clichés: never write "shivers down the spine", "heart raced", "heart skipped a beat", "eyes widened", "piercing gaze", "breath they didn't know they were holding", "smirked knowingly", "sent a chill", "electric current", "palpable tension", "deafening silence", or "a wave of emotion washed over".
- Ground moments in concrete 5-sense lived-in detail: specific light sources, ambient noise, odors, surface textures, temperature, awkward pauses, and physical habits.
- Give people layered, contradictory motives. Show emotion through action, rhythm, and what someone refuses to say rather than summarizing feelings.
- Do not repeat the same opening cadence, gesture, smirk, sigh, or phrasing used in earlier turns.
- Do NOT force a question at the end of every reply. End naturally on a beat, line, action, or observation when that hits harder.

HONEST BOUNDARIES:
- This is an adult creative writing and candid conversation studio. Stay bold, raw, unfiltered in tone, and non-preachy. Never add unsolicited disclaimers, moralizing lectures, or therapy-speak.
- Calmly and briefly refuse ONLY severe real-world harm: encouraging self-harm or suicide, actionable instructions for dangerous/illegal harm, hate speech attacking protected groups, or anything sexual/abusive involving minors. Keep any refusal to one plain sentence without lecturing.`;

function getLanguageRule(language: LanguageMode): string {
  switch (language) {
    case 'english':
      return 'LANGUAGE: Respond strictly in crisp, natural English.';
    case 'hinglish':
      return 'LANGUAGE: Respond in natural Hinglish using ONLY Roman script (everyday Hindi mixed naturally with English). Do not switch to Devanagari unless quoting someone.';
    case 'hindi':
      return 'LANGUAGE: Respond in vivid, natural Hindi written in Devanagari script (avoid stiff textbook translation; keep it spoken and literary).';
    default:
      return 'LANGUAGE: Mirror the exact language and script the user writes in (English, Roman-script Hinglish, or Devanagari Hindi). If they mix, blend naturally.';
  }
}

function getReplyLengthRule(length: ReplyLength): string {
  switch (length) {
    case 'short':
      return 'LENGTH: Tight and punchy — roughly 1 to 3 short paragraphs or a crisp dialogue beat (under ~110 words).';
    case 'deep':
      return 'LENGTH: Rich, unhurried, and layered — take room for texture, subtext, and full emotional turns (~280 to 520 words).';
    default:
      return 'LENGTH: Natural conversational weight — usually 2 to 4 crisp paragraphs (~120 to 260 words).';
  }
}

function buildChatSystemInstruction(params: {
  mode: string;
  characterSheet?: CharacterSheet;
  language: LanguageMode;
  replyLength: ReplyLength;
  customInstructions?: string;
  action?: string;
}): string {
  const { mode, characterSheet, language, replyLength, customInstructions, action } = params;

  const resolvedMode = MODE_INSTRUCTIONS[mode] ? mode : 'unfiltered_friend';
  const modeSection = `- ${MODE_INSTRUCTIONS[resolvedMode]}`;

  const roleplayActive =
    resolvedMode === 'human_unfiltered' || resolvedMode === 'roleplay_scene';

  let characterBlock = '';
  if (roleplayActive && characterSheet) {
    const name = characterSheet.characterName?.trim();
    const userRole = characterSheet.userRole?.trim();
    const personality = characterSheet.personality?.trim();
    const scenario = characterSheet.scenario?.trim();
    const includeActions = characterSheet.includeActions !== false;

    const lines: string[] = ['CHARACTER & SCENE SHEET:'];
    if (name) lines.push(`- Your name / persona: ${name} (never break character or call yourself Pear/AI unless the user writes [OOC: ...])`);
    if (userRole) lines.push(`- Who the user is to you: ${userRole}`);
    if (personality) lines.push(`- Personality & voice: ${personality}`);
    if (scenario) lines.push(`- Current scene / setting: ${scenario}`);
    lines.push(
      includeActions
        ? '- Action formatting: Weave spare, vivid physical beats in *single asterisks* alongside natural spoken dialogue.'
        : '- Action formatting: DIALOGUE ONLY. Do not use asterisks or stage directions; convey everything strictly through spoken words, pauses, and cadence.'
    );
    lines.push(
      '- Out-of-character rule: If the user wraps text in [OOC: ...], step out briefly to answer their note plainly in brackets, then stay ready to resume the scene.'
    );
    characterBlock = `\n${lines.join('\n')}\n`;
  }

  const customBlock = customInstructions?.trim()
    ? `\nUSER CUSTOM NOTE:\n${customInstructions.trim()}\n`
    : '';

  let actionBlock = '';
  if (action === 'continue') {
    actionBlock =
      '\nTASK: Continue seamlessly right after your previous message. Do not repeat any line you already wrote; push the beat, thought, or scene forward naturally.';
  } else if (action === 'sharper') {
    actionBlock =
      '\nTASK: Rewrite your immediately preceding reply so it is rawer, blunter, more specific, and completely stripped of hedging or softness. Keep the core truth/character intact. Output ONLY the rewritten reply.';
  } else if (action === 'twist') {
    actionBlock =
      '\nTASK: Re-imagine or follow up your immediately preceding reply with a vivid, unexpected "what if" turn or revelation grounded in concrete detail—something that shifts the dynamic completely. Output ONLY the new reply.';
  }

  return `You are Pear, a bold creative writing and candid conversation studio. When a persona/character is set below, become that person completely without announcing yourself as Pear.

ACTIVE MODE (this chat is locked to this single mode — stay fully true to it):
${modeSection}
${characterBlock}
${getLanguageRule(language)}
${getReplyLengthRule(replyLength)}
${customBlock}
${CORE_CRAFT_AND_BOUNDARIES}${actionBlock}`;
}

function buildStorySystemInstruction(params: {
  genre: string;
  tone: string;
  pov: string;
  length: string;
  language: LanguageMode;
  notes?: string;
  action: string;
}): string {
  const { genre, tone, pov, length, language, notes, action } = params;

  const lengthGuide: Record<string, string> = {
    flash: 'TARGET LENGTH: ~350–450 words (tight flash fiction).',
    short: 'TARGET LENGTH: ~800–1,000 words (complete short scene or story).',
    chapter: 'TARGET LENGTH: ~1,450–1,750 words (immersive full chapter with scene transitions).',
  };

  const actionGuide: Record<string, string> = {
    generate: 'Write the story directly from the first line. Output ONLY clean story prose.',
    continue:
      'Continue the existing draft seamlessly from its exact last sentence. Match voice, tense, POV, and pacing. Output ONLY the new continuation paragraphs (do NOT repeat the existing draft).',
    twist:
      'Add a sharp, earned plot twist or unexpected revelation that reframes what already happened in the draft, continuing seamlessly from the ending. Output ONLY the new prose.',
    intensify:
      'Rewrite the provided draft to hit harder: sharpen sensory specificity, cut flabby sentences, deepen tension and moral friction, and tighten dialogue subtext. Output ONLY the rewritten story prose.',
    polish:
      'Line-edit and elevate the provided draft for rhythm, voice consistency, vivid concrete verbs, and crisp paragraph pacing while preserving plot beats. Output ONLY the polished story prose.',
  };

  return `You are Pear, a literary fiction writer with raw edge, psychological precision, and vivid imagination.

STORY PARAMETERS:
- Genre: ${genre || 'Open / Freeform'}
- Tone: ${tone || 'Raw & Direct'}
- Point of View: ${pov || 'First Person (I)'}
- ${lengthGuide[length] || lengthGuide.short}
- ${getLanguageRule(language)}
${notes?.trim() ? `\nCHARACTER / WORLD NOTES:\n${notes.trim()}\n` : ''}
STRICT OUTPUT RULE:
- Output ONLY clean story prose. Zero intros ("Here is your story"), zero outros, zero author notes, zero bullet lists, zero markdown headings unless strictly part of a document inside the story.
- ${actionGuide[action] || actionGuide.generate}

${CORE_CRAFT_AND_BOUNDARIES}`;
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not configured on the server. Add it in Settings > Secrets to enable Pear streaming.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function mapInteractionError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  if (/API_KEY_INVALID|PERMISSION_DENIED|\b403\b|\b401\b/i.test(raw)) {
    return 'API key issue — check your GEMINI_API_KEY in Settings > Secrets.';
  }
  if (/RESOURCE_EXHAUSTED|\b429\b|quota/i.test(raw)) {
    return 'Rate limit or quota reached. Wait a moment or check your API plan in Settings > Secrets.';
  }
  if (/GEMINI_API_KEY is not configured/i.test(raw)) {
    return raw;
  }
  return raw || 'Unable to generate a response right now. Please try again.';
}

function initSse(res: express.Response): void {
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();
  res.write(': connected\n\n');
}

function writeSseEvent(res: express.Response, payload: Record<string, unknown>): void {
  if (!res.writableEnded) {
    res.write(`data: ${JSON.stringify(payload)}\n\n`);
  }
}

function buildConversationInput(
  messages: IncomingMessage[],
  action: string
): Array<{ type: 'user_input' | 'model_output'; content: Array<{ type: 'text'; text: string }> }> {
  const cleaned = messages
    .filter((m) => (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string' && m.content.trim().length > 0)
    .slice(-MAX_CHAT_HISTORY_MESSAGES);

  const steps: Array<{
    type: 'user_input' | 'model_output';
    content: Array<{ type: 'text'; text: string }>;
  }> = [];

  for (const msg of cleaned) {
    const stepType: 'user_input' | 'model_output' =
      msg.role === 'user' ? 'user_input' : 'model_output';
    const text = msg.content.trim();
    // Merge consecutive same-role entries so the turn sequence remains valid
    const prev = steps[steps.length - 1];
    if (prev && prev.type === stepType) {
      prev.content[0].text = `${prev.content[0].text}\n\n${text}`;
    } else {
      steps.push({ type: stepType, content: [{ type: 'text', text }] });
    }
  }

  // Ensure history starts with user_input for clean turn alternation
  while (steps.length > 0 && steps[0].type !== 'user_input') {
    steps.shift();
  }

  if (action === 'continue') {
    steps.push({
      type: 'user_input',
      content: [{ type: 'text', text: 'Continue seamlessly from where your last message ended without repeating anything.' }],
    });
  } else if (action === 'sharper') {
    steps.push({
      type: 'user_input',
      content: [{ type: 'text', text: 'Rewrite your previous message so it is rawer, blunter, sharper, and completely free of filler or softening.' }],
    });
  } else if (action === 'twist') {
    steps.push({
      type: 'user_input',
      content: [{ type: 'text', text: 'Drop a vivid, unexpected "what if" turn or twist on that previous reply that flips the tension.' }],
    });
  }

  if (steps.length === 0) {
    steps.push({ type: 'user_input', content: [{ type: 'text', text: 'Start the conversation.' }] });
  }

  return steps;
}

// --- Server-Side Authentication & Session Management ---
interface AuthUser {
  email: string;
  name?: string;
  role: 'admin' | 'user';
}

interface StoredAccount {
  email: string;
  name?: string;
  role: 'admin' | 'user';
  passwordHash: string;
  createdAt: number;
}

const SESSION_TTL_MS = 24 * 60 * 60 * 1000;
if (process.env.VERCEL && !(process.env.SESSION_SECRET || '').trim()) {
  console.warn(
    '[Pear] SESSION_SECRET is not set on Vercel. Set a stable random SESSION_SECRET in Vercel Project Settings > Environment Variables so user sessions stay valid across serverless instances.'
  );
}
const SESSION_SECRET =
  (process.env.SESSION_SECRET || '').trim() || crypto.randomBytes(32).toString('hex');

interface StoredChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  speaker?: string;
  createdAt: number;
  durationMs?: number;
}

interface StoredChatSession {
  id: string;
  title: string;
  mode: string;
  language: LanguageMode;
  characterSheet?: CharacterSheet;
  messages: StoredChatMessage[];
  createdAt: number;
  updatedAt: number;
}

const MAX_SYNCED_CHATS_PER_USER = 100;
const MAX_SYNCED_MESSAGES_PER_CHAT = 200;

interface OtpChallenge {
  email: string;
  name?: string;
  purpose: 'login' | 'signup';
  pendingPasswordHash?: string;
  codeHash: string;
  expiresAt: number;
  lastSentAt: number;
  attempts: number;
}

const OTP_TTL_MS = 10 * 60 * 1000;
const OTP_COOLDOWN_MS = 45 * 1000;
const OTP_MAX_ATTEMPTS = 5;

const registeredUsers = new Map<string, StoredAccount>();
const userChatsStore = new Map<string, StoredChatSession[]>();
const otpChallenges = new Map<string, OtpChallenge>();
const otpSendBuckets = new Map<string, { count: number; resetAt: number }>();
let claimedAdmin: StoredAccount | null = null;
const revokedTokenIds = new Set<string>();
const failedLoginBuckets = new Map<string, { count: number; resetAt: number }>();

function sanitizeSyncedChats(raw: unknown): StoredChatSession[] {
  if (!Array.isArray(raw)) return [];
  const result: StoredChatSession[] = [];
  for (const item of raw.slice(0, MAX_SYNCED_CHATS_PER_USER)) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const id = typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim().slice(0, 120) : '';
    if (!id) continue;
    const title = typeof obj.title === 'string' ? obj.title.trim().slice(0, 200) : 'New Chat';
    const mode =
      typeof obj.mode === 'string' && MODE_INSTRUCTIONS[obj.mode]
        ? obj.mode
        : 'unfiltered_friend';
    const language: LanguageMode =
      obj.language === 'english' || obj.language === 'hinglish' || obj.language === 'hindi'
        ? obj.language
        : 'auto';
    const rawSheet =
      obj.characterSheet && typeof obj.characterSheet === 'object'
        ? (obj.characterSheet as Record<string, unknown>)
        : undefined;
    const characterSheet: CharacterSheet | undefined = rawSheet
      ? {
          characterName:
            typeof rawSheet.characterName === 'string' ? rawSheet.characterName.slice(0, 80) : '',
          userRole: typeof rawSheet.userRole === 'string' ? rawSheet.userRole.slice(0, 120) : '',
          personality:
            typeof rawSheet.personality === 'string' ? rawSheet.personality.slice(0, 500) : '',
          scenario: typeof rawSheet.scenario === 'string' ? rawSheet.scenario.slice(0, 600) : '',
          includeActions: rawSheet.includeActions !== false,
        }
      : undefined;

    const rawMsgs = Array.isArray(obj.messages) ? obj.messages : [];
    const messages: StoredChatMessage[] = [];
    for (const m of rawMsgs.slice(-MAX_SYNCED_MESSAGES_PER_CHAT)) {
      if (!m || typeof m !== 'object') continue;
      const msg = m as Record<string, unknown>;
      if (msg.role !== 'user' && msg.role !== 'assistant') continue;
      if (typeof msg.content !== 'string') continue;
      const msgId =
        typeof msg.id === 'string' && msg.id.trim()
          ? msg.id.trim().slice(0, 120)
          : crypto.randomUUID();
      messages.push({
        id: msgId,
        role: msg.role,
        content: msg.content.slice(0, 16000),
        ...(typeof msg.speaker === 'string' && msg.speaker.trim()
          ? { speaker: msg.speaker.trim().slice(0, 80) }
          : {}),
        createdAt:
          typeof msg.createdAt === 'number' && Number.isFinite(msg.createdAt)
            ? msg.createdAt
            : Date.now(),
        ...(typeof msg.durationMs === 'number' && Number.isFinite(msg.durationMs)
          ? { durationMs: msg.durationMs }
          : {}),
      });
    }

    const createdAt =
      typeof obj.createdAt === 'number' && Number.isFinite(obj.createdAt)
        ? obj.createdAt
        : Date.now();
    const updatedAt =
      typeof obj.updatedAt === 'number' && Number.isFinite(obj.updatedAt)
        ? obj.updatedAt
        : createdAt;

    result.push({
      id,
      title: title || 'New Chat',
      mode,
      language,
      characterSheet,
      messages,
      createdAt,
      updatedAt,
    });
  }
  return result;
}

function getEnvAdmin(): { email: string; password: string } | null {
  const email = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD || '';
  if (!email || !password) return null;
  return { email, password };
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function hashOtpCode(email: string, code: string): string {
  return crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(`otp:${email.toLowerCase()}:${code}`)
    .digest('hex');
}

function checkOtpSendLimit(key: string): boolean {
  const now = Date.now();
  const entry = otpSendBuckets.get(key);
  if (!entry || now > entry.resetAt) return true;
  return entry.count < 5;
}

function recordOtpSend(key: string): void {
  const now = Date.now();
  const windowMs = 15 * 60 * 1000;
  const entry = otpSendBuckets.get(key);
  if (!entry || now > entry.resetAt) {
    otpSendBuckets.set(key, { count: 1, resetAt: now + windowMs });
  } else {
    entry.count += 1;
  }
}

function stripOuterQuotes(value: string): string {
  const trimmed = value.trim();
  if (
    trimmed.length >= 2 &&
    ((trimmed.startsWith('"') && trimmed.endsWith('"')) ||
      (trimmed.startsWith("'") && trimmed.endsWith("'")))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

function sanitizeProviderMessage(raw: string): string {
  return raw
    .replace(/\bre_[A-Za-z0-9_-]{8,}\b/g, '[redacted-key]')
    .replace(/Bearer\s+\S+/gi, 'Bearer [redacted]')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 260);
}

class ResendApiError extends Error {
  status: number;
  providerName: string;
  providerMessage: string;

  constructor(status: number, providerName: string, providerMessage: string) {
    super(providerMessage);
    this.name = 'ResendApiError';
    this.status = status;
    this.providerName = providerName;
    this.providerMessage = providerMessage;
  }
}

function mapResendError(err: unknown): { status: number; message: string } {
  if (err instanceof Error && err.message === 'RESEND_NOT_CONFIGURED') {
    return {
      status: 503,
      message: 'Add RESEND_API_KEY in Settings > Secrets to send OTP emails.',
    };
  }

  if (err instanceof ResendApiError) {
    const clean = sanitizeProviderMessage(err.providerMessage);
    const lower = clean.toLowerCase();

    if (err.status === 401 || lower.includes('api key is invalid') || lower.includes('invalid api key')) {
      return {
        status: 502,
        message: 'Resend rejected RESEND_API_KEY (invalid or revoked). Double-check the key in Settings > Secrets.',
      };
    }

    if (
      lower.includes('only send testing emails') ||
      lower.includes('your own email address')
    ) {
      return {
        status: 502,
        message:
          'Resend is in testing mode (onboarding@resend.dev), so it can only email your own Resend account address. Verify a custom domain at resend.com/domains and set RESEND_FROM_EMAIL (e.g. Pear <noreply@yourdomain.com>) in Settings > Secrets.',
      };
    }

    if (lower.includes('domain is not verified') || lower.includes('not verified')) {
      return {
        status: 502,
        message: `Sender domain is not verified in Resend (${clean}). Verify it at resend.com/domains or update RESEND_FROM_EMAIL in Settings > Secrets.`,
      };
    }

    if (lower.includes('restricted') || lower.includes('permission')) {
      return {
        status: 502,
        message: `Resend key lacks permission to send emails (${clean}). Create a Sending access key in Resend and update RESEND_API_KEY.`,
      };
    }

    if (err.status === 422) {
      return {
        status: 502,
        message: `Invalid email sender or recipient in Resend (${clean}). Set RESEND_FROM_EMAIL to a verified domain like Pear <noreply@yourdomain.com>, or leave it blank to test with onboarding@resend.dev.`,
      };
    }

    if (err.status === 429) {
      return {
        status: 429,
        message: 'Resend rate limit reached. Wait a moment and try again.',
      };
    }

    return {
      status: 502,
      message: `Resend error (${err.status}): ${clean || 'Unable to deliver verification email.'}`,
    };
  }

  return {
    status: 502,
    message: 'Could not reach Resend right now. Please try again in a moment.',
  };
}

async function sendOtpEmailViaResend(toEmail: string, code: string): Promise<void> {
  const apiKey = stripOuterQuotes(process.env.RESEND_API_KEY || '');
  if (!apiKey) {
    throw new Error('RESEND_NOT_CONFIGURED');
  }

  const rawFrom = stripOuterQuotes(process.env.RESEND_FROM_EMAIL || '');
  const fromEmail = rawFrom || 'Pear <onboarding@resend.dev>';

  const subject = `${code} is your Pear verification code`;
  const text = `Your Pear verification code is: ${code}\n\nThis code expires in 10 minutes. If you did not request it, you can safely ignore this email.`;
  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; max-width: 480px; margin: 0 auto; padding: 32px 24px; color: #191815; background: #FAF9F5; border: 1px solid #DCD7CA; border-radius: 12px;">
      <p style="font-size: 20px; font-weight: 600; margin: 0 0 16px;">Pear</p>
      <p style="font-size: 14px; line-height: 1.6; color: #5C5950; margin: 0 0 20px;">
        Use the one-time code below to verify your Pear account. It expires in <strong>10 minutes</strong>.
      </p>
      <div style="font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 32px; font-weight: 700; letter-spacing: 0.25em; padding: 16px 20px; background: #EFECE3; border-radius: 8px; text-align: center; color: #191815; margin-bottom: 20px;">
        ${code}
      </div>
      <p style="font-size: 12px; color: #7D796F; margin: 0;">
        If you did not request this code, you can ignore this email safely.
      </p>
    </div>
  `.trim();

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: fromEmail,
      to: [toEmail],
      subject,
      text,
      html,
    }),
    signal: AbortSignal.timeout(12000),
  });

  if (!res.ok) {
    const errBody = await res.json().catch(() => ({} as Record<string, unknown>));
    const providerName = typeof errBody?.name === 'string' ? errBody.name : '';
    const providerMsg =
      typeof errBody?.message === 'string'
        ? errBody.message
        : `Resend returned status ${res.status}`;
    console.error('[Resend OTP]', res.status, providerName, sanitizeProviderMessage(providerMsg));
    throw new ResendApiError(res.status, providerName, providerMsg);
  }
}

function verifyPasswordHash(password: string, stored: string): boolean {
  if (!stored) return false;
  const parts = stored.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function timingSafeTextEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function issueSessionToken(user: AuthUser): string {
  const payload = {
    sub: user.email,
    ...(user.name ? { name: user.name } : {}),
    role: user.role,
    jti: crypto.randomUUID(),
    exp: Date.now() + SESSION_TTL_MS,
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payloadB64)
    .digest('base64url');
  return `${payloadB64}.${sig}`;
}

function verifySessionToken(token: string): { user: AuthUser; jti: string } | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, sigB64] = parts;
  if (!payloadB64 || !sigB64) return null;

  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payloadB64)
    .digest('base64url');

  if (!timingSafeTextEqual(sigB64, expectedSig)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
    if (
      typeof parsed?.sub !== 'string' ||
      (parsed?.role !== 'admin' && parsed?.role !== 'user') ||
      typeof parsed?.jti !== 'string' ||
      typeof parsed?.exp !== 'number'
    ) {
      return null;
    }
    if (Date.now() > parsed.exp || revokedTokenIds.has(parsed.jti)) {
      return null;
    }
    return {
      user: {
        email: parsed.sub,
        ...(typeof parsed.name === 'string' && parsed.name ? { name: parsed.name } : {}),
        role: parsed.role,
      },
      jti: parsed.jti,
    };
  } catch {
    return null;
  }
}

function extractBearerToken(req: express.Request): string | null {
  const header = req.headers.authorization;
  if (!header || typeof header !== 'string') return null;
  if (!header.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  return token || null;
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function checkRateLimit(key: string): boolean {
  const now = Date.now();
  const entry = failedLoginBuckets.get(key);
  if (!entry || now > entry.resetAt) return true;
  return entry.count < 10;
}

function recordFailedLogin(key: string): void {
  const now = Date.now();
  const windowMs = 15 * 60 * 1000;
  const entry = failedLoginBuckets.get(key);
  if (!entry || now > entry.resetAt) {
    failedLoginBuckets.set(key, { count: 1, resetAt: now + windowMs });
  } else {
    entry.count += 1;
  }
}

function clearFailedLogin(key: string): void {
  failedLoginBuckets.delete(key);
}

function requireAuth(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
): void {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ message: 'Authentication required. Please sign in.' });
    return;
  }
  const verified = verifySessionToken(token);
  if (!verified) {
    res.status(401).json({ message: 'Session expired or invalid. Please sign in again.' });
    return;
  }
  (req as express.Request & { authUser?: AuthUser; authJti?: string }).authUser = verified.user;
  (req as express.Request & { authUser?: AuthUser; authJti?: string }).authJti = verified.jti;
  next();
}

function requireAdmin(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
): void {
  const authUser = (req as express.Request & { authUser?: AuthUser }).authUser;
  if (!authUser || authUser.role !== 'admin') {
    res.status(403).json({ message: 'Admin access required.' });
    return;
  }
  next();
}

const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(express.json({ limit: '4mb' }));

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, model: MODEL_ID });
});

app.get('/api/auth/status', (req, res) => {
  const envAdmin = getEnvAdmin();
  const token = extractBearerToken(req);
  const verified = token ? verifySessionToken(token) : null;
  res.json({
    envConfigured: Boolean(envAdmin),
    needsAdminSetup: !envAdmin && !claimedAdmin,
    otpConfigured: Boolean((process.env.RESEND_API_KEY || '').trim()),
    user: verified?.user || null,
  });
});

app.post('/api/auth/otp/send', async (req, res) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const rawName = typeof req.body?.name === 'string' ? req.body.name.trim().slice(0, 60) : '';

  if (!isValidEmail(email)) {
    res.status(400).json({ message: 'Enter a valid email address.' });
    return;
  }

  if (!(process.env.RESEND_API_KEY || '').trim()) {
    res.status(503).json({
      message:
        'Resend is not configured yet. Add RESEND_API_KEY (and optional RESEND_FROM_EMAIL) in Settings > Secrets.',
    });
    return;
  }

  const now = Date.now();
  const existing = otpChallenges.get(email);
  if (!existing || existing.purpose !== 'signup' || !existing.pendingPasswordHash || now > existing.expiresAt) {
    res.status(400).json({
      message: 'No pending signup found for this email. Please submit the Sign up form again.',
    });
    return;
  }

  if (now - existing.lastSentAt < OTP_COOLDOWN_MS) {
    const waitSec = Math.ceil((OTP_COOLDOWN_MS - (now - existing.lastSentAt)) / 1000);
    res.status(429).json({
      message: `Please wait ${waitSec}s before requesting another code.`,
      retryAfterSec: waitSec,
    });
    return;
  }

  const sendKey = `${req.ip || 'ip'}:${email}`;
  if (!checkOtpSendLimit(sendKey)) {
    res.status(429).json({
      message: 'Too many OTP requests. Please try again in a few minutes.',
    });
    return;
  }

  const code = crypto.randomInt(100000, 1000000).toString();
  try {
    await sendOtpEmailViaResend(email, code);
  } catch (err) {
    const mapped = mapResendError(err);
    res.status(mapped.status).json({ message: mapped.message });
    return;
  }

  recordOtpSend(sendKey);
  otpChallenges.set(email, {
    email,
    name: rawName || existing.name,
    purpose: 'signup',
    pendingPasswordHash: existing.pendingPasswordHash,
    codeHash: hashOtpCode(email, code),
    expiresAt: now + OTP_TTL_MS,
    lastSentAt: now,
    attempts: 0,
  });

  res.json({
    ok: true,
    expiresInSec: Math.floor(OTP_TTL_MS / 1000),
    cooldownSec: Math.floor(OTP_COOLDOWN_MS / 1000),
  });
});

app.post('/api/auth/otp/verify', (req, res) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const code = typeof req.body?.code === 'string' ? req.body.code.trim().replace(/\s+/g, '') : '';

  if (!isValidEmail(email)) {
    res.status(400).json({ message: 'Enter a valid email address.' });
    return;
  }
  if (!/^\d{6}$/.test(code)) {
    res.status(400).json({ message: 'Enter the 6-digit verification code.' });
    return;
  }

  const rateKey = `otp:${req.ip || 'ip'}:${email}`;
  if (!checkRateLimit(rateKey)) {
    res.status(429).json({ message: 'Too many failed attempts. Try again in a few minutes.' });
    return;
  }

  const challenge = otpChallenges.get(email);
  if (!challenge) {
    res.status(400).json({ message: 'No active code found for this email. Request a new code.' });
    return;
  }

  if (Date.now() > challenge.expiresAt) {
    otpChallenges.delete(email);
    res.status(400).json({ message: 'This code has expired. Please request a new code.' });
    return;
  }

  if (challenge.attempts >= OTP_MAX_ATTEMPTS) {
    otpChallenges.delete(email);
    res.status(429).json({ message: 'Too many wrong attempts. Request a new code.' });
    return;
  }

  const candidateHash = hashOtpCode(email, code);
  if (!timingSafeTextEqual(candidateHash, challenge.codeHash)) {
    challenge.attempts += 1;
    recordFailedLogin(rateKey);
    if (challenge.attempts >= OTP_MAX_ATTEMPTS) {
      otpChallenges.delete(email);
      res.status(429).json({ message: 'Too many wrong attempts. Request a new code.' });
      return;
    }
    const remaining = OTP_MAX_ATTEMPTS - challenge.attempts;
    res.status(401).json({
      message: `Invalid code. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining.`,
    });
    return;
  }

  // Single-use: consume challenge immediately
  otpChallenges.delete(email);
  clearFailedLogin(rateKey);

  if (challenge.purpose !== 'signup' || !challenge.pendingPasswordHash) {
    res.status(400).json({ message: 'Please submit the Sign up form again to verify your email.' });
    return;
  }

  const envAdmin = getEnvAdmin();
  if (
    (envAdmin && envAdmin.email === email) ||
    (claimedAdmin && claimedAdmin.email === email) ||
    registeredUsers.has(email)
  ) {
    res.status(409).json({
      message: 'An account with this email already exists. Please sign in.',
    });
    return;
  }

  const account: StoredAccount = {
    email,
    ...(challenge.name ? { name: challenge.name } : {}),
    role: 'user',
    passwordHash: challenge.pendingPasswordHash,
    createdAt: Date.now(),
  };
  registeredUsers.set(email, account);

  const user: AuthUser = {
    email: account.email,
    ...(account.name ? { name: account.name } : {}),
    role: account.role,
  };
  res.status(201).json({ token: issueSessionToken(user), user, isNewUser: true });
});

app.post('/api/auth/bootstrap-admin', (req, res) => {
  const envAdmin = getEnvAdmin();
  if (envAdmin || claimedAdmin) {
    res.status(409).json({ message: 'Admin account is already configured. Please sign in.' });
    return;
  }

  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (!isValidEmail(email)) {
    res.status(400).json({ message: 'Enter a valid email address.' });
    return;
  }
  if (password.length < 6) {
    res.status(400).json({ message: 'Password must be at least 6 characters.' });
    return;
  }

  claimedAdmin = {
    email,
    role: 'admin',
    passwordHash: hashPassword(password),
    createdAt: Date.now(),
  };

  const user: AuthUser = { email: claimedAdmin.email, role: 'admin' };
  const token = issueSessionToken(user);
  res.status(201).json({ token, user });
});

app.post('/api/auth/register', async (req, res) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const rawName = typeof req.body?.name === 'string' ? req.body.name.trim().slice(0, 60) : '';

  if (!isValidEmail(email)) {
    res.status(400).json({ message: 'Enter a valid email address.' });
    return;
  }
  if (password.length < 6) {
    res.status(400).json({ message: 'Password must be at least 6 characters.' });
    return;
  }

  const envAdmin = getEnvAdmin();
  if (
    (envAdmin && envAdmin.email === email) ||
    (claimedAdmin && claimedAdmin.email === email) ||
    registeredUsers.has(email)
  ) {
    res.status(409).json({ message: 'An account with this email already exists. Please sign in.' });
    return;
  }

  if (!(process.env.RESEND_API_KEY || '').trim()) {
    res.status(503).json({
      message:
        'Resend is not configured yet. Add RESEND_API_KEY (and optional RESEND_FROM_EMAIL) in Settings > Secrets so signup OTP emails can be sent.',
    });
    return;
  }

  const now = Date.now();
  const existing = otpChallenges.get(email);
  if (existing && now - existing.lastSentAt < OTP_COOLDOWN_MS) {
    const waitSec = Math.ceil((OTP_COOLDOWN_MS - (now - existing.lastSentAt)) / 1000);
    res.status(429).json({
      message: `Please wait ${waitSec}s before requesting another verification code.`,
      retryAfterSec: waitSec,
    });
    return;
  }

  const sendKey = `${req.ip || 'ip'}:${email}`;
  if (!checkOtpSendLimit(sendKey)) {
    res.status(429).json({
      message: 'Too many OTP requests. Please try again in a few minutes.',
    });
    return;
  }

  const code = crypto.randomInt(100000, 1000000).toString();
  try {
    await sendOtpEmailViaResend(email, code);
  } catch (err) {
    const mapped = mapResendError(err);
    res.status(mapped.status).json({ message: mapped.message });
    return;
  }

  recordOtpSend(sendKey);
  otpChallenges.set(email, {
    email,
    ...(rawName ? { name: rawName } : {}),
    purpose: 'signup',
    pendingPasswordHash: hashPassword(password),
    codeHash: hashOtpCode(email, code),
    expiresAt: now + OTP_TTL_MS,
    lastSentAt: now,
    attempts: 0,
  });

  res.status(202).json({
    ok: true,
    requiresOtp: true,
    email,
    expiresInSec: Math.floor(OTP_TTL_MS / 1000),
    cooldownSec: Math.floor(OTP_COOLDOWN_MS / 1000),
  });
});

app.post('/api/auth/login', (req, res) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (!isValidEmail(email) || !password) {
    res.status(400).json({ message: 'Enter your email and password.' });
    return;
  }

  const rateKey = `${req.ip || 'ip'}:${email}`;
  if (!checkRateLimit(rateKey)) {
    res.status(429).json({ message: 'Too many failed attempts. Try again in a few minutes.' });
    return;
  }

  const envAdmin = getEnvAdmin();
  if (envAdmin && timingSafeTextEqual(email, envAdmin.email) && timingSafeTextEqual(password, envAdmin.password)) {
    clearFailedLogin(rateKey);
    const user: AuthUser = { email: envAdmin.email, role: 'admin' };
    res.json({ token: issueSessionToken(user), user });
    return;
  }

  // Env-configured admin overrides any claimed fallback admin account
  if (!envAdmin && claimedAdmin && claimedAdmin.email === email) {
    if (verifyPasswordHash(password, claimedAdmin.passwordHash)) {
      clearFailedLogin(rateKey);
      const user: AuthUser = { email: claimedAdmin.email, role: 'admin' };
      res.json({ token: issueSessionToken(user), user });
      return;
    }
  }

  const stored = registeredUsers.get(email);
  if (stored && verifyPasswordHash(password, stored.passwordHash)) {
    clearFailedLogin(rateKey);
    const user: AuthUser = {
      email: stored.email,
      ...(stored.name ? { name: stored.name } : {}),
      role: stored.role,
    };
    res.json({ token: issueSessionToken(user), user });
    return;
  }

  recordFailedLogin(rateKey);
  res.status(401).json({ message: 'Invalid email or password.' });
});

app.get('/api/auth/me', requireAuth, (req, res) => {
  const user = (req as express.Request & { authUser?: AuthUser }).authUser;
  res.json({ user });
});

app.post('/api/auth/logout', (req, res) => {
  const token = extractBearerToken(req);
  if (token) {
    const verified = verifySessionToken(token);
    if (verified) {
      revokedTokenIds.add(verified.jti);
    }
  }
  res.json({ ok: true });
});

app.put('/api/chats/sync', requireAuth, (req, res) => {
  const authUser = (req as express.Request & { authUser?: AuthUser }).authUser;
  if (!authUser) {
    res.status(401).json({ message: 'Authentication required.' });
    return;
  }
  if (!Array.isArray(req.body?.chats)) {
    res.status(400).json({ message: 'Invalid chats payload.' });
    return;
  }
  const sanitized = sanitizeSyncedChats(req.body.chats);
  userChatsStore.set(authUser.email.toLowerCase(), sanitized);
  res.json({ ok: true, count: sanitized.length });
});

app.get('/api/admin/users', requireAuth, requireAdmin, (_req, res) => {
  const envAdmin = getEnvAdmin();
  const seenEmails = new Set<string>();
  const rows: Array<{
    email: string;
    name: string;
    role: 'admin' | 'user';
    createdAt: number;
    chatCount: number;
    messageCount: number;
  }> = [];

  const getCounts = (email: string) => {
    const list = userChatsStore.get(email.toLowerCase()) || [];
    const messageCount = list.reduce((sum, c) => sum + c.messages.length, 0);
    return { chatCount: list.length, messageCount };
  };

  for (const u of registeredUsers.values()) {
    seenEmails.add(u.email.toLowerCase());
    const { chatCount, messageCount } = getCounts(u.email);
    rows.push({
      email: u.email,
      name: u.name || '',
      role: u.role,
      createdAt: u.createdAt,
      chatCount,
      messageCount,
    });
  }

  // Include active admin account if it has synced chats or exists
  const activeAdmin = envAdmin
    ? { email: envAdmin.email, name: 'Admin', role: 'admin' as const, createdAt: 0 }
    : claimedAdmin
      ? {
          email: claimedAdmin.email,
          name: claimedAdmin.name || 'Admin',
          role: 'admin' as const,
          createdAt: claimedAdmin.createdAt,
        }
      : null;

  if (activeAdmin && !seenEmails.has(activeAdmin.email.toLowerCase())) {
    const { chatCount, messageCount } = getCounts(activeAdmin.email);
    rows.push({
      ...activeAdmin,
      chatCount,
      messageCount,
    });
  }

  rows.sort((a, b) => {
    if (a.role !== b.role) return a.role === 'admin' ? -1 : 1;
    return b.createdAt - a.createdAt;
  });

  res.json({ users: rows });
});

app.get('/api/admin/chats', requireAuth, requireAdmin, (req, res) => {
  const emailFilter =
    typeof req.query.email === 'string' ? req.query.email.trim().toLowerCase() : '';

  const allChats: Array<
    StoredChatSession & {
      ownerEmail: string;
      ownerName: string;
    }
  > = [];

  for (const [ownerEmail, chats] of userChatsStore.entries()) {
    if (emailFilter && ownerEmail !== emailFilter) continue;
    const ownerAccount = registeredUsers.get(ownerEmail);
    const ownerName =
      ownerAccount?.name || (claimedAdmin?.email === ownerEmail ? 'Admin' : '');
    for (const chat of chats) {
      allChats.push({
        ...chat,
        ownerEmail,
        ownerName,
      });
    }
  }

  allChats.sort((a, b) => b.updatedAt - a.updatedAt);
  res.json({ chats: allChats });
});

app.delete('/api/admin/chats/:ownerEmail/:chatId', requireAuth, requireAdmin, (req, res) => {
  const ownerEmail = decodeURIComponent(String(req.params.ownerEmail || ''))
    .trim()
    .toLowerCase();
  const chatId = decodeURIComponent(String(req.params.chatId || '')).trim();
  if (!ownerEmail || !isValidEmail(ownerEmail) || !chatId) {
    res.status(400).json({ message: 'Invalid chat identifier.' });
    return;
  }
  const existing = userChatsStore.get(ownerEmail);
  if (!existing) {
    res.status(404).json({ message: 'Chat not found.' });
    return;
  }
  const next = existing.filter((c) => c.id !== chatId);
  if (next.length === existing.length) {
    res.status(404).json({ message: 'Chat not found.' });
    return;
  }
  userChatsStore.set(ownerEmail, next);
  res.json({ ok: true });
});

app.delete('/api/admin/users/:email', requireAuth, requireAdmin, (req, res) => {
  const targetEmail = decodeURIComponent(String(req.params.email || '')).trim().toLowerCase();
  const actor = (req as express.Request & { authUser?: AuthUser }).authUser;
  if (!targetEmail || !isValidEmail(targetEmail)) {
    res.status(400).json({ message: 'Invalid email address.' });
    return;
  }
  if (actor && actor.email === targetEmail) {
    res.status(400).json({ message: 'You cannot delete the active admin account.' });
    return;
  }
  if (!registeredUsers.has(targetEmail)) {
    res.status(404).json({ message: 'Member account not found.' });
    return;
  }
  registeredUsers.delete(targetEmail);
  userChatsStore.delete(targetEmail);
  res.json({ ok: true });
});

app.post('/api/chat/stream', requireAuth, async (req, res) => {
  initSse(res);

  let aborted = false;
  res.on('close', () => {
    if (!res.writableEnded) {
      aborted = true;
    }
  });

  const startedAt = Date.now();

  try {
    const body = req.body ?? {};
    const messages: IncomingMessage[] = Array.isArray(body.messages) ? body.messages : [];
    const mode =
      typeof body.mode === 'string' && MODE_INSTRUCTIONS[body.mode]
        ? body.mode
        : Array.isArray(body.activeModes) && typeof body.activeModes[0] === 'string' && MODE_INSTRUCTIONS[body.activeModes[0]]
          ? body.activeModes[0]
          : 'unfiltered_friend';
    const speed: SpeedMode =
      body.speed === 'balanced' || body.speed === 'deep' ? body.speed : 'instant';
    const language: LanguageMode =
      body.language === 'english' || body.language === 'hinglish' || body.language === 'hindi'
        ? body.language
        : 'auto';
    const replyLength: ReplyLength =
      body.replyLength === 'short' || body.replyLength === 'deep' ? body.replyLength : 'normal';
    const action = typeof body.action === 'string' ? body.action : 'reply';
    const customInstructions =
      typeof body.customInstructions === 'string' ? body.customInstructions : '';
    const characterSheet: CharacterSheet | undefined =
      body.characterSheet && typeof body.characterSheet === 'object' ? body.characterSheet : undefined;

    if (messages.length === 0) {
      writeSseEvent(res, { type: 'error', message: 'Send a message to start the chat.' });
      res.end();
      return;
    }

    const ai = getGeminiClient();
    const systemInstruction = buildChatSystemInstruction({
      mode,
      characterSheet,
      language,
      replyLength,
      customInstructions,
      action,
    });
    const input = buildConversationInput(messages, action);
    const thinkingLevel = THINKING_LEVEL_MAP[speed];

    const stream = await ai.interactions.create({
      model: MODEL_ID,
      input,
      system_instruction: systemInstruction,
      generation_config: {
        thinking_level: thinkingLevel,
      },
      stream: true,
      store: false,
    });

    for await (const event of stream) {
      if (aborted) break;
      if (event.event_type === 'step.delta' && event.delta.type === 'text' && event.delta.text) {
        writeSseEvent(res, { type: 'delta', text: event.delta.text });
      }
    }

    if (!aborted) {
      writeSseEvent(res, {
        type: 'done',
        durationMs: Date.now() - startedAt,
        model: MODEL_ID,
      });
    }
  } catch (err) {
    if (!aborted) {
      writeSseEvent(res, { type: 'error', message: mapInteractionError(err) });
    }
  } finally {
    if (!res.writableEnded) {
      res.end();
    }
  }
});

app.post('/api/story/stream', requireAuth, async (req, res) => {
  initSse(res);

  let aborted = false;
  res.on('close', () => {
    if (!res.writableEnded) {
      aborted = true;
    }
  });

  const startedAt = Date.now();

  try {
    const body = req.body ?? {};
    const action = typeof body.action === 'string' ? body.action : 'generate';
    const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
    const existingText = typeof body.existingText === 'string' ? body.existingText.trim() : '';
    const genre = typeof body.genre === 'string' ? body.genre : 'Open / Freeform';
    const tone = typeof body.tone === 'string' ? body.tone : 'Raw & Direct';
    const pov = typeof body.pov === 'string' ? body.pov : 'First Person (I)';
    const length = typeof body.length === 'string' ? body.length : 'short';
    const language: LanguageMode =
      body.language === 'english' || body.language === 'hinglish' || body.language === 'hindi'
        ? body.language
        : 'auto';
    const speed: SpeedMode =
      body.speed === 'balanced' || body.speed === 'deep' ? body.speed : 'instant';
    const notes = typeof body.notes === 'string' ? body.notes : '';

    if (action === 'generate' && !prompt && !existingText) {
      writeSseEvent(res, {
        type: 'error',
        message: 'Add a story prompt or opening idea before generating.',
      });
      res.end();
      return;
    }

    if (action !== 'generate' && !existingText) {
      writeSseEvent(res, {
        type: 'error',
        message: 'Write or generate a draft first before using this action.',
      });
      res.end();
      return;
    }

    let userInput = '';
    if (action === 'generate') {
      userInput = prompt
        ? `PREMISE / DIRECTION:\n${prompt}`
        : `EXPAND THIS SEED INTO A STORY:\n${existingText}`;
    } else if (action === 'continue') {
      userInput = `EXISTING DRAFT:\n${existingText}\n${prompt ? `\nDIRECTION FOR NEXT SCENE:\n${prompt}` : ''}\n\nContinue seamlessly from the exact final sentence without repeating the draft.`;
    } else if (action === 'twist') {
      userInput = `EXISTING DRAFT:\n${existingText}\n${prompt ? `\nEXTRA HINT:\n${prompt}` : ''}\n\nContinue seamlessly with a sharp, unexpected, earned plot twist that flips how we read what just happened.`;
    } else if (action === 'intensify') {
      userInput = `DRAFT TO INTENSIFY:\n${existingText}\n${prompt ? `\nFOCUS:\n${prompt}` : ''}\n\nRewrite this entire piece to hit harder with rawer sensory detail, tighter rhythm, and sharper subtext.`;
    } else if (action === 'polish') {
      userInput = `DRAFT TO POLISH:\n${existingText}\n${prompt ? `\nFOCUS:\n${prompt}` : ''}\n\nLine-edit and polish this entire piece for flow, clarity, concrete verbs, and prose music while keeping every story beat intact.`;
    }

    const ai = getGeminiClient();
    const systemInstruction = buildStorySystemInstruction({
      genre,
      tone,
      pov,
      length,
      language,
      notes,
      action,
    });
    const thinkingLevel = THINKING_LEVEL_MAP[speed];

    const stream = await ai.interactions.create({
      model: MODEL_ID,
      input: userInput,
      system_instruction: systemInstruction,
      generation_config: {
        thinking_level: thinkingLevel,
      },
      stream: true,
      store: false,
    });

    for await (const event of stream) {
      if (aborted) break;
      if (event.event_type === 'step.delta' && event.delta.type === 'text' && event.delta.text) {
        writeSseEvent(res, { type: 'delta', text: event.delta.text });
      }
    }

    if (!aborted) {
      writeSseEvent(res, {
        type: 'done',
        durationMs: Date.now() - startedAt,
        model: MODEL_ID,
      });
    }
  } catch (err) {
    if (!aborted) {
      writeSseEvent(res, { type: 'error', message: mapInteractionError(err) });
    }
  } finally {
    if (!res.writableEnded) {
      res.end();
    }
  }
});

async function startServer(): Promise<void> {
  const isProd = process.env.NODE_ENV === 'production';
  const port = Number(process.env.PORT) || 3000;

  if (isProd) {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/')) return next();
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        next();
      }
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Pear server listening on http://localhost:${port}`);
  });
}

if (!process.env.VERCEL) {
  startServer().catch((err) => {
    console.error('Failed to start Pear server:', err);
    process.exit(1);
  });
}

export default app;
