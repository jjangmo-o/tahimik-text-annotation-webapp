import React from "react";
import { signInWithEmailPassword } from "../lib/supabase";

export default function LoginPage() {
  const [formData, setFormData] = React.useState({ email: "", password: "" });
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState("");

  const handleChange = (event) => {
    const { name, value } = event.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setLoading(true);
    setError("");
    try {
      const { error } = await signInWithEmailPassword(
        formData.email.trim(),
        formData.password,
      );
      if (error) throw error;
      setLoading(false);
    } catch (err) {
      setError(
        err?.message || "Sign-in failed. Please check your email and password.",
      );
      setLoading(false);
    }
  };

  return (
    <div className="login-page">
      <div className="login-bg-orb login-bg-orb-1" />
      <div className="login-bg-orb login-bg-orb-2" />

      <div className="login-card glass-panel">
        {/* Logo */}
        <div className="login-logo">
          <div className="brand-block brand-block-centered">
            <span className="brand-name">TAHIMIK</span>
            <span className="brand-role">Annotator</span>
          </div>
        </div>

        {/* Title */}
        <h1 className="login-title text-gradient">Welcome</h1>
        <p className="login-subtitle">
          Sign in with your registered email and password to access the
          annotation workspace.
        </p>

        <form className="login-form" onSubmit={handleSubmit}>
          <div className="login-field-group">
            <label className="login-field-label" htmlFor="email">
              Email
            </label>
            <input
              id="email"
              name="email"
              type="email"
              className="login-input"
              value={formData.email}
              onChange={handleChange}
              placeholder="name@institution.org"
              autoComplete="email"
              required
            />
          </div>

          <div className="login-field-group">
            <label className="login-field-label" htmlFor="password">
              Password
            </label>
            <input
              id="password"
              name="password"
              type="password"
              className="login-input"
              value={formData.password}
              onChange={handleChange}
              placeholder="Enter your password"
              autoComplete="current-password"
              required
            />
          </div>

          <button className="auth-submit-btn" type="submit" disabled={loading}>
            {loading ? <span className="spinner-sm" /> : "Sign in"}
          </button>
        </form>

        {error && <p className="login-error">{error}</p>}
      </div>
    </div>
  );
}

