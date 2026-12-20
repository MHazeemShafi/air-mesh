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
    'AirMesh Assistant is not configured yet. Please contact the site administrator.',
  AI_INVALID_API_KEY:
    'AirMesh Assistant has a server authentication problem. Please contact the site administrator.',
  AI_ACCESS_DENIED:
    'AirMesh Assistant cannot access its AI service right now. Please try again later.',
  APP_RATE_LIMITED:
    'You’ve sent several messages quickly. Please wait a minute and try again.',
  AI_PROVIDER_RATE_LIMITED:
    'The AI service is busy right now. Please wait a moment and try again.',
  AI_MODEL_UNAVAILABLE:
    'The assistant model is temporarily unavailable. Please try again later.',
  AI_TIMEOUT:
    'AirMesh Assistant took too long to respond. Please try again.',
  AI_PROVIDER_UNAVAILABLE:
    'Could not reach the AI service. Please try again shortly.',
  AI_SERVER_ERROR:
    'AirMesh Assistant encountered a server error. Please try again later.'
};

function getHttpErrorMessage(status, code) {
  if (API_ERROR_MESSAGES[code]) return API_ERROR_MESSAGES[code];
  if (status === 404 || status === 405) {
    return 'AirMesh Assistant is unavailable at this address. Please refresh the page.';
  }
  if (status === 429) {
    return 'Too many requests. Please wait a minute and try again.';
  }
  if (status === 502 || status === 503) {
    return 'AirMesh Assistant is temporarily unavailable. Please try again shortly.';
  }
  if (status >= 500) {
    return 'AirMesh Assistant encountered a server error. Please try again later.';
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
      throw new Error('AirMesh Assistant timed out. Please try again.');
    }
    if (requestError instanceof TypeError) {
      throw new Error('Network connection failed. Check your connection and try again.');
    }
    throw new Error('AirMesh Assistant could not be reached. Please try again.');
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
    throw new Error('AirMesh Assistant returned an invalid response.');
  }

  return data.answer;
}

function getMeshyMood(content = '') {
  const text = String(content).toLowerCase();
  if (/error|unavailable|failed|cannot access|not configured|stale|caution|warning/.test(text)) return 'alert';
  if (/great|success|saved|subscribed|healthy|good news|all set|thank you/.test(text)) return 'happy';
  if (/what this means|here is how|here's how|explained|step by step|\bpm2\.5\b/.test(text)) return 'explaining';
  if (/why|which|unclear|not sure|could you clarify/.test(text)) return 'curious';
  return 'friendly';
}

function MeshyMascot({ mood = 'friendly', className = '' }) {
  return (
    <span className={`meshy-mascot meshy-mascot--${mood} ${className}`} role="img" aria-label={`Meshy: ${mood}`}>
      <svg viewBox="0 0 64 64" aria-hidden="true" focusable="false">
        <path className="meshy-leaf" d="M31 12C26 5 28 1 35 2c5 1 7 5 5 10-3 2-6 2-9 0Z" />
        <path className="meshy-leaf meshy-leaf--second" d="M33 11C36 4 42 4 45 7c-1 5-5 8-12 6Z" />
        <path className="meshy-stem" d="M33 13v5" />
        <path className="meshy-ear" d="M10 26c-5 0-7 4-7 10s2 10 7 10h5V26h-5Zm44 0h-5v20h5c5 0 7-4 7-10s-2-10-7-10Z" />
        <rect className="meshy-shell" x="9" y="15" width="46" height="39" rx="15" />
        <rect className="meshy-face" x="15" y="22" width="34" height="25" rx="10" />
        <path className="meshy-eye" d={mood === 'thinking' || mood === 'curious' ? "M23 32h3m12 0h3" : mood === 'alert' ? "M23 30l3 3m0-3-3 3m12-3 3 3m0-3-3 3" : "M22 32q2-5 4 0m12 0q2-5 4 0"} />
        <path className="meshy-mouth" d={mood === 'alert' ? "M28 41q4-5 8 0" : mood === 'thinking' || mood === 'curious' ? "M29 40h6" : mood === 'explaining' ? "M27 39q5 5 10 0" : "M27 38q5 7 10 0"} />
        <path className="meshy-body" d="M20 53q12-8 24 0l4 8H16l4-8Z" />
        <path className="meshy-wave" d="M27 58q5-4 10 0" />
        <circle className="meshy-ear-light" cx="10" cy="36" r="3" />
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

function parseTableRow(line) {
  return line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(cell => cell.trim());
}

function isTableDivider(line) {
  const cells = parseTableRow(line);
  return cells.length > 1 && cells.every(cell => /^:?-{3,}:?$/.test(cell));
}

function AssistantMessage({ content }) {
  const lines = content.split('\n');
  const blocks = [];
  let index = 0;

  while (index < lines.length) {
    const line = lines[index].trim();
    if (!line) { index += 1; continue; }

    if (line.includes('|') && index + 1 < lines.length && isTableDivider(lines[index + 1])) {
      const headers = parseTableRow(line);
      index += 2;
      const rows = [];
      while (index < lines.length && lines[index].trim().includes('|') && lines[index].trim()) {
        rows.push(parseTableRow(lines[index]));
        index += 1;
      }
      blocks.push(
        <div className="ai-helper-table-wrap" key={blocks.length} role="region" aria-label="Pollutant measurement table" tabIndex={0}>
          <table className="ai-helper-table">
            <thead><tr>{headers.map((cell, cellIndex) => <th key={cellIndex}>{formatInline(cell)}</th>)}</tr></thead>
            <tbody>{rows.map((row, rowIndex) => <tr key={rowIndex}>{headers.map((_, cellIndex) => <td key={cellIndex}>{formatInline(row[cellIndex] || '—')}</td>)}</tr>)}</tbody>
          </table>
        </div>
      );
      continue;
    }

    const paragraphLines = [];
    while (index < lines.length && lines[index].trim() && !(lines[index].includes('|') && index + 1 < lines.length && isTableDivider(lines[index + 1]))) {
      paragraphLines.push(lines[index]);
      index += 1;
    }
    const clean = paragraphLines.filter(Boolean);
    const isList = clean.length > 0 && clean.every(item => /^\s*(?:[-*]|\d+\.)\s+/.test(item));
    if (isList) {
      blocks.push(<ul key={blocks.length}>{clean.map((item, itemIndex) => <li key={itemIndex}>{formatInline(item.replace(/^\s*(?:[-*]|\d+\.)\s+/, ''))}</li>)}</ul>);
    } else {
      blocks.push(<p key={blocks.length}>{clean.map((item, itemIndex) => {
        const heading = item.match(/^#{1,3}\s+(.+)/);
        return <span className={heading ? 'ai-helper-inline-heading' : 'ai-helper-line'} key={itemIndex}>{formatInline(heading ? heading[1] : item)}</span>;
      })}</p>);
    }
  }

  return <div className="ai-helper-formatted">{blocks}</div>;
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
      setError(requestError.message || 'Unable to contact AirMesh Assistant.');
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
                <h2 id="ai-helper-title">AirMesh Assistant</h2>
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
                      Hi! I’m your AirMesh guide. I’m currently viewing {locationLabel || 'your selected area'}{stationData?.station ? ', using ' + stationData.station + '.' : '.'} Ask me about this station, its available measurements, pollutants or health guidance.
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
                      aria-label="AirMesh Assistant is typing"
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
                  Message AirMesh Assistant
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
        <span>Ask AirMesh</span>
        {!isOpen && <span className="ai-helper-pill-dot" aria-hidden="true" />}
      </button>
    </div>
  );
}
