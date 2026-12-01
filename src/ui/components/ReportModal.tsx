import type { FC } from "hono/jsx";

export const ReportModal: FC = () => {
  return (
    <div
      id="ghost-report-modal"
      className="hidden fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
    >
      <div className="w-full max-w-md rounded-2xl bg-slate-900 border border-slate-800 p-6 shadow-2xl">
        <h3 className="text-lg font-semibold text-white">Report Content</h3>
        <p className="text-sm text-slate-400 mt-1">
          Flag spam, malware, broken links, or policy violations for moderators.
        </p>
        <form onsubmit="return window.submitReportForm(event)" className="mt-4 space-y-4">
          <input id="report-target-type" type="hidden" value="" />
          <input id="report-target-id" type="hidden" value="" />
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">Reason</label>
            <select
              id="report-reason"
              className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white"
            >
              <option value="spam">Spam</option>
              <option value="malware">Malware / Unsafe Link</option>
              <option value="broken_link">Broken Demo or Repo Link</option>
              <option value="harassment">Harassment</option>
              <option value="other">Other</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">
              Details (optional)
            </label>
            <textarea
              id="report-note"
              rows={3}
              maxLength={1000}
              className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white"
              placeholder="Add helpful context..."
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onclick="window.closeReportModal()"
              className="px-4 py-2 rounded-lg text-sm bg-slate-800 text-slate-300 hover:bg-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg text-sm font-medium bg-rose-600 text-white hover:bg-rose-500"
            >
              Submit Report
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
