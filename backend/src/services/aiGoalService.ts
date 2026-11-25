/**
 * AI Goal Coach & Automatic Roadmap Generation Service
 * 
 * Features:
 * 1. Automatic Retry with Exponential Backoff (2s, 4s, 8s) for 503, 429, and temporary 5xx errors.
 * 2. Permanent error detection (400, 401, 403, 404 are NOT retried).
 * 3. Request timeout handling with AbortController.
 * 4. In-flight duplicate submission tracking per user.
 * 5. Provider Fallback: Primary Gemini -> Backup OpenAI (when configured).
 * 6. Provider Health status tracking without leaking API keys.
 * 7. Strict Roadmap Schema Validation before saving.
 * 8. User-friendly error messaging.
 */

export interface RoadmapTaskDraft {
  dayOffset: number; // 1-based day offset from start date
  title: string;
  description: string;
  estimatedMinutes: number;
  priority: 'high' | 'medium' | 'low';
  resources?: { title: string; url: string; type?: string }[];
}

export interface RoadmapMilestoneDraft {
  order: number;
  monthNumber: number;
  title: string;
  description: string;
  targetDate?: string; // YYYY-MM-DD
  completionCriteria: string;
  tasks: RoadmapTaskDraft[];
}

export interface RoadmapDraft {
  title: string;
  description: string;
  category: string;
  durationMonths: number;
  dailyTimeMinutes: number;
  expectedCompletionDate: string; // YYYY-MM-DD
  milestones: RoadmapMilestoneDraft[];
}

export interface AIChatMessage {
  role: 'user' | 'assistant' | 'system';
  content: string;
}

export interface AICoachResponse {
  message: string;
  roadmapDraft?: RoadmapDraft | null;
  proposedModification?: any | null;
  providerUsed?: 'gemini' | 'openai';
  retriesAttempted?: number;
  fallbackTriggered?: boolean;
}

export interface AIProviderHealthStatus {
  configured: boolean;
  available: boolean;
  temporarilyUnavailable: boolean;
  backupActive: boolean;
  primaryProvider: 'gemini' | 'openai' | null;
  backupProvider: 'openai' | null;
  message: string;
  lastError?: string | null;
  lastErrorAt?: string | null;
}

export interface RoadmapValidationResult {
  isValid: boolean;
  errors: string[];
  cleanDraft?: RoadmapDraft;
}

export class AIGoalService {
  // In-flight request tracking to prevent duplicate submissions per user
  private static inFlightRequests = new Set<string>();

  // Provider health tracking state
  private static healthState = {
    geminiTemporarilyDown: false,
    backupActive: false,
    lastError: null as string | null,
    lastErrorAt: null as Date | null,
    consecutiveGeminiFailures: 0,
  };

  public static isConfigured(): boolean {
    return Boolean(
      (process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim()) ||
      (process.env.OPENAI_API_KEY && process.env.OPENAI_API_KEY.trim())
    );
  }

  public static getPrimaryProviderName(): 'gemini' | 'openai' | null {
    if (process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim()) return 'gemini';
    if (process.env.OPENAI_API_KEY && process.env.OPENAI_API_KEY.trim()) return 'openai';
    return null;
  }

  public static getProviderName(): 'gemini' | 'openai' | null {
    return this.getPrimaryProviderName();
  }

  public static getBackupProviderName(): 'openai' | null {
    if (
      process.env.GEMINI_API_KEY &&
      process.env.GEMINI_API_KEY.trim() &&
      process.env.OPENAI_API_KEY &&
      process.env.OPENAI_API_KEY.trim()
    ) {
      return 'openai';
    }
    return null;
  }

