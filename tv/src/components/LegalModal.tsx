import { CheckCircle2, Mail, ShieldCheck, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';

export type LegalTab = 'takedown' | 'contact' | 'privacy' | 'disclosure' | 'terms';

interface LegalModalProps {
  activeTab: LegalTab | null;
  onSelectTab: (tab: LegalTab) => void;
  onClose: () => void;
}

const CONTACT_EMAIL = 'm2a@marketing2advertising.com';

const TABS: Array<{ id: LegalTab; label: string }> = [
  { id: 'takedown', label: 'Takedown' },
  { id: 'contact', label: 'Contact' },
  { id: 'privacy', label: 'Privacy' },
  { id: 'disclosure', label: 'Disclosure' },
  { id: 'terms', label: 'Terms' },
];

export function LegalModal({ activeTab, onSelectTab, onClose }: LegalModalProps) {
  const [channelName, setChannelName] = useState('');
  const [streamUrl, setStreamUrl] = useState('');
  const [requesterEmail, setRequesterEmail] = useState('');
  const [reason, setReason] = useState('');
  const [submitted, setSubmitted] = useState(false);

  if (!activeTab) return null;

  const handleTakedownSubmit = (e: FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
  };

  const mailtoHref = `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(
    `m2a tv Index Removal Request${channelName ? `: ${channelName}` : ''}`
  )}&body=${encodeURIComponent(
    `Channel Name: ${channelName}\nStream / Page URL: ${streamUrl}\nContact Email: ${requesterEmail}\nDetails: ${reason}`
  )}`;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="m2a tv Legal and Support Information"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl max-h-[88vh] flex flex-col rounded-xl border border-[#1E355C] bg-[#081222] shadow-[0_24px_60px_rgba(0,0,0,0.75)] overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-4 border-b border-[#162844] bg-[#0A1629] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-5 h-5 text-[#38BDF8] shrink-0" />
            <h2 className="font-display text-lg font-semibold text-white">m2a tv</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close legal dialog"
            className="rounded-lg p-1.5 text-[#8AA5C8] hover:bg-white/[0.06] hover:text-white transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Section Tabs */}
        <div
          role="tablist"
          aria-label="Legal sections"
          className="flex items-center gap-1 overflow-x-auto border-b border-[#162844] bg-[#07101F] px-5 py-2.5"
        >
          {TABS.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setSubmitted(false);
                  onSelectTab(tab.id);
                }}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#0099FF] text-white'
                    : 'text-[#8AA5C8] hover:bg-white/[0.05] hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-4 text-sm leading-relaxed text-[#B7CAE4]">
          {activeTab === 'takedown' && (
            <div className="space-y-4">
              <div>
                <h3 className="font-display text-base font-semibold text-white">
                  Takedown &amp; Index Removal Request
                </h3>
                <p className="mt-1 text-xs text-[#8AA5C8]">
                  m2a tv is a directory of publicly available live TV streams and does not host, store, upload, or own any media streams. Copyright holders or authorized representatives may request removal of any listing from our index below or by emailing{' '}
                  <a
                    href={`mailto:${CONTACT_EMAIL}`}
                    className="text-[#38BDF8] hover:underline"
                  >
                    {CONTACT_EMAIL}
                  </a>
                  .
                </p>
              </div>

              {submitted ? (
                <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 space-y-3">
                  <div className="flex items-start gap-2.5">
                    <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <p className="text-sm font-semibold text-white">
                        Removal Request Prepared
                      </p>
                      <p className="text-xs text-[#B7CAE4]">
                        Send your prepared notice directly to our compliance team at{' '}
                        <span className="font-mono text-[#38BDF8]">{CONTACT_EMAIL}</span> to complete verification and index delisting.
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <a
                      href={mailtoHref}
                      className="inline-flex items-center gap-2 rounded-lg bg-[#0099FF] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0080D6] transition-colors"
                    >
                      <Mail className="w-3.5 h-3.5" />
                      <span>Send via Email Client</span>
                    </a>
                    <button
                      type="button"
                      onClick={() => setSubmitted(false)}
                      className="rounded-lg border border-[#233D66] bg-[#0B172C] px-3.5 py-2 text-xs font-medium text-[#9BB2D1] hover:text-white transition-colors"
                    >
                      Edit Details
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleTakedownSubmit} className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-[#9BB2D1] mb-1">
                        Channel Name or Slug
                      </label>
                      <input
                        type="text"
                        required
                        value={channelName}
                        onChange={(e) => setChannelName(e.target.value)}
                        placeholder="e.g. Example TV"
                        className="w-full rounded-lg border border-[#1B3154] bg-[#0A1629] px-3 py-2 text-xs text-white placeholder:text-[#5B779C] focus:border-[#0099FF] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#9BB2D1] mb-1">
                        Your Contact Email
                      </label>
                      <input
                        type="email"
                        required
                        value={requesterEmail}
                        onChange={(e) => setRequesterEmail(e.target.value)}
                        placeholder="rights@broadcaster.com"
                        className="w-full rounded-lg border border-[#1B3154] bg-[#0A1629] px-3 py-2 text-xs text-white placeholder:text-[#5B779C] focus:border-[#0099FF] focus:outline-none"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#9BB2D1] mb-1">
                      Stream URL or Directory Listing
                    </label>
                    <input
                      type="text"
                      value={streamUrl}
                      onChange={(e) => setStreamUrl(e.target.value)}
                      placeholder="https://..."
                      className="w-full rounded-lg border border-[#1B3154] bg-[#0A1629] px-3 py-2 text-xs text-white placeholder:text-[#5B779C] focus:border-[#0099FF] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#9BB2D1] mb-1">
                      Authority &amp; Removal Reason
                    </label>
                    <textarea
                      rows={3}
                      required
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      placeholder="Identify your organization, copyright ownership or authorization, and the specific listing to remove from the m2a tv index."
                      className="w-full rounded-lg border border-[#1B3154] bg-[#0A1629] px-3 py-2 text-xs text-white placeholder:text-[#5B779C] focus:border-[#0099FF] focus:outline-none"
                    />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <span className="text-[11px] text-[#7C98BD]">
                      Direct notices: <span className="font-mono text-[#9BB2D1]">{CONTACT_EMAIL}</span>
                    </span>
                    <button
                      type="submit"
                      className="rounded-lg bg-[#0099FF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0080D6] transition-colors"
                    >
                      Prepare Takedown Notice
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}

          {activeTab === 'contact' && (
            <div className="space-y-3">
              <h3 className="font-display text-base font-semibold text-white">Contact m2a tv</h3>
              <p>
                For general inquiries, channel directory updates, stream corrections, or rights-holder notices, reach us directly by email:
              </p>
              <div className="rounded-xl border border-[#1A2F50] bg-[#0A1629] p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <Mail className="w-4 h-4 text-[#38BDF8] shrink-0" />
                  <span className="font-mono text-xs text-white">{CONTACT_EMAIL}</span>
                </div>
                <a
                  href={`mailto:${CONTACT_EMAIL}`}
                  className="rounded-lg bg-[#0099FF] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#0080D6] transition-colors"
                >
                  Email Support
                </a>
              </div>
              <p className="text-xs text-[#8AA5C8]">
                Note: m2a tv does not operate or control originating broadcast servers. For broadcast-level content concerns, please also contact the originating third-party stream provider.
              </p>
            </div>
          )}

          {activeTab === 'privacy' && (
            <div className="space-y-3">
              <h3 className="font-display text-base font-semibold text-white">Privacy Policy</h3>
              <p>
                m2a tv stores your saved channels (&ldquo;My List&rdquo;), recently watched history, and offline DVR recordings locally in your browser&apos;s storage so your preferences persist across sessions without requiring an account.
              </p>
              <p>
                m2a tv displays advertisements served by Google AdSense and third-party advertising partners. Google and its partners may use cookies or similar identifiers to serve ads based on your prior visits to this site or other websites, measure ad performance, and prevent fraud. You may manage or opt out of personalized advertising through{' '}
                <a
                  href="https://adssettings.google.com"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#38BDF8] hover:underline"
                >
                  Google Ads Settings
                </a>{' '}
                or{' '}
                <a
                  href="https://www.aboutads.info/choices/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#38BDF8] hover:underline"
                >
                  aboutads.info
                </a>
                .
              </p>
              <p>
                When you play a channel, your browser connects to the third-party stream source or uses the m2a relay strictly to deliver the requested broadcast playlist and media segments. Third-party stream hosts operate under their own independent privacy policies.
              </p>
              <p className="text-xs text-[#8AA5C8]">
                Privacy questions can be sent to{' '}
                <a href={`mailto:${CONTACT_EMAIL}`} className="text-[#38BDF8] hover:underline">
                  {CONTACT_EMAIL}
                </a>
                .
              </p>
            </div>
          )}

          {activeTab === 'disclosure' && (
            <div className="space-y-3">
              <h3 className="font-display text-base font-semibold text-white">
                Directory &amp; Advertising Disclosure
              </h3>
              <p>
                m2a tv is a directory of publicly available live TV streams. It does not host, store, upload, or own any of the content, and is not affiliated with, endorsed by, or sponsored by the channels shown.
              </p>
              <p>
                Channel names, trademarks and broadcasts remain the property of their respective owners; channels are shown with a generic symbol for their genre, not the broadcaster&apos;s logo. Every stream is served by an independent third-party source that m2a tv does not control.
              </p>
              <div className="rounded-xl border border-[#1A2F50] bg-[#0A1629] p-4 space-y-2">
                <h4 className="font-display text-sm font-semibold text-white">
                  Advertising &amp; Monetization Disclosure
                </h4>
                <p className="text-xs leading-relaxed text-[#B7CAE4]">
                  To keep m2a tv free to access and help cover server, indexing, and bandwidth costs, this website displays third-party advertisements—including Google AdSense units clearly labeled &ldquo;Advertisement&rdquo; (such as below the video player). m2a tv may earn revenue when advertisements are viewed or clicked.
                </p>
                <p className="text-xs leading-relaxed text-[#B7CAE4]">
                  Third-party ad providers, including Google, may use cookies, web beacons, or device identifiers to deliver relevant advertisements and measure campaign performance. Paid placements and ad creatives are supplied independently by ad networks and are not affiliated with, endorsed by, or part of the live broadcast streams listed on m2a tv. You can adjust personalized ad preferences anytime via{' '}
                  <a
                    href="https://adssettings.google.com"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[#38BDF8] hover:underline"
                  >
                    Google Ads Settings
                  </a>
                  .
                </p>
              </div>
              <p>
                Copyright holders should raise any concern with the originating source that hosts the stream; you may also request removal from our index through the Takedown page or by emailing{' '}
                <a href={`mailto:${CONTACT_EMAIL}`} className="text-[#38BDF8] hover:underline">
                  {CONTACT_EMAIL}
                </a>
                .
              </p>
            </div>
          )}

          {activeTab === 'terms' && (
            <div className="space-y-3">
              <h3 className="font-display text-base font-semibold text-white">Terms of Use</h3>
              <p>
                By using m2a tv, you acknowledge that all listed channels link to publicly accessible third-party broadcasts whose availability, quality, and regional restrictions are determined solely by their respective originating sources.
              </p>
              <p>
                m2a tv provides this directory on an &ldquo;as is&rdquo; basis without warranties of continuous availability. You agree to comply with applicable local broadcast regulations and intellectual property laws when accessing third-party streams.
              </p>
              <p className="text-xs text-[#8AA5C8]">
                Questions regarding these terms may be directed to{' '}
                <a href={`mailto:${CONTACT_EMAIL}`} className="text-[#38BDF8] hover:underline">
                  {CONTACT_EMAIL}
                </a>
                .
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
