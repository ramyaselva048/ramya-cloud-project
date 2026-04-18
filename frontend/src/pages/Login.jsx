import React, { useState } from "react";
import { Link, useNavigate, Navigate } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { Vault, ArrowRight } from "lucide-react";
import { toast } from "sonner";

const BG =
  "https://static.prod-images.emergentagent.com/jobs/dd4d4b75-6812-4c65-a8e2-cc427b209c49/images/0cf9623b8976edbe5c8da4840b16422691101227a4f39b0e5901e008d8101058.png";

export default function Login() {
  const { login, user, status } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  if (status === "ready" && user) return <Navigate to="/" replace />;

  const onSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    const res = await login(email.trim(), password);
    setLoading(false);
    if (res.ok) {
      toast.success("Welcome back");
      navigate("/");
    } else {
      toast.error(res.error);
    }
  };

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-[1.1fr_1fr] bg-background">
      <div className="relative hidden lg:block border-r border-border overflow-hidden">
        <img src={BG} alt="" className="absolute inset-0 h-full w-full object-cover" />
        <div className="absolute inset-0 bg-background/10" />
        <div className="relative h-full flex flex-col justify-between p-10">
          <div className="flex items-center gap-2">
            <div className="h-9 w-9 bg-foreground text-background flex items-center justify-center">
              <Vault className="h-4 w-4" />
            </div>
            <span className="font-display font-extrabold">SecureVault AI</span>
          </div>
          <div className="max-w-md">
            <div className="label-mono mb-3">Cloud storage · reimagined</div>
            <h1 className="font-display font-extrabold text-4xl sm:text-5xl leading-none tracking-tight">
              Your files, understood by machines. Locked for you.
            </h1>
            <p className="mt-5 text-muted-foreground">
              End-to-end encrypted object storage with on-arrival AI tagging, duplicate
              detection and safety screening.
            </p>
          </div>
          <div className="font-mono text-xs text-muted-foreground uppercase tracking-[0.25em]">
            v1.0 · auth · protected
          </div>
        </div>
      </div>

      <div className="flex items-center justify-center p-6 sm:p-12">
        <form
          onSubmit={onSubmit}
          className="w-full max-w-sm space-y-6 animate-fade-up"
          data-testid="login-form"
        >
          <div>
            <div className="label-mono mb-2">Step 01 / Access</div>
            <h2 className="font-display font-extrabold text-3xl tracking-tight">
              Log in to your vault
            </h2>
            <p className="text-sm text-muted-foreground mt-2">
              No account?{" "}
              <Link to="/signup" className="underline underline-offset-4 hover:text-primary" data-testid="login-to-signup-link">
                Create one
              </Link>
            </p>
          </div>

          <div className="space-y-3">
            <div>
              <label className="label-mono block mb-1.5">Email</label>
              <input
                data-testid="login-email-input"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="h-11 w-full border border-border bg-background px-3 outline-none focus:border-primary transition-colors"
              />
            </div>
            <div>
              <label className="label-mono block mb-1.5">Password</label>
              <input
                data-testid="login-password-input"
                type="password"
                autoComplete="current-password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="h-11 w-full border border-border bg-background px-3 outline-none focus:border-primary transition-colors"
              />
            </div>
          </div>

          <button
            type="submit"
            data-testid="login-submit-button"
            disabled={loading}
            className="w-full h-11 bg-foreground text-background font-medium inline-flex items-center justify-center gap-2 hover:bg-primary disabled:opacity-60 transition-colors"
          >
            {loading ? "Signing in…" : "Continue"}
            <ArrowRight className="h-4 w-4" />
          </button>

          <div className="text-xs text-muted-foreground font-mono">
            Demo: admin@securevault.ai / admin1234
          </div>
        </form>
      </div>
    </div>
  );
}