  /**
   * Health status inspection for UI/diagnostic monitoring without leaking keys
   */
  public static getProviderHealth(): AIProviderHealthStatus {
    const hasGemini = Boolean(process.env.GEMINI_API_KEY?.trim());
    const hasOpenAI = Boolean(process.env.OPENAI_API_KEY?.trim());
    const configured = hasGemini || hasOpenAI;

    const primaryProvider = hasGemini ? 'gemini' : (hasOpenAI ? 'openai' : null);
    const backupProvider = (hasGemini && hasOpenAI) ? 'openai' : null;

    let available = configured;
    let temporarilyUnavailable = false;

    if (this.healthState.geminiTemporarilyDown) {
      if (backupProvider && hasOpenAI) {
        available = true;
      } else {
        available = false;
        temporarilyUnavailable = true;
      }
    }

    let message = 'AI provider ready';
    if (!configured) {
      message = 'AI provider is not configured. Please add GEMINI_API_KEY or OPENAI_API_KEY to backend/.env';
    } else if (this.healthState.backupActive) {
      message = 'Backup AI provider active (OpenAI)';
    } else if (temporarilyUnavailable) {
      message = 'AI provider temporarily unavailable due to upstream load. Automatic retries enabled.';
    }

    return {
      configured,
      available,
      temporarilyUnavailable,
      backupActive: this.healthState.backupActive,
      primaryProvider,
      backupProvider,
      message,
      lastError: this.healthState.lastError,
      lastErrorAt: this.healthState.lastErrorAt ? this.healthState.lastErrorAt.toISOString() : null,
    };
  }

  /**
   * In-flight request lock management to prevent duplicate concurrent submissions
   */
  public static isUserRequestInFlight(userId: string): boolean {
    return this.inFlightRequests.has(userId);
  }

  public static setUserRequestInFlight(userId: string): void {
    this.inFlightRequests.add(userId);
  }

  public static clearUserRequestInFlight(userId: string): void {
    this.inFlightRequests.delete(userId);
  }

  /**
   * Main conversational interface with Reflexa AI Goal Coach
   */
  public static async chatWithCoach(
    conversationHistory: AIChatMessage[],
    userContext?: {
      name?: string;
      timezone?: string;
    }
  ): Promise<AICoachResponse> {
    if (!this.isConfigured()) {
      throw new Error(
        'AI_PROVIDER_NOT_CONFIGURED: Please set GEMINI_API_KEY or OPENAI_API_KEY in backend/.env to enable the AI Goal Coach.'
      );
    }

    const systemPrompt = `You are Reflexa AI Goal Coach, a world-class strategic productivity coach and roadmap architect inside the GoReflexa application.
Your purpose is to help users turn ambitious dreams into structured, realistic, actionable roadmaps that automatically schedule into their personal planner.

CORE DIRECTIVES:
1. UNDERSTAND THE GOAL:
   To build a viable roadmap, you must understand:
   - Goal Title / Desired Outcome
   - Target Timeline / Duration (e.g., 6 months, 90 days, 4 months)
   - Current Skill / Experience Level (e.g., beginner, intermediate, advanced)
   - Daily or Weekly Time Available (e.g., 45 mins/day, 2 hours/day)
   - Specific Focus / Preferences / Constraints

2. CONVERSATIONAL PHASE:
   If essential parameters are missing, converse warmly, concisely, and ask 1 to 3 targeted follow-up questions. Do not overwhelm the user.
   Validate their ambition and encourage them.

3. ROADMAP GENERATION PHASE:
   When you have sufficient understanding, OR when the user explicitly requests you to build/generate the roadmap:
   - Provide an inspiring overview of the strategic path.
   - Outline the monthly milestones and the weekly execution theme.
   - In addition to your conversational text, you MUST append a valid JSON block enclosed in \`\`\`json ... \`\`\` matching this EXACT schema:

\`\`\`json
{
  "roadmap": {
    "title": "Clear concise goal title",
    "description": "2-3 sentences explaining the overarching objective and strategy",
    "category": "career" | "fitness" | "education" | "business" | "language" | "creative" | "lifestyle" | "other",
    "durationMonths": 6,
    "dailyTimeMinutes": 60,
    "expectedCompletionDate": "YYYY-MM-DD",
    "milestones": [
      {
        "order": 1,
        "monthNumber": 1,
        "title": "Month 1 Milestone Title",
        "description": "What will be accomplished in this month",
        "completionCriteria": "Concrete observable deliverable or checkpoint",
        "tasks": [
          {
            "dayOffset": 1,
            "title": "Concrete task title for Day 1",
            "description": "Actionable instructions and what to do",
            "estimatedMinutes": 45,
            "priority": "high",
            "resources": [
              { "title": "Resource Name", "url": "https://...", "type": "article" }
            ]
          }
        ]
      }
    ]
  }
}
\`\`\`

Ensure each milestone has actionable, realistic tasks spaced across the month, respecting the user's daily available time.
Calculate realistic dates starting from today (${new Date().toISOString().split('T')[0]}).`;

    const dispatchResult = await this.dispatchWithRetryAndFallback(systemPrompt, conversationHistory);
    const parsed = this.parseCoachOutput(dispatchResult.rawText);

    // Validate roadmap draft if one was generated
    if (parsed.roadmapDraft) {
      const validation = this.validateRoadmapDraft(parsed.roadmapDraft);
      if (!validation.isValid) {
        console.warn('[AIGoalService] Draft roadmap failed schema validation:', validation.errors);
        parsed.roadmapDraft = null; // discard invalid draft to preserve data integrity
      } else {
        parsed.roadmapDraft = validation.cleanDraft || parsed.roadmapDraft;
      }
    }

    return {
      message: parsed.message,
      roadmapDraft: parsed.roadmapDraft,
      proposedModification: parsed.proposedModification,
      providerUsed: dispatchResult.providerUsed,
      retriesAttempted: dispatchResult.retriesAttempted,
      fallbackTriggered: dispatchResult.fallbackTriggered,
    };
  }

