import { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  Users,
  Tags,
  History,
  Plus,
  Trash2,
  KeyRound,
  AlertCircle,
  CheckCircle2,
  RefreshCw,
  Edit3,
  Check,
  X,
} from 'lucide-react';
import { api } from '../api';
import { useAuth } from '../context/AuthContext';
import { RoleBadge } from '../components/Badges';
import { formatDateTime } from '../utils/format';

export default function AdminPanelPage() {
  const { user: currentUser } = useAuth();
  const [tab, setTab] = useState('users');
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  // Users state
  const [users, setUsers] = useState([]);
  const [userSearch, setUserSearch] = useState('');
  const [newUser, setNewUser] = useState({ name: '', email: '', password: '', role: 'AGENT' });
  const [showCreateUser, setShowCreateUser] = useState(false);
  const [resetTarget, setResetTarget] = useState(null);
  const [resetPassword, setResetPassword] = useState('');

  // Categories state
  const [categories, setCategories] = useState([]);
  const [newCat, setNewCat] = useState({ name: '', description: '' });
  const [editingCatId, setEditingCatId] = useState(null);
  const [editCatForm, setEditCatForm] = useState({ name: '', description: '' });

  // Audit state
  const [auditLogs, setAuditLogs] = useState([]);
  const [auditAction, setAuditAction] = useState('');

  const showSuccess = (msg) => {
    setFeedback(msg);
    setError('');
    setTimeout(() => setFeedback(''), 4000);
  };

  const loadUsers = useCallback(async () => {
    try {
      const data = await api.getUsers({ q: userSearch.trim() });
      setUsers(data.users || []);
    } catch (err) {
      setError(err.message);
    }
  }, [userSearch]);

  const loadCategories = useCallback(async () => {
    try {
      const data = await api.getCategories(true);
      setCategories(data.categories || []);
    } catch (err) {
      setError(err.message);
    }
  }, []);

  const loadAudit = useCallback(async () => {
    try {
      const data = await api.getAuditLogs({ action: auditAction, limit: 150 });
      setAuditLogs(data.logs || []);
    } catch (err) {
      setError(err.message);
    }
  }, [auditAction]);

  useEffect(() => {
    if (tab === 'users') loadUsers();
    if (tab === 'categories') loadCategories();
    if (tab === 'audit') loadAudit();
  }, [tab, loadUsers, loadCategories, loadAudit]);

  // --- User handlers ---
  const handleCreateUser = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await api.createUser(newUser);
      setNewUser({ name: '', email: '', password: '', role: 'AGENT' });
      setShowCreateUser(false);
      await loadUsers();
      showSuccess('User created successfully.');
    } catch (err) {
      setError(err.message);
    }
  };

  const handleRoleChange = async (userId, role) => {
    setError('');
    try {
      await api.updateUser(userId, { role });
      await loadUsers();
      showSuccess('User role updated.');
    } catch (err) {
      setError(err.message);
    }
  };

  const handleToggleUserActive = async (target) => {
    setError('');
    try {
      await api.updateUser(target.id, { isActive: !target.isActive });
      await loadUsers();
      showSuccess(`${target.name} ${target.isActive ? 'deactivated' : 'activated'}.`);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    if (!resetTarget) return;
    setError('');
    try {
      await api.updateUser(resetTarget.id, { password: resetPassword });
      showSuccess(`Password reset for ${resetTarget.name}.`);
      setResetTarget(null);
      setResetPassword('');
    } catch (err) {
      setError(err.message);
    }
  };

  // --- Category handlers ---
  const handleCreateCategory = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await api.createCategory(newCat);
      setNewCat({ name: '', description: '' });
      await loadCategories();
      showSuccess('Category created.');
    } catch (err) {
      setError(err.message);
    }
  };

  const handleToggleCatActive = async (cat) => {
    setError('');
    try {
      await api.updateCategory(cat.id, { isActive: !cat.isActive });
      await loadCategories();
      showSuccess(`Category "${cat.name}" ${cat.isActive ? 'deactivated' : 'activated'}.`);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleSaveEditCat = async (catId) => {
    setError('');
    try {
      await api.updateCategory(catId, editCatForm);
      setEditingCatId(null);
      await loadCategories();
      showSuccess('Category updated.');
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDeleteCat = async (cat) => {
    setError('');
    try {
      await api.deleteCategory(cat.id);
      await loadCategories();
      showSuccess(`Deleted category "${cat.name}".`);
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Admin Panel</h1>
        <p className="mt-1 text-sm text-slate-500">
          Manage user accounts, role permissions, ticket categories, and review the system audit log.
        </p>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {[
          { key: 'users', label: 'Users & Roles', icon: Users },
          { key: 'categories', label: 'Categories', icon: Tags },
          { key: 'audit', label: 'System Audit Log', icon: History },
        ].map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            type="button"
            onClick={() => {
              setTab(key);
              setError('');
            }}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition ${
              tab === key
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50'
            }`}
          >
            <Icon className="h-4 w-4" />
            {label}
          </button>
        ))}
      </div>

      {feedback && (
        <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}
      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* USERS TAB */}
      {tab === 'users' && (
        <div className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <input
              type="text"
              value={userSearch}
              onChange={(e) => setUserSearch(e.target.value)}
              placeholder="Search users by name or email..."
              className="w-full max-w-sm rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
            <button
              type="button"
              onClick={() => setShowCreateUser((v) => !v)}
              className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-xs hover:bg-indigo-700"
            >
              <Plus className="h-4 w-4" />
              Add User
            </button>
          </div>

          {showCreateUser && (
            <form
              onSubmit={handleCreateUser}
              className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-5"
            >
              <h3 className="text-sm font-bold text-slate-900">Create New User</h3>
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
                <input
                  type="text"
                  required
                  placeholder="Full name"
                  value={newUser.name}
                  onChange={(e) => setNewUser({ ...newUser, name: e.target.value })}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                />
                <input
                  type="email"
                  required
                  placeholder="Email address"
                  value={newUser.email}
                  onChange={(e) => setNewUser({ ...newUser, email: e.target.value })}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                />
                <input
                  type="password"
                  required
                  minLength={6}
                  placeholder="Password (min 6)"
                  value={newUser.password}
                  onChange={(e) => setNewUser({ ...newUser, password: e.target.value })}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                />
                <select
                  value={newUser.role}
                  onChange={(e) => setNewUser({ ...newUser, role: e.target.value })}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="REQUESTER">Requester</option>
                  <option value="AGENT">Support Agent</option>
                  <option value="TEAM_LEAD">Team Lead</option>
                  <option value="ADMIN">Admin</option>
                </select>
                <button
                  type="submit"
                  className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
                >
                  Create
                </button>
              </div>
            </form>
          )}

          {/* Reset password modal */}
          {resetTarget && (
            <form
              onSubmit={handleResetPassword}
              className="rounded-xl border border-amber-200 bg-amber-50 p-4 flex flex-wrap items-center gap-3"
            >
              <span className="text-sm font-medium text-amber-900">
                Reset password for <strong>{resetTarget.name}</strong>:
              </span>
              <input
                type="password"
                required
                minLength={6}
                value={resetPassword}
                onChange={(e) => setResetPassword(e.target.value)}
                placeholder="New password (min 6 chars)"
                className="rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-sm"
              />
              <button
                type="submit"
                className="rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700"
              >
                Save Password
              </button>
              <button
                type="button"
                onClick={() => {
                  setResetTarget(null);
                  setResetPassword('');
                }}
                className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-amber-900 hover:bg-amber-100"
              >
                Cancel
              </button>
            </form>
          )}

          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-4 py-3">User</th>
                    <th className="px-4 py-3">Role</th>
                    <th className="px-4 py-3">Tickets</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {users.map((u) => {
                    const isSelf = u.id === currentUser?.id;
                    return (
                      <tr key={u.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3">
                          <p className="font-semibold text-slate-900">
                            {u.name} {isSelf && <span className="text-xs text-indigo-600">(you)</span>}
                          </p>
                          <p className="text-xs text-slate-500">{u.email}</p>
                        </td>
                        <td className="px-4 py-3">
                          <select
                            value={u.role}
                            disabled={isSelf}
                            onChange={(e) => handleRoleChange(u.id, e.target.value)}
                            className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 disabled:bg-slate-100 disabled:text-slate-400"
                          >
                            <option value="REQUESTER">Requester</option>
                            <option value="AGENT">Support Agent</option>
                            <option value="TEAM_LEAD">Team Lead</option>
                            <option value="ADMIN">Admin</option>
                          </select>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600">
                          {u.requestedCount} submitted · {u.assignedCount} assigned
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                              u.isActive
                                ? 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200'
                                : 'bg-slate-100 text-slate-500 ring-1 ring-inset ring-slate-200'
                            }`}
                          >
                            {u.isActive ? 'Active' : 'Inactive'}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setResetTarget(u);
                                setResetPassword('');
                              }}
                              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                            >
                              <KeyRound className="h-3 w-3" />
                              Reset PW
                            </button>
                            <button
                              type="button"
                              disabled={isSelf}
                              onClick={() => handleToggleUserActive(u)}
                              className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                            >
                              {u.isActive ? 'Deactivate' : 'Activate'}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* CATEGORIES TAB */}
      {tab === 'categories' && (
        <div className="space-y-5">
          <form
            onSubmit={handleCreateCategory}
            className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
          >
            <h3 className="text-sm font-bold text-slate-900">Add New Category</h3>
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-12">
              <input
                type="text"
                required
                placeholder="Category name (e.g. Security)"
                value={newCat.name}
                onChange={(e) => setNewCat({ ...newCat, name: e.target.value })}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm sm:col-span-4"
              />
              <input
                type="text"
                placeholder="Short description"
                value={newCat.description}
                onChange={(e) => setNewCat({ ...newCat, description: e.target.value })}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm sm:col-span-6"
              />
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 sm:col-span-2"
              >
                <Plus className="h-4 w-4" />
                Add
              </button>
            </div>
          </form>

          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
            <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Description</th>
                  <th className="px-4 py-3">Tickets</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {categories.map((cat) => (
                  <tr key={cat.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-semibold text-slate-900">
                      {editingCatId === cat.id ? (
                        <input
                          type="text"
                          value={editCatForm.name}
                          onChange={(e) => setEditCatForm({ ...editCatForm, name: e.target.value })}
                          className="w-full rounded border border-slate-300 px-2 py-1 text-sm"
                        />
                      ) : (
                        cat.name
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {editingCatId === cat.id ? (
                        <input
                          type="text"
                          value={editCatForm.description}
                          onChange={(e) => setEditCatForm({ ...editCatForm, description: e.target.value })}
                          className="w-full rounded border border-slate-300 px-2 py-1 text-sm"
                        />
                      ) : (
                        cat.description || '—'
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs font-medium text-slate-700">
                      {cat._count?.tickets ?? 0}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          cat.isActive
                            ? 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200'
                            : 'bg-slate-100 text-slate-500 ring-1 ring-inset ring-slate-200'
                        }`}
                      >
                        {cat.isActive ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {editingCatId === cat.id ? (
                          <>
                            <button
                              type="button"
                              onClick={() => handleSaveEditCat(cat.id)}
                              className="rounded-md bg-emerald-600 p-1.5 text-white hover:bg-emerald-700"
                              title="Save"
                            >
                              <Check className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingCatId(null)}
                              className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                              title="Cancel"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingCatId(cat.id);
                                setEditCatForm({ name: cat.name, description: cat.description || '' });
                              }}
                              className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                              title="Edit"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleToggleCatActive(cat)}
                              className="rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                            >
                              {cat.isActive ? 'Disable' : 'Enable'}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteCat(cat)}
                              disabled={(cat._count?.tickets ?? 0) > 0}
                              className="rounded-md border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50 disabled:opacity-30"
                              title={
                                (cat._count?.tickets ?? 0) > 0
                                  ? 'Cannot delete category with existing tickets'
                                  : 'Delete unused category'
                              }
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
          </div>
        </div>
      )}

      {/* AUDIT LOG TAB */}
      {tab === 'audit' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <select
              value={auditAction}
              onChange={(e) => setAuditAction(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700"
            >
              <option value="">All Actions</option>
              <option value="TICKET_CREATED">TICKET_CREATED</option>
              <option value="TICKET_ASSIGNED">TICKET_ASSIGNED</option>
              <option value="TICKET_REASSIGNED">TICKET_REASSIGNED</option>
              <option value="PRIORITY_CHANGED">PRIORITY_CHANGED</option>
              <option value="STATUS_CHANGED">STATUS_CHANGED</option>
              <option value="TICKET_RESOLVED">TICKET_RESOLVED</option>
              <option value="TICKET_REOPENED">TICKET_REOPENED</option>
              <option value="COMMENT_ADDED">COMMENT_ADDED</option>
              <option value="ATTACHMENT_UPLOADED">ATTACHMENT_UPLOADED</option>
              <option value="USER_CREATED">USER_CREATED</option>
              <option value="USER_ROLE_CHANGED">USER_ROLE_CHANGED</option>
              <option value="CATEGORY_CREATED">CATEGORY_CREATED</option>
              <option value="CATEGORY_UPDATED">CATEGORY_UPDATED</option>
            </select>

            <button
              type="button"
              onClick={loadAudit}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <RefreshCw className="h-4 w-4" />
              Refresh
            </button>
          </div>

          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
                <thead className="bg-slate-50 uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Timestamp</th>
                    <th className="px-4 py-3">Actor</th>
                    <th className="px-4 py-3">Action</th>
                    <th className="px-4 py-3">Ticket</th>
                    <th className="px-4 py-3">Change / Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {auditLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50/70">
                      <td className="whitespace-nowrap px-4 py-3 text-slate-500">
                        {formatDateTime(log.createdAt)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <div className="flex items-center gap-2">
                          <span className="font-medium text-slate-900">{log.actor?.name}</span>
                          <RoleBadge role={log.actor?.role} />
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <span className="rounded bg-indigo-50 px-2 py-0.5 font-mono text-[10px] font-bold text-indigo-700">
                          {log.action}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        {log.ticket ? (
                          <Link
                            to={`/tickets/${log.ticket.id}`}
                            className="font-mono font-semibold text-indigo-600 hover:underline"
                          >
                            {log.ticket.referenceNumber}
                          </Link>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-slate-700">
                        {(log.oldValue || log.newValue) && (
                          <span className="mr-2 font-medium text-slate-900">
                            {log.oldValue ? `${log.oldValue} → ` : ''}
                            {log.newValue}
                          </span>
                        )}
                        <span className="text-slate-500">{log.details}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
