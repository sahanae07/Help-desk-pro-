import { useEffect, useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { Upload, X, FileText, Image as ImageIcon, AlertCircle, Send } from 'lucide-react';
import { api } from '../api';
import { formatBytes, SLA_HOURS } from '../utils/format';

const MAX_BYTES = 5 * 1024 * 1024;
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'application/pdf'];
const ALLOWED_EXTS = ['.jpg', '.jpeg', '.png', '.pdf'];

export default function SubmitTicketPage() {
  const navigate = useNavigate();
  const fileInputRef = useRef(null);

  const [categories, setCategories] = useState([]);
  const [loadingCats, setLoadingCats] = useState(true);
  const [categoryId, setCategoryId] = useState('');
  const [priority, setPriority] = useState('MEDIUM');
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [file, setFile] = useState(null);
  const [dragActive, setDragActive] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    api
      .getCategories()
      .then((data) => {
        setCategories(data.categories || []);
        if (data.categories?.length > 0) {
          setCategoryId(String(data.categories[0].id));
        }
      })
      .catch((err) => setError(err.message || 'Failed to load categories.'))
      .finally(() => setLoadingCats(false));
  }, []);

  const validateAndSetFile = (candidate) => {
    setError('');
    if (!candidate) {
      setFile(null);
      return;
    }
    const lowerName = (candidate.name || '').toLowerCase();
    const extOk = ALLOWED_EXTS.some((ext) => lowerName.endsWith(ext));
    const mimeOk = ALLOWED_TYPES.includes(candidate.type);

    if (!extOk || !mimeOk) {
      setError('Invalid file type. Only JPG, PNG, or PDF attachments are allowed.');
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }
    if (candidate.size > MAX_BYTES) {
      setError(`File is too large (${formatBytes(candidate.size)}). Maximum allowed size is 5 MB.`);
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }
    setFile(candidate);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setDragActive(false);
    const dropped = e.dataTransfer.files?.[0];
    if (dropped) validateAndSetFile(dropped);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!categoryId) return setError('Please select a category.');
    if (subject.trim().length < 4) return setError('Subject must be at least 4 characters.');
    if (description.trim().length < 10) return setError('Please provide a description of at least 10 characters.');

    const fd = new FormData();
    fd.append('categoryId', categoryId);
    fd.append('priority', priority);
    fd.append('subject', subject.trim());
    fd.append('description', description.trim());
    if (file) {
      fd.append('attachment', file);
    }

    setSubmitting(true);
    try {
      const data = await api.createTicket(fd);
      navigate(`/tickets/${data.ticket.id}`, {
        state: { banner: `Ticket ${data.ticket.referenceNumber} submitted successfully!` },
      });
    } catch (err) {
      setError(err.message || 'Failed to submit ticket.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Submit a Ticket</h1>
        <p className="mt-1 text-sm text-slate-500">
          Report a complaint or support request. You will receive a unique reference number immediately.
        </p>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8">
        {error && (
          <div className="mb-5 flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-700">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <div>
              <label htmlFor="category" className="mb-1.5 block text-xs font-semibold text-slate-700">
                Category <span className="text-rose-500">*</span>
              </label>
              <select
                id="category"
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                disabled={loadingCats}
                required
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 disabled:bg-slate-100"
              >
                {loadingCats ? (
                  <option>Loading categories...</option>
                ) : categories.length === 0 ? (
                  <option value="">No active categories</option>
                ) : (
                  categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))
                )}
              </select>
            </div>

            <div>
              <label htmlFor="priority" className="mb-1.5 block text-xs font-semibold text-slate-700">
                Urgency / Priority
              </label>
              <select
                id="priority"
                value={priority}
                onChange={(e) => setPriority(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              >
                <option value="LOW">Low (SLA: 72 hours)</option>
                <option value="MEDIUM">Medium (SLA: 48 hours)</option>
                <option value="HIGH">High (SLA: 24 hours)</option>
                <option value="URGENT">Urgent (SLA: 4 hours)</option>
              </select>
              <p className="mt-1 text-[11px] text-slate-400">
                Target resolution window: {SLA_HOURS[priority]} hours. Team leads may adjust priority after triage.
              </p>
            </div>
          </div>

          <div>
            <label htmlFor="subject" className="mb-1.5 block text-xs font-semibold text-slate-700">
              Subject <span className="text-rose-500">*</span>
            </label>
            <input
              id="subject"
              type="text"
              required
              maxLength={160}
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="e.g. Unable to access billing portal after password reset"
              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          <div>
            <label htmlFor="description" className="mb-1.5 block text-xs font-semibold text-slate-700">
              Description <span className="text-rose-500">*</span>
            </label>
            <textarea
              id="description"
              required
              rows={5}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe what happened, when it started, any error messages, and what you have already tried..."
              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          {/* Attachment */}
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Optional Attachment (JPG, PNG, or PDF · max 5 MB)
            </label>

            {!file ? (
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragActive(true);
                }}
                onDragLeave={() => setDragActive(false)}
                onDrop={handleDrop}
                onClick={() => fileInputRef.current?.click()}
                className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-7 text-center transition ${
                  dragActive
                    ? 'border-indigo-500 bg-indigo-50/60'
                    : 'border-slate-300 bg-slate-50/70 hover:border-indigo-400 hover:bg-indigo-50/30'
                }`}
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-indigo-600 shadow-xs ring-1 ring-slate-200">
                  <Upload className="h-5 w-5" />
                </div>
                <p className="mt-3 text-sm font-medium text-slate-700">
                  Click to upload or drag and drop
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  JPG, PNG, or PDF up to 5 MB
                </p>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf"
                  className="hidden"
                  onChange={(e) => validateAndSetFile(e.target.files?.[0] || null)}
                />
              </div>
            ) : (
              <div className="flex items-center justify-between rounded-xl border border-indigo-200 bg-indigo-50/50 px-4 py-3">
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white text-indigo-600 ring-1 ring-indigo-200">
                    {file.type === 'application/pdf' ? (
                      <FileText className="h-5 w-5" />
                    ) : (
                      <ImageIcon className="h-5 w-5" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-900">{file.name}</p>
                    <p className="text-xs text-slate-500">{formatBytes(file.size)}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => validateAndSetFile(null)}
                  className="rounded-lg p-1.5 text-slate-500 transition hover:bg-white hover:text-rose-600"
                  aria-label="Remove attachment"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-5">
            <button
              type="button"
              onClick={() => navigate(-1)}
              className="rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || loadingCats}
              className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-700 disabled:opacity-60"
            >
              <Send className="h-4 w-4" />
              {submitting ? 'Submitting...' : 'Submit Ticket'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
