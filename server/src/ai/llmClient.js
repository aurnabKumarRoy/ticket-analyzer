'use strict';

const config = require('../config');
const logger = require('../utils/logger');
const { tryParseJson } = require('../utils/json');
const { UpstreamError, TimeoutError } = require('../errors/AppError');

/**
 * Tiny OpenAI-compatible chat-completions client. Vendor-agnostic and
 * dependency-free. Supports OpenAI, Groq, Mistral, OpenRouter, etc.
 * Returns the raw model content plus token usage metadata.
 */

const hasCredentials = () => Boolean(config.llm.apiKey);

const detectProvider = (baseUrl) => {
  const url = (baseUrl || '').toLowerCase();
  if (url.includes('groq.com')) return 'groq';
  if (url.includes('mistral.ai')) return 'mistral';
  if (url.includes('openrouter.ai')) return 'openrouter';
  if (url.includes('openai.com')) return 'openai';
  return 'openai-compatible';
};

const callLlm = async ({ systemPrompt, userPrompt, model, temperature = 0.2 }) => {
  if (!hasCredentials()) {
    throw new UpstreamError('LLM credentials are not configured', { code: 'no_credentials' });
  }

  const provider = detectProvider(config.llm.baseUrl);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), config.llm.timeoutMs);

  const body = {
    model: model || config.llm.model,
    temperature,
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt }
    ]
  };

  // Only OpenAI / Groq / OpenRouter reliably support response_format.
  // For Mistral we rely on prompt-level JSON instructions instead.
  if (provider === 'openai' || provider === 'groq' || provider === 'openrouter') {
    body.response_format = { type: 'json_object' };
  }

  logger.info('LLM request', { provider, model: body.model });

  try {
    const response = await fetch(`${config.llm.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.llm.apiKey}`
      },
      body: JSON.stringify(body),
      signal: controller.signal
    });

    if (!response.ok) {
      const errorText = await response.text().catch(() => '');
      logger.warn('LLM request failed', { status: response.status, provider });
      throw new UpstreamError(`LLM request failed with status ${response.status}`, {
        status: response.status,
        provider,
        body: errorText.slice(0, 500)
      });
    }

    const payload = await response.json().catch(() => null);
    if (!payload) {
      throw new UpstreamError('LLM returned a non-JSON response');
    }

    const content = payload?.choices?.[0]?.message?.content;
    if (typeof content !== 'string' || !content.trim()) {
      throw new UpstreamError('LLM returned an empty content payload');
    }

    logger.info('LLM response received', { provider, length: content.length });

    return {
      content,
      parsed: tryParseJson(content),
      usage: payload.usage || null,
      model: payload.model || model || config.llm.model,
      provider
    };
  } catch (err) {
    if (err.name === 'AbortError') {
      throw new TimeoutError('LLM request timed out');
    }
    if (err instanceof UpstreamError || err instanceof TimeoutError) throw err;
    logger.error('Unexpected LLM error', { message: err.message, provider });
    throw new UpstreamError('Unexpected LLM error', { message: err.message, provider });
  } finally {
    clearTimeout(timeout);
  }
};

module.exports = { callLlm, hasCredentials };