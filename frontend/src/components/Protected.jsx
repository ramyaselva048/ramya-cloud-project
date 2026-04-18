import React from "react";
import { Navigate } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";

export default function Protected({ children }) {
  const { user, status } = useAuth();
  if (status === "checking") {
    return (
      <div data-testid="auth-loading" className="flex h-screen w-full items-center justify-center">
        <div className="font-mono text-xs uppercase tracking-[0.3em] text-muted-foreground animate-pulse">
          Verifying session
        </div>
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  return children;
}
