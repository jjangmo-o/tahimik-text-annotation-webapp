import React, { useEffect, useState } from "react";
import "./index.css";
import { useAuth } from "./hooks/useAuth";
import { signOutSupabase } from "./lib/supabase";
import LoginPage from "./components/LoginPage";
import AdminPanel from "./components/admin/AdminPanel";
import NormalizationTask from "./components/NormalizationTask";
import ReliabilityLabelingTask from "./components/ReliabilityLabelingTask";
import {
  PenTool,
  CheckSquare,
  LogOut,
  MoonStar,
  SunMedium,
} from "lucide-react";

function LoadingScreen() {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        height: "100vh",
        flexDirection: "column",
        gap: "16px",
      }}
    >
      <span className="spinner-lg" />
      <p style={{ color: "var(--text-secondary)" }}>Loading…</p>
    </div>
  );
}

function AnnotatorLayout({ user, userProfile }) {
  const [mode, setMode] = useState("normalization");
  const [theme, setTheme] = useState(() => {
    if (typeof window === "undefined") return "light";
    return window.localStorage.getItem("tahimik-theme") || "light";
  });

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    window.localStorage.setItem("tahimik-theme", theme);
  }, [theme]);

  const handleSignOut = () => signOutSupabase();


  return (
    <div className="app-container">
      <nav className="navbar">
        {/* Brand */}
        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
          <div className="brand-block">
            <span className="brand-name">TAHIMIK</span>
            <span className="brand-role">Annotator</span>
          </div>
        </div>

        {/* User info + sign out */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "10px",
            flexWrap: "wrap",
          }}
        >
          <button
            className="theme-toggle"
            onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
          >
            {theme === "dark" ? (
              <SunMedium size={15} />
            ) : (
              <MoonStar size={15} />
            )}
            {theme === "dark" ? "Light" : "Dark"}
          </button>
          {user.photoURL && (
            <img
              src={user.photoURL}
              alt=""
              style={{
                width: "32px",
                height: "32px",
                borderRadius: "50%",
                border: "2px solid var(--panel-border)",
              }}
            />
          )}
          <button
            className="btn btn-secondary"
            style={{ padding: "7px 14px", fontSize: "0.85rem" }}
            onClick={handleSignOut}
          >
            <LogOut size={15} /> Sign out
          </button>
        </div>
      </nav>

      <section className="mode-panel">
        <div className="mode-switcher">
          <button
            className={`btn mode-btn ${mode === "normalization" ? "active" : ""}`}
            onClick={() => setMode("normalization")}
          >
            <PenTool size={16} /> Normalization
          </button>
          <button
            className={`btn mode-btn ${mode === "reliability" ? "active" : ""}`}
            onClick={() => setMode("reliability")}
          >
            <CheckSquare size={16} /> Reliability Labeling
          </button>
        </div>
      </section>

      {mode === "normalization" ? (
        <NormalizationTask user={user} userProfile={userProfile} />
      ) : (
        <ReliabilityLabelingTask user={user} userProfile={userProfile} />
      )}
    </div>
  );
}

function AdminLayout({ user }) {
  const [theme, setTheme] = useState(() => {
    if (typeof window === "undefined") return "light";
    return window.localStorage.getItem("tahimik-theme") || "light";
  });

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    window.localStorage.setItem("tahimik-theme", theme);
  }, [theme]);

  const handleSignOut = () => signOutSupabase();


  return (
    <div className="app-container">
      <nav className="navbar">
        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
          <div className="brand-block">
            <span className="brand-name">TAHIMIK</span>
            <span className="brand-role">Admin Panel</span>
          </div>
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "10px",
            flexWrap: "wrap",
          }}
        >
          <button
            className="theme-toggle"
            onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
          >
            {theme === "dark" ? (
              <SunMedium size={15} />
            ) : (
              <MoonStar size={15} />
            )}
            {theme === "dark" ? "Light" : "Dark"}
          </button>
          {user.photoURL && (
            <img
              src={user.photoURL}
              alt=""
              style={{
                width: "32px",
                height: "32px",
                borderRadius: "50%",
                border: "2px solid var(--panel-border)",
              }}
            />
          )}
          <button
            className="btn btn-secondary"
            style={{ padding: "7px 14px", fontSize: "0.85rem" }}
            onClick={handleSignOut}
          >
            <LogOut size={15} /> Sign out
          </button>
        </div>
      </nav>
      <AdminPanel user={user} />
    </div>
  );
}

function App() {
  const { user, userProfile, loading } = useAuth();

  if (loading) return <LoadingScreen />;
  if (!user) return <LoginPage />;
  if (!userProfile) return <LoadingScreen />;

  if (userProfile.role === "admin") return <AdminLayout user={user} />;
  return <AnnotatorLayout user={user} userProfile={userProfile} />;
}

export default App;







