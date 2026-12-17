import { useEffect, useRef, useState } from 'react';
import {
  MapPin,
  Maximize2,
  Minus,
  RotateCcw,
  Send,
  Trash2,
  X
} from 'lucide-react';
import './AIHelper.css';

const SUGGESTED_QUESTIONS = [
  'What is PM2.5?',
  'Is the air safe right now?',
  "Explain today's readings.",
  'How do I set up email alerts?'
];

const API_ERROR_MESSAGES = {
  AI_NOT_CONFIGURED:
    'Meshy is not configured yet. Please contact the site administrator.',
  AI_INVALID_API_KEY:
    'Meshy has a server authentication problem. Please contact the site administrator.',
  AI_ACCESS_DENIED:
    'Meshy cannot access its AI service right now. Please try again later.',
  APP_RATE_LIMITED:
    'You’ve sent several messages quickly. Please wait a minute and try again.',
  AI_PROVIDER_RATE_LIMITED:
    'The AI service is busy right now. Please wait a moment and try again.',
  AI_MODEL_UNAVAILABLE:
    'The assistant model is temporarily unavailable. Please try again later.',
  AI_TIMEOUT:
    'Meshy took too long to respond. Please try again.',
  AI_PROVIDER_UNAVAILABLE:
    'Could not reach the AI service. Please try again shortly.',
  AI_SERVER_ERROR:
    'Meshy encountered a server error. Please try again later.'
};

function getHttpErrorMessage(status, code) {
  if (API_ERROR_MESSAGES[code]) return API_ERROR_MESSAGES[code];
  if (status === 404 || status === 405) {
    return 'Meshy is unavailable at this address. Please refresh the page.';
  }
  if (status === 429) {
    return 'Too many requests. Please wait a minute and try again.';
  }
  if (status === 502 || status === 503) {
    return 'Meshy is temporarily unavailable. Please try again shortly.';
  }
  if (status >= 500) {
    return 'Meshy encountered a server error. Please try again later.';
  }
  return 'Unable to send your message. Please check it and try again.';
}

async function sendMessage(chatHistory, pageContext, siteContext) {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 25_000);
  let response;
  try {
    response = await fetch('/api/ai-assistant', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json'
      },
      body: JSON.stringify({
        messages: chatHistory,
        pageContext,
        siteContext
      }),
      signal: controller.signal
    });
  } catch (requestError) {
    if (requestError.name === 'AbortError') {
      throw new Error('Meshy timed out. Please try again.');
    }
    if (requestError instanceof TypeError) {
      throw new Error('Network connection failed. Check your connection and try again.');
    }
    throw new Error('Meshy could not be reached. Please try again.');
  } finally {
    window.clearTimeout(timeoutId);
  }

  let data;
  try {
    data = await response.json();
  } catch {
    throw new Error(getHttpErrorMessage(response.status));
  }

  if (!data || typeof data !== 'object') {
    throw new Error(getHttpErrorMessage(response.status));
  }
  if (!response.ok) {
    throw new Error(getHttpErrorMessage(response.status, data.code));
  }
  if (typeof data.answer !== 'string' || !data.answer.trim()) {
    throw new Error('Meshy returned an invalid response.');
  }

  return data.answer;
}