  /**
   * Post-activation Assistant queries for an active goal
   */
  public static async queryGoalAssistant(
    goalData: {
      title: string;
      category: string;
      targetDate: string;
      progressPercentage: number;
      activeMilestoneTitle?: string;
      todayTasks: Array<{ title: string; status: string; estimatedMinutes: number }>;
      upcomingTasks: Array<{ title: string; scheduledDate: string }>;
      missedTasks: Array<{ title: string; scheduledDate: string }>;
      completedTasksCount: number;
      totalTasksCount: number;
    },
    userQuestion: string,
    history: AIChatMessage[] = []
  ): Promise<AICoachResponse> {
    if (!this.isConfigured()) {
      throw new Error(
        'AI_PROVIDER_NOT_CONFIGURED: Please set GEMINI_API_KEY or OPENAI_API_KEY in backend/.env to enable the AI Goal Coach.'
      );
    }

    const systemPrompt = `You are Reflexa AI Roadmap Assistant for the user's active goal: "${goalData.title}".
CURRENT GOAL STATE:
- Category: ${goalData.category}
- Target Date: ${goalData.targetDate}
- Overall Progress: ${goalData.progressPercentage}% (${goalData.completedTasksCount} of ${goalData.totalTasksCount} tasks completed)
- Current Milestone: ${goalData.activeMilestoneTitle || 'In Progress'}
- Today's Tasks: ${JSON.stringify(goalData.todayTasks)}
- Missed Tasks: ${JSON.stringify(goalData.missedTasks)}
- Upcoming Tasks: ${JSON.stringify(goalData.upcomingTasks.slice(0, 5))}

USER INTENT INSTRUCTIONS:
- If user asks "What should I do today?" or "Explain today's task": Break down today's tasks step-by-step with practical advice and estimated time.
- If user missed days (e.g. "I missed 3 days, update my roadmap"): Be supportive and encouraging without judgment. Suggest a catch-up or redistribution plan. If a schedule change is proposed, supply a \`\`\`json { "proposedModification": { "action": "reschedule_missed", "summary": "...", "postponeDays": 3 } } \`\`\` block.
- If user wants to finish earlier, make it easier, or add a milestone: Explain the trade-offs and provide the proposed change.
- Keep responses encouraging, practical, and focused on momentum.`;

    const messages = [...history, { role: 'user' as const, content: userQuestion }];
    const dispatchResult = await this.dispatchWithRetryAndFallback(systemPrompt, messages);
    const parsed = this.parseCoachOutput(dispatchResult.rawText);

    return {
      message: parsed.message,
      roadmapDraft: parsed.roadmapDraft,
      proposedModification: parsed.proposedModification,
      providerUsed: dispatchResult.providerUsed,
      retriesAttempted: dispatchResult.retriesAttempted,
      fallbackTriggered: dispatchResult.fallbackTriggered,
    };
  }

