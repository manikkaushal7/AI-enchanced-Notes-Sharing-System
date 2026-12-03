import { useEffect, useState, useRef } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { io } from "socket.io-client";
import api from "../api/client";

const getInitials = (name = "") =>
  name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("") || "U";

const MessagesPage = () => {
  const [searchParams] = useSearchParams();
  const [conversations, setConversations] = useState([]);
  const [selectedUser, setSelectedUser] = useState(null);
  const [messages, setMessages] = useState([]);
  const [body, setBody] = useState("");
  const messagesEndRef = useRef(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  useEffect(() => {
    loadConversations();
  }, []);

  useEffect(() => {
    const targetUserId = searchParams.get("user");
    if (!targetUserId) return;

    api.get(`/users/${targetUserId}`)
      .then(({ data }) =>
        openConversation({
          _id: data._id,
          fullName: data.fullName,
          username: data.username
        })
      )
      .catch((err) => console.error("Target user load failed:", err));
  }, [searchParams]);

  useEffect(() => {
    const token = localStorage.getItem("notes-sharing-token");
    const socket = io(import.meta.env.VITE_SERVER_URL || "http://localhost:5000", {
      auth: { token }
    });

    socket.on("new-message", (message) => {
      if (
        selectedUser &&
        [message.sender?._id || message.sender, message.recipient?._id || message.recipient].includes(selectedUser._id)
      ) {
        setMessages((current) => [...current, message]);
      }
      loadConversations();
    });

    return () => socket.disconnect();
  }, [selectedUser]);

  const loadConversations = async () => {
    try {
      const { data } = await api.get("/messages/conversations/list");
      setConversations(data);
    } catch (err) {
      console.error("Failed to load conversations:", err);
    }
  };

  const openConversation = async (user) => {
    setSelectedUser(user);
    try {
      const { data } = await api.get(`/messages/${user._id}`);
      setMessages(data.messages || []);
    } catch (err) {
      console.error("Failed to load messages:", err);
    }
  };

  const sendMessage = async (event) => {
    event.preventDefault();
    if (!selectedUser || !body.trim()) return;

    const textToSend = body.trim();
    setBody("");

    try {
      const { data } = await api.post(`/messages/${selectedUser._id}`, { body: textToSend });
      setMessages((current) => [...current, data]);
      loadConversations();
    } catch (err) {
      console.error("Message send failed:", err);
    }
  };

  return (
    <div className="app-shell" style={{ height: "100vh", display: "flex", flexDirection: "column" }}>
      {/* Top Header */}
      <header className="topbar" style={{ marginBottom: "1rem" }}>
        <div className="topbar-brand">
          <div className="topbar-logo">💬</div>
          <div>
            <span className="eyebrow">Direct Messaging</span>
            <h1 style={{ fontSize: "1.15rem" }}>Peer Conversations</h1>
          </div>
        </div>
        <div className="topbar-actions">
          <Link className="secondary-btn btn-sm" to="/">
            ← Back to Notes
          </Link>
        </div>
      </header>

      {/* Messaging Layout */}
      <div className="messages-shell" style={{ margin: 0, flex: 1 }}>
        {/* Left Sidebar: Conversations List */}
        <aside className="panel" style={{ display: "flex", flexDirection: "column", padding: "1rem" }}>
          <div style={{ marginBottom: "0.85rem", paddingBottom: "0.65rem", borderBottom: "1px solid var(--border-subtle)" }}>
            <h2 style={{ fontSize: "1.05rem" }}>Conversations</h2>
            <p className="section-copy">Recent chats with classmates.</p>
          </div>

          <div className="conversation-list">
            {conversations.length > 0 ? (
              conversations.map((conversation) => (
                <button
                  type="button"
                  key={conversation.user._id}
                  className={`conversation-item ${
                    selectedUser?._id === conversation.user._id ? "selected" : ""
                  }`}
                  onClick={() => openConversation(conversation.user)}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                    <div className="avatar avatar-sm avatar-fallback">
                      {getInitials(conversation.user.fullName)}
                    </div>
                    <div>
                      <strong style={{ fontSize: "0.85rem", display: "block" }}>{conversation.user.fullName}</strong>
                      <span style={{ fontSize: "0.74rem", color: "var(--text-muted)" }}>@{conversation.user.username}</span>
                    </div>
                  </div>
                  <p style={{ margin: "0.4rem 0 0", fontSize: "0.78rem", color: "var(--text-secondary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", width: "100%" }}>
                    {conversation.lastMessage?.body || "Active conversation"}
                  </p>
                </button>
              ))
            ) : (
              <div style={{ textAlign: "center", padding: "2rem 1rem", color: "var(--text-muted)", fontSize: "0.85rem" }}>
                No conversations yet. Search for users on the dashboard to start chatting.
              </div>
            )}
          </div>
        </aside>

        {/* Right Pane: Active Message Thread */}
        <section className="panel message-panel" style={{ padding: "1rem 1.25rem" }}>
          {selectedUser ? (
            <>
              <div className="panel-heading" style={{ margin: 0, paddingBottom: "0.75rem", borderBottom: "1px solid var(--border-subtle)" }}>
                <div style={{ display: "flex", alignItems: "center", gap: "0.65rem" }}>
                  <div className="avatar avatar-sm avatar-fallback">
                    {getInitials(selectedUser.fullName)}
                  </div>
                  <div>
                    <h2 style={{ fontSize: "1.05rem" }}>{selectedUser.fullName}</h2>
                    <span style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>@{selectedUser.username}</span>
                  </div>
                </div>
              </div>

              <div className="message-list">
                {messages.map((message) => {
                  const isIncoming = (message.sender?._id || message.sender) === selectedUser._id;
                  return (
                    <div
                      key={message._id}
                      className={`message-bubble ${isIncoming ? "incoming" : "outgoing"}`}
                    >
                      {message.body}
                    </div>
                  );
                })}
                <div ref={messagesEndRef} />
              </div>

              <form className="message-form" onSubmit={sendMessage}>
                <input
                  placeholder="Type a message to your classmate..."
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                />
                <button className="primary-btn" type="submit" disabled={!body.trim()}>
                  Send
                </button>
              </form>
            </>
          ) : (
            <div className="empty-state" style={{ margin: "auto" }}>
              <div className="empty-state-icon">💬</div>
              <h3>Select a Conversation</h3>
              <p>Choose a classmate from the list on the left to view or send messages.</p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};

export default MessagesPage;
