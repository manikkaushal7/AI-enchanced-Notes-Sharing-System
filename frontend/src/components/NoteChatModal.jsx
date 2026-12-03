import { useState, useRef, useEffect } from "react";
import api from "../api/client";

const QUICK_ACTIONS = [
  { label: "💡 Explain Simply", prompt: "Explain this topic in simple, easy-to-understand terms." },
  { label: "🌍 Give an Example", prompt: "Can you provide a clear, real-world example of this concept from the note?" },
  { label: "🔢 Explain Step by Step", prompt: "Please explain this step by step in detail." },
  { label: "📋 Summarize This Topic", prompt: "Summarize the key points and takeaways of this topic for exam revision." }
];

const NoteChatModal = ({ note, onClose, initialPrompt = "" }) => {
  const defaultGreeting = `Hello! I'm your AI study tutor for "${note.title}". What would you like to explore or clarify from these notes?`;

  const [messages, setMessages] = useState([
    {
      sender: "ai",
      text: defaultGreeting,
      timestamp: new Date()
    }
  ]);
  const [conversationId, setConversationId] = useState(null);
  const [input, setInput] = useState(initialPrompt || "");
  const [loading, setLoading] = useState(false);
  const [fetchingHistory, setFetchingHistory] = useState(true);
  const [error, setError] = useState("");
  const [infoMessage, setInfoMessage] = useState("");

  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, loading]);

  // Load existing conversation on modal open
  useEffect(() => {
    let isMounted = true;

    const loadHistory = async () => {
      setFetchingHistory(true);
      setError("");
      try {
        let res;
        try {
          res = await api.get(`/notes/${note._id}/chat`);
        } catch (_firstErr) {
          res = await api.get(`/ai/notes/${note._id}/chat`);
        }

        if (isMounted && res?.data) {
          if (res.data.conversationId) {
            setConversationId(res.data.conversationId);
          }
          if (Array.isArray(res.data.messages) && res.data.messages.length > 0) {
            const mapped = res.data.messages.map((m) => ({
              sender: m.role === "assistant" ? "ai" : "user",
              text: m.content,
              timestamp: m.timestamp ? new Date(m.timestamp) : new Date()
            }));
            setMessages(mapped);
          }
        }
      } catch (err) {
        console.warn("Could not load previous chat history:", err.message);
      } finally {
        if (isMounted) {
          setFetchingHistory(false);
          setTimeout(() => inputRef.current?.focus(), 50);
        }
      }
    };

    loadHistory();

    const handleEsc = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleEsc);

    return () => {
      isMounted = false;
      window.removeEventListener("keydown", handleEsc);
    };
  }, [note._id, onClose]);

  const handleSend = async (messageToSend) => {
    const text = (messageToSend || input).trim();
    if (!text || loading) return;

    setInput("");
    setError("");
    setInfoMessage("");

    // Add user message to UI immediately
    const userMsg = { sender: "user", text, timestamp: new Date() };
    const updatedMessages = [...messages, userMsg];
    setMessages(updatedMessages);
    setLoading(true);

    try {
      let res;
      try {
        res = await api.post(`/notes/${note._id}/chat`, {
          message: text,
          conversationId
        });
      } catch (_firstErr) {
        res = await api.post(`/ai/notes/${note._id}/chat`, {
          message: text,
          conversationId
        });
      }

      if (res?.data && res.data.answer) {
        if (res.data.conversationId) {
          setConversationId(res.data.conversationId);
        }
        setMessages((prev) => [
          ...prev,
          { sender: "ai", text: res.data.answer, timestamp: new Date() }
        ]);
      } else {
        throw new Error("No response received from tutor.");
      }
    } catch (err) {
      console.error("Ask Note error:", err);
      setError(
        err.response?.data?.message || "Failed to get an answer from the AI tutor. Please try again."
      );
    } finally {
      setLoading(false);
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleNewChat = () => {
    setConversationId(null);
    setMessages([
      {
        sender: "ai",
        text: `Starting a fresh chat on "${note.title}". What would you like to ask?`,
        timestamp: new Date()
      }
    ]);
    setError("");
    setInfoMessage("Started a new chat session.");
    setTimeout(() => {
      setInfoMessage("");
      inputRef.current?.focus();
    }, 2500);
  };

  const handleClearConversation = async () => {
    if (!window.confirm("Are you sure you want to clear this note's conversation history?")) {
      return;
    }

    setError("");
    try {
      try {
        await api.delete(`/notes/${note._id}/chat`, { data: { conversationId } });
      } catch (_firstErr) {
        await api.delete(`/ai/notes/${note._id}/chat`, { data: { conversationId } });
      }

      setConversationId(null);
      setMessages([
        {
          sender: "ai",
          text: defaultGreeting,
          timestamp: new Date()
        }
      ]);
      setInfoMessage("Conversation cleared.");
      setTimeout(() => setInfoMessage(""), 2500);
    } catch (err) {
      console.error("Clear chat error:", err);
      setError(err.response?.data?.message || "Failed to clear conversation history.");
    }
  };

  return (
    <div className="modal-overlay" role="presentation" onClick={onClose}>
      <section
        className="panel ai-modal chat-modal"
        role="dialog"
        aria-modal="true"
        aria-label={`Ask AI about ${note.title}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="panel-heading chat-modal-header">
          <div className="chat-modal-title-box">
            <span className="ai-badge">✨ AI Tutor</span>
            <h2>Ask This Note</h2>
            <p className="section-copy chat-topic-sub">
              Discussing: <strong>{note.title}</strong>
            </p>
          </div>

          <div className="chat-header-actions">
            <button
              className="secondary-btn btn-sm"
              type="button"
              onClick={handleNewChat}
              disabled={loading}
              title="Start a new conversation for this note"
            >
              🔄 New Chat
            </button>
            <button
              className="secondary-btn btn-sm btn-clear-chat"
              type="button"
              onClick={handleClearConversation}
              disabled={loading || (messages.length <= 1 && !conversationId)}
              title="Clear all conversation messages"
            >
              🗑️ Clear
            </button>
            <button
              className="secondary-btn btn-sm"
              type="button"
              onClick={onClose}
              title="Close chatbot"
            >
              ✕ Close
            </button>
          </div>
        </div>

        {infoMessage && <div className="chat-info-banner">{infoMessage}</div>}

        <div className="chat-messages-container">
          {fetchingHistory && (
            <div className="chat-loading-history">
              <span>Loading conversation history...</span>
            </div>
          )}

          {messages.map((msg, index) => (
            <div
              key={index}
              className={`chat-bubble-row ${msg.sender === "user" ? "user-row" : "ai-row"}`}
            >
              <div className={`chat-bubble ${msg.sender === "user" ? "user-bubble" : "ai-bubble"}`}>
                <div className="chat-bubble-author">
                  {msg.sender === "user" ? "You" : "✨ AI Tutor"}
                  {msg.timestamp && (
                    <span className="chat-bubble-time">
                      {new Date(msg.timestamp).toLocaleTimeString([], {
                        hour: "2-digit",
                        minute: "2-digit"
                      })}
                    </span>
                  )}
                </div>
                <div className="chat-bubble-content">{msg.text}</div>
              </div>
            </div>
          ))}

          {loading && (
            <div className="chat-bubble-row ai-row">
              <div className="chat-bubble ai-bubble loading-bubble">
                <span className="chat-bubble-author">✨ AI Tutor</span>
                <div className="typing-indicator">
                  <span></span>
                  <span></span>
                  <span></span>
                </div>
              </div>
            </div>
          )}

          {error && <div className="chat-error-banner">{error}</div>}
          <div ref={messagesEndRef} />
        </div>

        <div className="prompt-chips quick-actions-row">
          <span className="quick-actions-label">Quick Actions:</span>
          {QUICK_ACTIONS.map((action, idx) => (
            <button
              key={idx}
              type="button"
              className="chip-btn"
              disabled={loading}
              onClick={() => handleSend(action.prompt)}
              title={action.prompt}
            >
              {action.label}
            </button>
          ))}
        </div>

        <form
          className="chat-input-row"
          onSubmit={(e) => {
            e.preventDefault();
            handleSend();
          }}
        >
          <textarea
            ref={inputRef}
            className="chat-textarea"
            rows={1}
            placeholder="Ask a question about this note... (Enter to send, Shift+Enter for new line)"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            disabled={loading}
          />
          <button
            className="primary-btn chat-send-btn"
            type="submit"
            disabled={loading || !input.trim()}
          >
            {loading ? "Thinking..." : "Send"}
          </button>
        </form>
      </section>
    </div>
  );
};

export default NoteChatModal;