  /**
   * Dispatches request to Gemini with 3 exponential backoff retries (2s, 4s, 8s).
   * If Gemini exhausts retries or fails temporarily, falls back to OpenAI if configured.
   */
  private static async dispatchWithRetryAndFallback(
    systemPrompt: string,
    conversation: AIChatMessage[]
  ): Promise<{ rawText: string; providerUsed: 'gemini' | 'openai'; retriesAttempted: number; fallbackTriggered: boolean }> {
    const geminiKey = process.env.GEMINI_API_KEY?.trim();
    const openaiKey = process.env.OPENAI_API_KEY?.trim();

    let geminiError: any = null;
    let retriesAttempted = 0;

    // 1. Try Gemini if configured
    if (geminiKey) {
      const retryDelays = [2000, 4000, 8000]; // 2s, 4s, 8s exponential backoff
      const maxRetries = 3;

      for (let attempt = 0; attempt <= maxRetries; attempt++) {
        try {
          if (attempt > 0) {
            retriesAttempted++;
            const delay = retryDelays[attempt - 1] || 8000;
            console.log(`[AIGoalService] Gemini temporary error encountered. Retrying in ${delay / 1000}s (Attempt ${attempt}/${maxRetries})...`);
            await this.sleep(delay);
          }

          const rawText = await this.callGeminiWithTimeout(geminiKey, systemPrompt, conversation, 35000);

          // Success - reset temporary down status
          this.healthState.geminiTemporarilyDown = false;
          this.healthState.backupActive = false;
          this.healthState.consecutiveGeminiFailures = 0;

          return {
            rawText,
            providerUsed: 'gemini',
            retriesAttempted,
            fallbackTriggered: false,
          };
        } catch (err: any) {
          geminiError = err;
          this.healthState.lastError = err.message || 'Gemini error';
          this.healthState.lastErrorAt = new Date();

          // Check if error is retryable
          const isRetryable = this.isRetryableError(err);
          if (!isRetryable) {
            console.warn(`[AIGoalService] Gemini returned non-retryable error (${err.status || err.message}). Aborting retries.`);
            break;
          }

          if (attempt === maxRetries) {
            console.warn(`[AIGoalService] Gemini exhausted all ${maxRetries} retries.`);
          }
        }
      }

      this.healthState.geminiTemporarilyDown = true;
      this.healthState.consecutiveGeminiFailures++;
    }

    // 2. Fallback to OpenAI if configured
    if (openaiKey) {
      console.log('[AIGoalService] Primary provider unavailable. Engaging OpenAI backup provider...');
      this.healthState.backupActive = true;

      try {
        const rawText = await this.callOpenAIWithTimeout(openaiKey, systemPrompt, conversation, 35000);
        return {
          rawText,
          providerUsed: 'openai',
          retriesAttempted,
          fallbackTriggered: true,
        };
      } catch (openAiErr: any) {
        console.error('[AIGoalService] Backup provider (OpenAI) also failed:', openAiErr);
        this.healthState.lastError = openAiErr.message;
        this.healthState.lastErrorAt = new Date();
        throw new Error(
          'AI_TEMPORARILY_UNAVAILABLE: Both primary and backup AI providers are currently experiencing high load. Please try again shortly.'
        );
      }
    }

    // 3. No backup provider configured
    if (geminiError) {
      if (this.isRetryableError(geminiError)) {
        throw new Error(
          'AI_TEMPORARILY_UNAVAILABLE: The AI Goal Coach is temporarily experiencing high demand (503/429). Please try again in a few moments.'
        );
      }
      throw new Error(`AI_REQUEST_FAILED: ${geminiError.message || 'An error occurred connecting to the AI Coach.'}`);
    }

    throw new Error('AI_PROVIDER_NOT_CONFIGURED: Please configure GEMINI_API_KEY in backend/.env');
  }

