import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Headphones, ShieldCheck, Clock, FileCheck, AlertCircle, ArrowRight } from 'lucide-react';
import { apiRequest } from '../api';
import { useAuth } from '../context/AuthContext';
import { getHomeRouteForRole } from '../utils/format';

const DEMO_ACCOUNTS = [
  { role: 'Admin', email: 'admin@helpdesk.local', password: 'Admin123!', desc: 'Users, categories & full access' },
  { role: 'Team Lead', email: 'lead@helpdesk.local', password: 'Lead123!', desc: 'Assign, prioritize & dashboard' },
  { role: 'Support Agent', email: 'agent@helpdesk.local', password: 'Agent123!', desc: 'Queue, take & resolve tickets' },
  { role: 'Requester', email: 'requester@helpdesk.local', password: 'Requester123!', desc: 'Submit & track own tickets' },
];

export default function AuthPage() {
  const { login, register } = useAuth();
  const navigate = useNavigate();

  const [mode, setMode] = useState('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [showDemoAccounts, setShowDemoAccounts] = useState(false);

  useEffect(() => {
    apiRequest('/config')
      .then((cfg) => setShowDemoAccounts(Boolean(cfg?.showDemoAccounts)))
      .catch(() => setShowDemoAccounts(false));
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (mode === 'register') {
      if (name.trim().length < 2) {
        return setError('Please enter your full name (at least 2 characters).');
      }
      if (password.length < 6) {
        return setError('Password must be at least 6 characters.');
      }
      if (password !== confirmPassword) {
        return setError('Passwords do not match.');
      }
    }

    setSubmitting(true);
    try {
      const loggedUser =
        mode === 'login'
          ? await login(email.trim(), password)
          : await register(name.trim(), email.trim(), password);
      navigate(getHomeRouteForRole(loggedUser.role), { replace: true });
    } catch (err) {
      setError(err.message || 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemoLogin = async (acct) => {
    setError('');
    setMode('login');
    setEmail(acct.email);
    setPassword(acct.password);
    setSubmitting(true);
    try {
      const loggedUser = await login(acct.email, acct.password);
      navigate(getHomeRouteForRole(loggedUser.role), { replace: true });
    } catch (err) {
      setError(err.message || 'Could not sign in to demo account.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen bg-slate-50">
      {/* Left branding panel */}
      <div className="hidden flex-col justify-between bg-slate-900 p-10 text-white lg:flex lg:w-[46%]">
        <div>
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 shadow-lg shadow-indigo-900/40">
              <Headphones className="h-5 w-5 text-white" />
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-tight">HelpDesk Pro</h1>
              <p className="text-xs text-slate-400">Complaint & Support Ticket Platform</p>
            </div>
          </div>

          <div className="mt-14 max-w-md">
            <h2 className="text-3xl font-bold leading-tight tracking-tight text-white">
              Every request tracked, owned, and resolved on time.
            </h2>
            <p className="mt-4 text-sm leading-relaxed text-slate-300">
              Eliminate lost emails and duplicate ownership. HelpDesk Pro gives every complaint a
              unique reference number, SLA deadline, strict status workflow, and full audit trail.
            </p>
          </div>

          <div className="mt-10 space-y-4 max-w-md">
            <div className="flex items-start gap-3.5 rounded-xl border border-slate-800 bg-slate-800/40 p-4">
              <Clock className="mt-0.5 h-5 w-5 shrink-0 text-indigo-400" />
              <div>
                <p className="text-sm font-semibold text-white">Automated SLA Tracking</p>
                <p className="mt-0.5 text-xs text-slate-400">
                  Urgent 4h · High 24h · Medium 48h · Low 72h with live overdue alerts.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3.5 rounded-xl border border-slate-800 bg-slate-800/40 p-4">
              <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-indigo-400" />
              <div>
                <p className="text-sm font-semibold text-white">Role-Based Access Control</p>
                <p className="mt-0.5 text-xs text-slate-400">
                  Dedicated workspaces for Requesters, Support Agents, Team Leads, and Admins.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3.5 rounded-xl border border-slate-800 bg-slate-800/40 p-4">
              <FileCheck className="mt-0.5 h-5 w-5 shrink-0 text-indigo-400" />
              <div>
                <p className="text-sm font-semibold text-white">Complete Audit & History</p>
                <p className="mt-0.5 text-xs text-slate-400">
                  Timestamped status transitions, assignment records, comments, and resolution notes.
                </p>
              </div>
            </div>
          </div>
        </div>

        <p className="text-xs text-slate-500">
          HelpDesk Pro · Secure JWT Auth · SQLite & Prisma
        </p>
      </div>

      {/* Right form panel */}
      <div className="flex flex-1 flex-col items-center justify-center px-4 py-10 sm:px-8">
        <div className="w-full max-w-md">
          {/* Mobile brand */}
          <div className="mb-8 flex items-center justify-center gap-2.5 lg:hidden">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-600 text-white">
              <Headphones className="h-5 w-5" />
            </div>
            <span className="text-lg font-bold text-slate-900">HelpDesk Pro</span>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-7 shadow-sm">
            {/* Mode Tabs */}
            <div className="mb-6 grid grid-cols-2 rounded-lg bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError('');
                }}
                className={`rounded-md py-2 text-sm font-semibold transition ${
                  mode === 'login'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-500 hover:text-slate-700'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setError('');
                }}
                className={`rounded-md py-2 text-sm font-semibold transition ${
                  mode === 'register'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-500 hover:text-slate-700'
                }`}
              >
                Register
              </button>
            </div>

            <h2 className="text-xl font-bold tracking-tight text-slate-900">
              {mode === 'login' ? 'Welcome back' : 'Create requester account'}
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              {mode === 'login'
                ? 'Sign in with your account to view and manage tickets.'
                : 'Register to submit support requests and track their status.'}
            </p>

            {error && (
              <div className="mt-4 flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              {mode === 'register' && (
                <div>
                  <label htmlFor="name" className="mb-1.5 block text-xs font-semibold text-slate-700">
                    Full Name
                  </label>
                  <input
                    id="name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Jordan Taylor"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  />
                </div>
              )}

              <div>
                <label htmlFor="email" className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Email Address
                </label>
                <input
                  id="email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@company.com"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>

              <div>
                <label htmlFor="password" className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Password
                </label>
                <input
                  id="password"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>

              {mode === 'register' && (
                <div>
                  <label htmlFor="confirmPassword" className="mb-1.5 block text-xs font-semibold text-slate-700">
                    Confirm Password
                  </label>
                  <input
                    id="confirmPassword"
                    type="password"
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 disabled:opacity-60"
              >
                {submitting
                  ? mode === 'login'
                    ? 'Signing in...'
                    : 'Creating account...'
                  : mode === 'login'
                    ? 'Sign In'
                    : 'Create Account'}
                {!submitting && <ArrowRight className="h-4 w-4" />}
              </button>
            </form>
          </div>

          {/* Demo Accounts Quick Sign-in (hidden in production unless SHOW_DEMO_ACCOUNTS=true) */}
          {showDemoAccounts && (
            <div className="mt-6">
              <p className="mb-2.5 text-center text-xs font-semibold uppercase tracking-wider text-slate-400">
                Quick Sign-In with Demo Accounts
              </p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {DEMO_ACCOUNTS.map((acct) => (
                  <button
                    key={acct.role}
                    type="button"
                    disabled={submitting}
                    onClick={() => handleDemoLogin(acct)}
                    className="rounded-xl border border-slate-200 bg-white p-3 text-left transition hover:border-indigo-300 hover:bg-indigo-50/40 disabled:opacity-50"
                  >
                    <p className="text-xs font-bold text-slate-900">{acct.role}</p>
                    <p className="mt-0.5 truncate font-mono text-[10px] text-indigo-600">{acct.email}</p>
                    <p className="mt-1 text-[11px] text-slate-500">{acct.desc}</p>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