function getMeshyMood(content = '') {
  const text = String(content).toLowerCase();
  if (/error|unavailable|failed|cannot access|not configured|stale|caution|warning|unsafe/.test(text)) return 'alert';
  if (/thank you|thanks|appreciate/.test(text)) return 'thanks';
  if (/great|success|saved|subscribed|healthy|good news|all set|you’re welcome/.test(text)) return 'happy';
  if (/what this means|here is how|here's how|explained|step by step|\\bpm2\\.5\\b/.test(text)) return 'explaining';
  if (/why|which|unclear|not sure|could you clarify/.test(text)) return 'curious';
  if (/sorry|unfortunately|can't determine|cannot determine/.test(text)) return 'sad';
  return 'friendly';
}

function MeshyMascot({ mood = 'friendly', className = '' }) {
  const eyes = {
    happy: <path d="M23 31q4-7 8 0m7 0q4-7 8 0" />,
    friendly: <path d="M23 31q4-6 8 0m7 0q4-6 8 0" />,
    explaining: <path d="M23 30q4-5 8 0m7 0q4-5 8 0" />,
    thinking: <><path d="M23 31h6" /><circle cx="42" cy="30" r="2" /></>,
    curious: <><circle cx="27" cy="30" r="2.2" /><path d="M39 31q4-5 8 0" /></>,
    alert: <><circle cx="27" cy="31" r="2.5" /><circle cx="42" cy="31" r="2.5" /></>,
    loading: <><path d="M23 31h7m8 0h7" /></>,
    thanks: <path d="M23 31q4-7 8 0m7 0q4-7 8 0" />,
    sad: <path d="M23 33q4-5 8 0m7 0q4-5 8 0" />
  };
  const mouth = {
    happy: "M28 40q5 7 10 0",
    friendly: "M28 40q5 5 10 0",
    explaining: "M28 39q5 8 10 0",
    thinking: "M30 41h6",
    curious: "M30 41q4-3 7 0",
    alert: "M29 42q4-5 8 0",
    loading: "M30 41h6",
    thanks: "M28 40q5 7 10 0",
    sad: "M28 44q5-7 10 0"
  };
  return (
    <span className={`meshy-mascot meshy-mascot--${mood} ${className}`} role="img" aria-label={`Meshy: ${mood}`}>
      <svg viewBox="0 0 64 68" aria-hidden="true" focusable="false">
        <defs>
          <linearGradient id="meshy-shell-shine" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#FFFFFF" />
            <stop offset="1" stopColor="#CDE6F8" />
          </linearGradient>
          <linearGradient id="meshy-ear-glow" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#7CE6F1" />
            <stop offset="1" stopColor="#2584D0" />
          </linearGradient>
        </defs>
        <path className="meshy-leaf" d="M31 13C23 7 25 1 33 2c5 1 7 5 6 10-2 3-5 3-8 1Z" />
        <path className="meshy-leaf meshy-leaf--second" d="M33 12C37 4 44 4 47 8c-2 6-7 8-14 6Z" />
        <path className="meshy-stem" d="M33 13v5" />
        <path className="meshy-ear" d="M10 25c-5 0-7 5-7 12s2 12 8 12h5V25h-6Zm44 0h-5v24h5c6 0 8-5 8-12s-2-12-8-12Z" />
        <circle className="meshy-ear-light" cx="10" cy="37" r="4.2" />
        <circle className="meshy-ear-light meshy-ear-light--right" cx="54" cy="37" r="4.2" />
        <rect className="meshy-shell" x="8" y="15" width="48" height="42" rx="17" />
        <path className="meshy-shell-highlight" d="M18 20q14-8 28 0" />
        <rect className="meshy-face" x="14" y="22" width="36" height="28" rx="11" />
        <g className="meshy-eye">{eyes[mood] || eyes.friendly}</g>
        <path className="meshy-mouth" d={mouth[mood] || mouth.friendly} />
        {mood === 'thinking' || mood === 'curious' ? <path className="meshy-thought" d="M49 13q4-5 8-1" /> : null}
        {mood === 'alert' ? <path className="meshy-alert-mark" d="M52 5l2 5m-2-5-3 4" /> : null}
        {mood === 'thanks' ? <path className="meshy-heart" d="M31 59c-8-5-7-11-3-11 2 0 3 2 3 3 1-2 3-3 5-2 4 3 1 7-5 10Z" /> : null}
        <path className="meshy-body" d="M18 57q14-9 28 0l5 10H13l5-10Z" />
        <path className="meshy-chest-mark" d="M26 62q6-5 12 0m-10 3q4-3 8 0" />
      </svg>
    </span>
  );
}

function createMessage(role, content) {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
    role,
    content
  };
}

function formatInline(text) {
  return text.split(/(\*\*[^*]+\*\*)/g).filter(Boolean).map((part, index) => {
    if (part.startsWith('**') && part.endsWith('**')) return <strong key={index}>{part.slice(2, -2)}</strong>;
    return part;
  });
}

function AssistantMessage({ content }) {
  const paragraphs = content.split(/\n{2,}/).filter(Boolean);
  return <div className="ai-helper-formatted">{paragraphs.map((paragraph, index) => {
    const lines = paragraph.split('\n').filter(Boolean);
    const isList = lines.every(line => /^\s*(?:[-*]|\d+\.)\s+/.test(line));
    if (isList) return <ul key={index}>{lines.map((line, lineIndex) => <li key={lineIndex}>{formatInline(line.replace(/^\s*(?:[-*]|\d+\.)\s+/, ''))}</li>)}</ul>;
    return <p key={index}>{lines.map((line, lineIndex) => {
      const heading = line.match(/^#{1,3}\s+(.+)/);
      return <span className={heading ? 'ai-helper-inline-heading' : 'ai-helper-line'} key={lineIndex}>{formatInline(heading ? heading[1] : line)}</span>;
    })}</p>;
  })}</div>;
}

export default function AIHelper({ pageContext, locationLabel, stationData, dataStatus }) {
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const [isMinimized, setIsMinimized] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const requestLock = useRef(false);
  const lastRequest = useRef(null);
  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    if (isOpen && !isMinimized) inputRef.current?.focus();
  }, [isOpen, isMinimized]);

  useEffect(() => {
    if (isOpen && !isMinimized) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isLoading, error, isOpen, isMinimized]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKeyDown = event => {
      if (event.key === 'Escape') {
        setIsOpen(false);
        setIsMinimized(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen]);

  const contextIsCurrent = dataStatus === 'available';
  const siteContext = {
    page: pageContext,
    location: locationLabel || stationData?.locality || 'Selected location unavailable',
    station: stationData?.station || null,
    provider: stationData?.provider || null,
    source: stationData?.source || null,
    dataStatus: dataStatus || 'unavailable',
    fetchedAt: stationData?.fetchedAt || null,
    coordinates: stationData?.coordinates || null,
    freshness: stationData?.freshness || null,
    readings: contextIsCurrent ? (stationData?.readings || []) : [],
    staleReadings: dataStatus === 'error' ? [...(stationData?.staleReadings || []), ...(stationData?.readings || [])] : (stationData?.staleReadings || []),
    invalidReadings: stationData?.invalidReadings || []
  };

  const requestReply = async history => {
    if (requestLock.current) return;
    requestLock.current = true;
    setIsLoading(true);
    setError('');

    try {
      const answer = await sendMessage(history, pageContext, siteContext);
      setMessages(current => [
        ...current,
        createMessage('assistant', answer)
      ].slice(-12));
      lastRequest.current = null;
    } catch (requestError) {
      setError(requestError.message || 'Unable to contact Meshy.');
    } finally {
      requestLock.current = false;
      setIsLoading(false);
    }
  };

  const submitMessage = async (value = draft) => {
    const content = value.trim();
    if (!content || requestLock.current) return;

    const history = [
      ...messages,
      createMessage('user', content)
    ].slice(-12);

    setMessages(history);
    setDraft('');
    lastRequest.current = history.map(({ role, content: message }) => ({
      role,
      content: message
    }));
    await requestReply(lastRequest.current);
  };

  const retryLastMessage = () => {
    if (lastRequest.current) {
      requestReply(lastRequest.current);
    }
  };

  const clearConversation = () => {
    if (requestLock.current) return;
    setMessages([]);
    setDraft('');
    setError('');
    lastRequest.current = null;
    inputRef.current?.focus();
  };

  const handleSubmit = event => {
    event.preventDefault();
    submitMessage();
  };

  const handleKeyDown = event => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      submitMessage();
    }
  };

  return (
    <div className="ai-helper">
      {isOpen && (
        <section
          id="ai-helper-panel"
          className={`ai-helper-panel${isMinimized ? ' is-minimized' : ''}`}
          role="dialog"
          aria-labelledby="ai-helper-title"
          aria-modal="false"
        >
          <header className="ai-helper-header">
            <div className="ai-helper-brand">
              <span className="ai-helper-brand-icon" aria-hidden="true">
                <MeshyMascot mood="friendly" />
              </span>
              <div>
                <h2 id="ai-helper-title">Meshy</h2>
                <p>Location-aware air quality guidance</p>
              </div>
            </div>
            <div className="ai-helper-header-actions">
              {messages.length > 0 && (
                <button
                  type="button"
                  className="ai-helper-icon-button"
                  onClick={clearConversation}
                  disabled={isLoading}
                  aria-label="Clear conversation"
                  title="Clear conversation"
                >
                  <Trash2 size={16} />
                </button>
              )}
              <button
                type="button"
                className="ai-helper-icon-button"
                onClick={() => setIsMinimized(value => !value)}
                aria-label={isMinimized ? 'Restore assistant' : 'Minimize assistant'}
                title={isMinimized ? 'Restore' : 'Minimize'}
              >
                {isMinimized ? <Maximize2 size={16} /> : <Minus size={16} />}
              </button>
              <button
                type="button"
                className="ai-helper-icon-button"
                onClick={() => {
                  setIsOpen(false);
                  setIsMinimized(false);
                }}
                aria-label="Close assistant"
                title="Close"
              >
                <X size={17} />
              </button>
            </div>
          </header>

          {!isMinimized && (
            <>
              <div className="ai-helper-status">
                <span className={`ai-helper-status-dot is-${dataStatus || 'unavailable'}`} />
                <span>{dataStatus === 'available' ? 'Fresh station data available' : dataStatus === 'stale' ? 'Historical station data only' : 'Station data currently unavailable'}</span>
              </div>
              <div className="ai-helper-location" title={stationData?.station || ''}>
                <MapPin size={14} aria-hidden="true" />
                <span><strong>{locationLabel || 'Selected location'}</strong>{stationData?.station ? <small>{stationData.station}</small> : <small>Choose a monitoring station on the dashboard</small>}</span>
              </div>

              <div className="ai-helper-messages" aria-live="polite">
                <div className="ai-helper-welcome">
                  <span className="ai-helper-avatar" aria-hidden="true">
                    <MeshyMascot mood="happy" />
                  </span>
                  <div className="ai-helper-message-content">
                    <p>
                      Hi! I’m your Meshy. I’m currently viewing {locationLabel || 'your selected area'}{stationData?.station ? ', using ' + stationData.station + '.' : '.'} Ask me about this station, its available measurements, pollutants or health guidance.
                    </p>
                  </div>
                </div>

                {messages.length === 0 && (
                  <div className="ai-helper-suggestions">
                    <p>Try asking</p>
                    <div className="ai-helper-suggestion-list">
                      {SUGGESTED_QUESTIONS.map(question => (
                        <button
                          key={question}
                          type="button"
                          className="ai-helper-suggestion"
                          onClick={() => submitMessage(question)}
                          disabled={isLoading}
                        >
                          {question}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {messages.map(message => (
                  <div
                    className={`ai-helper-message is-${message.role}`}
                    key={message.id}
                  >
                    {message.role === 'assistant' && (
                      <span className="ai-helper-avatar" aria-hidden="true">
                        <MeshyMascot mood={getMeshyMood(message.content)} />
                      </span>
                    )}
                    <div className="ai-helper-message-content">
                      <AssistantMessage content={message.content} />
                    </div>
                  </div>
                ))}

                {isLoading && (
                  <div className="ai-helper-message is-assistant">
                    <span className="ai-helper-avatar" aria-hidden="true">
                      <MeshyMascot mood="thinking" />
                    </span>
                    <div
                      className="ai-helper-typing"
                      role="status"
                      aria-label="Meshy is typing"
                    >
                      <span />
                      <span />
                      <span />
                    </div>
                  </div>
                )}

                {error && (
                  <div className="ai-helper-error" role="alert"><span className="ai-helper-error-mascot"><MeshyMascot mood="alert" /></span>
                    <p>{error}</p>
                    <button
                      type="button"
                      onClick={retryLastMessage}
                      disabled={isLoading || !lastRequest.current}
                    >
                      <RotateCcw size={14} />
                      Try again
                    </button>
                  </div>
                )}
                <div ref={messagesEndRef} />
              </div>

              <form className="ai-helper-composer" onSubmit={handleSubmit}>
                <label className="ai-helper-sr-only" htmlFor="ai-helper-input">
                  Message Meshy
                </label>
                <textarea
                  id="ai-helper-input"
                  ref={inputRef}
                  value={draft}
                  onChange={event => setDraft(event.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder="Ask about air quality..."
                  rows={1}
                  maxLength={2000}
                  disabled={isLoading}
                />
                <button
                  type="submit"
                  className="ai-helper-send"
                  aria-label="Send message"
                  disabled={isLoading || !draft.trim()}
                >
                  <Send size={17} />
                </button>
                <p className="ai-helper-composer-hint">
                  Enter to send · Shift + Enter for a new line
                </p>
              </form>
            </>
          )}
        </section>
      )}

      <button
        type="button"
        className={`ai-helper-pill${isOpen ? ' is-open' : ''}`}
        aria-expanded={isOpen && !isMinimized}
        aria-controls="ai-helper-panel"
        aria-haspopup="dialog"
        onClick={() => {
          if (isOpen && !isMinimized) {
            setIsOpen(false);
          } else {
            setIsOpen(true);
            setIsMinimized(false);
          }
        }}
      >
        <MeshyMascot mood={isOpen ? "happy" : "friendly"} />
        <span>Ask Meshy</span>
        {!isOpen && <span className="ai-helper-pill-dot" aria-hidden="true" />}
      </button>
    </div>
  );
}