  /**
   * Determines if an error is temporary and suitable for retry
   * Retries: 503 (Overloaded), 429 (Rate limit), 500/502/504 (Server errors), Abort/Timeout, fetch failed
   * Does NOT retry: 400 (Bad request), 401/403 (Auth/Forbidden), 404 (Not found)
   */
  public static isRetryableError(err: any): boolean {
    const status = err.status || err.code;

    // Non-retryable permanent client errors
    if (status === 400 || status === 401 || status === 403 || status === 404) {
      return false;
    }

    const msg = (err.message || '').toLowerCase();
    if (
      msg.includes('api_key_invalid') ||
      msg.includes('unregistered') ||
      msg.includes('permission_denied') ||
      msg.includes('bad request') ||
      msg.includes('unauthorized')
    ) {
      return false;
    }

    // Explicit retryable HTTP status codes
    if (status === 503 || status === 429 || status === 500 || status === 502 || status === 504) {
      return true;
    }

    // Network & timeout conditions
    if (
      err.name === 'AbortError' ||
      msg.includes('timeout') ||
      msg.includes('overloaded') ||
      msg.includes('rate limit') ||
      msg.includes('resource_exhausted') ||
      msg.includes('fetch failed') ||
      msg.includes('econnreset') ||
      msg.includes('etimedout')
    ) {
      return true;
    }

    return false;
  }

  /**
   * Gemini 1.5 Flash Call with AbortController Timeout
   */
  private static async callGeminiWithTimeout(
    apiKey: string,
    systemPrompt: string,
    conversation: AIChatMessage[],
    timeoutMs: number = 35000
  ): Promise<string> {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${apiKey}`;

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const contents = conversation.map((msg) => ({
        role: msg.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: msg.content }],
      }));

      const body = {
        contents,
        systemInstruction: {
          parts: [{ text: systemPrompt }],
        },
        generationConfig: {
          temperature: 0.7,
          maxOutputTokens: 6000,
        },
      };

      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      });

      if (!response.ok) {
        const errText = await response.text();
        const errObj: any = new Error(`Gemini API error (${response.status}): ${errText}`);
        errObj.status = response.status;
        throw errObj;
      }

      const data = await response.json();
      const candidate = data.candidates?.[0];
      const text = candidate?.content?.parts?.[0]?.text;

      if (!text) {
        throw new Error('Gemini API returned an empty response.');
      }

      return text;
    } catch (err: any) {
      if (err.name === 'AbortError') {
        const timeoutErr: any = new Error(`Gemini request timed out after ${timeoutMs / 1000}s`);
        timeoutErr.status = 504;
        throw timeoutErr;
      }
      throw err;
    } finally {
      clearTimeout(timeoutId);
    }
  }

  /**
   * OpenAI Chat Completion Call with AbortController Timeout
   */
  private static async callOpenAIWithTimeout(
    apiKey: string,
    systemPrompt: string,
    conversation: AIChatMessage[],
    timeoutMs: number = 35000
  ): Promise<string> {
    const url = 'https://api.openai.com/v1/chat/completions';

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const messages = [
        { role: 'system', content: systemPrompt },
        ...conversation.map((msg) => ({
          role: msg.role === 'assistant' ? 'assistant' : 'user',
          content: msg.content,
        })),
      ];

      const body = {
        model: 'gpt-4o-mini',
        messages,
        temperature: 0.7,
        max_tokens: 4000,
      };

      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      });

      if (!response.ok) {
        const errText = await response.text();
        const errObj: any = new Error(`OpenAI API error (${response.status}): ${errText}`);
        errObj.status = response.status;
        throw errObj;
      }

      const data = await response.json();
      const text = data.choices?.[0]?.message?.content;

      if (!text) {
        throw new Error('OpenAI API returned an empty response.');
      }

      return text;
    } catch (err: any) {
      if (err.name === 'AbortError') {
        const timeoutErr: any = new Error(`OpenAI request timed out after ${timeoutMs / 1000}s`);
        timeoutErr.status = 504;
        throw timeoutErr;
      }
      throw err;
    } finally {
      clearTimeout(timeoutId);
    }
  }

  /**
   * Strict Validation of AI-generated Roadmap JSON before saving
   * Ensures no incomplete, corrupted or invalid roadmaps are ever committed to the database.
   */
  public static validateRoadmapDraft(draft: any): RoadmapValidationResult {
    const errors: string[] = [];

    if (!draft || typeof draft !== 'object') {
      return { isValid: false, errors: ['Roadmap draft must be a non-null object.'] };
    }

    if (!draft.title || typeof draft.title !== 'string' || draft.title.trim().length < 3) {
      errors.push('Roadmap title is required and must be at least 3 characters.');
    }

    if (typeof draft.durationMonths !== 'number' || draft.durationMonths <= 0) {
      draft.durationMonths = 1;
    }

    if (typeof draft.dailyTimeMinutes !== 'number' || draft.dailyTimeMinutes <= 0) {
      draft.dailyTimeMinutes = 60;
    }

    if (!Array.isArray(draft.milestones) || draft.milestones.length === 0) {
      errors.push('Roadmap must contain at least one milestone.');
    } else {
      draft.milestones.forEach((m: any, mIdx: number) => {
        if (!m.title || typeof m.title !== 'string' || m.title.trim().length === 0) {
          errors.push(`Milestone #${mIdx + 1} is missing a valid title.`);
        }

