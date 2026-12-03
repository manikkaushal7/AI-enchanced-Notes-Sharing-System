import { useState } from "react";
import { useNavigate } from "react-router-dom";
import api from "../api/client";
import { useAuth } from "../context/AuthContext";

const initialRegisterState = {
  fullName: "",
  username: "",
  email: "",
  password: "",
  bio: ""
};

const AuthPage = () => {
  const [isRegister, setIsRegister] = useState(false);
  const [loginForm, setLoginForm] = useState({ email: "", password: "" });
  const [registerForm, setRegisterForm] = useState(initialRegisterState);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const { login } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (event) => {
    event.preventDefault();
    setSubmitting(true);
    setError("");

    try {
      const endpoint = isRegister ? "/auth/register" : "/auth/login";
      const payload = isRegister ? registerForm : loginForm;
      const { data } = await api.post(endpoint, payload);
      login(data);
      navigate("/");
    } catch (err) {
      setError(err.response?.data?.message || "Authentication failed. Please check your credentials.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="auth-shell">
      <div className="auth-card">
        {/* Brand Header */}
        <div style={{ textAlign: "center", marginBottom: "1.5rem" }}>
          <div
            style={{
              width: "44px",
              height: "44px",
              margin: "0 auto 0.75rem",
              background: "linear-gradient(135deg, var(--accent-primary), #6366f1)",
              borderRadius: "12px",
              color: "white",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: "1.4rem",
              fontWeight: "bold",
              boxShadow: "var(--shadow-md)"
            }}
          >
            ✦
          </div>
          <h2 style={{ fontSize: "1.4rem", fontWeight: 700, margin: 0 }}>
            {isRegister ? "Join Notes Sharing" : "Welcome Back"}
          </h2>
          <p style={{ fontSize: "0.88rem", color: "var(--text-muted)", marginTop: "0.3rem" }}>
            {isRegister
              ? "Create your student account to share notes and access AI study tools."
              : "Sign in to access your notes, quizzes, and AI tutor."}
          </p>
        </div>

        {/* Tab Switcher */}
        <div className="auth-tab-row">
          <button
            type="button"
            className={`auth-tab-btn ${!isRegister ? "active" : ""}`}
            onClick={() => {
              setIsRegister(false);
              setError("");
            }}
          >
            Sign In
          </button>
          <button
            type="button"
            className={`auth-tab-btn ${isRegister ? "active" : ""}`}
            onClick={() => {
              setIsRegister(true);
              setError("");
            }}
          >
            Create Account
          </button>
        </div>

        {/* Auth Form */}
        <form onSubmit={handleSubmit} className="auth-form">
          {isRegister ? (
            <>
              <div>
                <label style={{ fontSize: "0.78rem", fontWeight: 600, color: "var(--text-secondary)", display: "block", marginBottom: "4px" }}>
                  Full Name *
                </label>
                <input
                  placeholder="e.g. Alex Johnson"
                  value={registerForm.fullName}
                  onChange={(e) =>
                    setRegisterForm((prev) => ({ ...prev, fullName: e.target.value }))
                  }
                  required
                />
              </div>

              <div>
                <label style={{ fontSize: "0.78rem", fontWeight: 600, color: "var(--text-secondary)", display: "block", marginBottom: "4px" }}>
                  Username *
                </label>
                <input
                  placeholder="e.g. alexj"
                  value={registerForm.username}
                  onChange={(e) =>
                    setRegisterForm((prev) => ({ ...prev, username: e.target.value }))
                  }
                  required
                />
              </div>

              <div>
                <label style={{ fontSize: "0.78rem", fontWeight: 600, color: "var(--text-secondary)", display: "block", marginBottom: "4px" }}>
                  Email Address *
                </label>
                <input
                  placeholder="student@university.edu"
                  type="email"
                  value={registerForm.email}
                  onChange={(e) =>
                    setRegisterForm((prev) => ({ ...prev, email: e.target.value }))
                  }
                  required
                />
              </div>

              <div>
                <label style={{ fontSize: "0.78rem", fontWeight: 600, color: "var(--text-secondary)", display: "block", marginBottom: "4px" }}>
                  Password *
                </label>
                <input
                  placeholder="Create a strong password"
                  type="password"
                  value={registerForm.password}
                  onChange={(e) =>
                    setRegisterForm((prev) => ({ ...prev, password: e.target.value }))
                  }
                  required
                />
              </div>

              <div>
                <label style={{ fontSize: "0.78rem", fontWeight: 600, color: "var(--text-secondary)", display: "block", marginBottom: "4px" }}>
                  Short Bio (Optional)
                </label>
                <textarea
                  placeholder="What are you currently studying?"
                  value={registerForm.bio}
                  onChange={(e) =>
                    setRegisterForm((prev) => ({ ...prev, bio: e.target.value }))
                  }
                />
              </div>
            </>
          ) : (
            <>
              <div>
                <label style={{ fontSize: "0.78rem", fontWeight: 600, color: "var(--text-secondary)", display: "block", marginBottom: "4px" }}>
                  Email Address *
                </label>
                <input
                  placeholder="name@university.edu"
                  type="email"
                  value={loginForm.email}
                  onChange={(e) =>
                    setLoginForm((prev) => ({ ...prev, email: e.target.value }))
                  }
                  required
                />
              </div>

              <div>
                <label style={{ fontSize: "0.78rem", fontWeight: 600, color: "var(--text-secondary)", display: "block", marginBottom: "4px" }}>
                  Password *
                </label>
                <input
                  placeholder="••••••••"
                  type="password"
                  value={loginForm.password}
                  onChange={(e) =>
                    setLoginForm((prev) => ({ ...prev, password: e.target.value }))
                  }
                  required
                />
              </div>
            </>
          )}

          {error && <div className="status-error-inline">{error}</div>}

          <button
            className="primary-btn"
            type="submit"
            style={{ width: "100%", height: "42px", marginTop: "0.5rem" }}
            disabled={submitting}
          >
            {submitting ? "Signing in..." : isRegister ? "Create Free Account" : "Sign In to Workspace"}
          </button>
        </form>
      </div>
    </div>
  );
};

export default AuthPage;