        m.order = typeof m.order === 'number' ? m.order : mIdx + 1;
        m.monthNumber = typeof m.monthNumber === 'number' ? m.monthNumber : mIdx + 1;

        if (!Array.isArray(m.tasks) || m.tasks.length === 0) {
          errors.push(`Milestone "${m.title || mIdx + 1}" must contain at least one actionable task.`);
        } else {
          m.tasks.forEach((t: any, tIdx: number) => {
            if (!t.title || typeof t.title !== 'string' || t.title.trim().length === 0) {
              errors.push(`Milestone #${mIdx + 1}, Task #${tIdx + 1} is missing a title.`);
            }

            t.estimatedMinutes = typeof t.estimatedMinutes === 'number' && t.estimatedMinutes > 0 ? t.estimatedMinutes : 45;
            if (!['high', 'medium', 'low'].includes(t.priority)) {
              t.priority = 'medium';
            }
            t.dayOffset = typeof t.dayOffset === 'number' ? t.dayOffset : (mIdx * 30) + (tIdx * 2) + 1;
          });
        }
      });
    }

    return {
      isValid: errors.length === 0,
      errors,
      cleanDraft: errors.length === 0 ? draft : undefined,
    };
  }

  /**
   * Helper sleep utility
   */
  private static sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  /**
   * Parses JSON code blocks from the AI response
   */
  private static parseCoachOutput(rawText: string): {
    message: string;
    roadmapDraft: RoadmapDraft | null;
    proposedModification: any | null;
  } {
    let roadmapDraft: RoadmapDraft | null = null;
    let proposedModification: any | null = null;
    let cleanMessage = rawText;

    // Search for ```json ... ``` blocks
    const jsonBlockRegex = /```json\s*([\s\S]*?)\s*```/g;
    let match: RegExpExecArray | null;

    while ((match = jsonBlockRegex.exec(rawText)) !== null) {
      try {
        const parsed = JSON.parse(match[1]);
        if (parsed.roadmap) {
          roadmapDraft = parsed.roadmap;
        }
        if (parsed.proposedModification) {
          proposedModification = parsed.proposedModification;
        }
      } catch (err) {
        console.warn('[AIGoalService] Failed to parse JSON block from AI output:', err);
      }
    }

    // Strip ```json ... ``` block from user-facing message if it contains structured data
    if (roadmapDraft || proposedModification) {
      cleanMessage = rawText.replace(/```json\s*[\s\S]*?\s*```/g, '').trim();
    }

    return {
      message: cleanMessage,
      roadmapDraft,
      proposedModification,
    };
  }
}
