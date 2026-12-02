import React, { useState } from 'react';
import { fmt, generateQuickbooksDescription } from '../lib/api.js';
import { includedBullets } from '../lib/included.js';

// Client-ready proposal: the document that gets printed or saved as a PDF and
// sent to the customer. Never shows cost, margin or profit. The scope text is
// drafted in plain language for the customer (not the QuickBooks line-item
// voice) and stays editable; nothing here is sent anywhere — the owner prints
// or saves it.
export default function Proposal({ estimate, intake, company, onBack }) {
  const [scope, setScope] = useState('');
  const [terms, setTerms] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const today = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
  const total = estimate.totals.final_price;
  const cardFee = estimate.totals.card_fee || 0;
  const sf = intake.total_sf || 0;
  const product = estimate.input?.product_name || '';
  const bullets = includedBullets(estimate);
  const name = company?.name || 'Bearcat Turf';

  const draftScope = async () => {
    setBusy(true);
    setError(null);
    try {
      const r = await generateQuickbooksDescription(estimate, intake, 'proposal');
      setScope(r.description);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      {/* Owner-only controls — never printed */}
      <div className="no-print mb-4 max-w-3xl mx-auto">
        <div className="flex flex-wrap gap-2 items-center justify-between">
          <button onClick={onBack} className="text-hunter underline">← Back to Estimate</button>
          <button onClick={() => window.print()}
            className="bg-brand-action text-white px-4 py-2 rounded-md font-semibold shadow-sm ring-1 ring-brand-action/30 transition hover:brightness-110">
            Print / Save PDF
          </button>
        </div>
        <div className="mt-4 bg-white border border-sageMuted rounded-lg p-4 space-y-4">
          <div>
            <div className="flex items-center justify-between mb-1">
              <label htmlFor="proposal-scope" className="text-sm font-semibold text-hunter">Scope of work</label>
              <button onClick={draftScope} disabled={busy}
                className="text-sm bg-brand-green text-white px-3 py-1.5 rounded-md font-semibold disabled:opacity-50">
                {busy ? 'Drafting…' : scope ? 'Redraft with AI' : 'Draft with AI'}
              </button>
            </div>
            <textarea id="proposal-scope" value={scope} onChange={e => setScope(e.target.value)} rows={6}
              placeholder="Describe the work in plain words, or draft it with AI and edit. Left blank, this section is left off the proposal."
              className="w-full border border-sageMuted rounded-md p-2 text-sm" />
            {error && <div role="alert" className="text-sm text-red-700 mt-1">{error}</div>}
          </div>
          <div>
            <label htmlFor="proposal-terms" className="text-sm font-semibold text-hunter block mb-1">Terms and next steps (optional)</label>
            <textarea id="proposal-terms" value={terms} onChange={e => setTerms(e.target.value)} rows={3}
              placeholder="Deposit, payment schedule, expected start, how long the price is good for. Left blank, this section is left off the proposal."
              className="w-full border border-sageMuted rounded-md p-2 text-sm" />
          </div>
        </div>
      </div>

      {/* The document */}
      <article aria-label="Customer proposal"
        className="bg-white border border-sageMuted rounded-lg p-10 shadow-sm max-w-3xl mx-auto print:border-0 print:shadow-none print:p-0 print:max-w-none print:text-[14px]">
        <header className="flex justify-between items-end border-b-4 border-hunter pb-4 mb-8 print:mb-5">
          <div>
            <div className="text-3xl font-bold text-hunter">{name}</div>
            <div className="text-sm text-hunter/70">Artificial Turf Installation · DFW</div>
          </div>
          <div className="text-right">
            <div className="text-xl font-bold tracking-widest text-hunter">PROPOSAL</div>
            <div className="text-sm text-hunter/70">{today}</div>
          </div>
        </header>

        <section className="grid grid-cols-2 gap-6 mb-8 print:mb-5">
          <div>
            <div className="text-xs uppercase tracking-wider text-hunter/60 mb-1">Prepared for</div>
            <div className="text-xl font-semibold text-hunter">{intake.customer_name || 'Customer'}</div>
            {intake.project_address && <div className="text-hunter/80">{intake.project_address}</div>}
          </div>
          <div>
            <div className="text-xs uppercase tracking-wider text-hunter/60 mb-1">Project</div>
            <div className="text-xl font-semibold text-hunter">{intake.project_type}</div>
            {sf > 0 && (
              <div className="text-hunter/80">{sf.toLocaleString()} square feet{product ? ` · ${product}` : ''}</div>
            )}
          </div>
        </section>

        {scope.trim() && (
          <section className="mb-8 print:mb-5">
            <h2 className="text-xs uppercase tracking-wider text-hunter/60 mb-2">Scope of work</h2>
            <p className="whitespace-pre-wrap leading-relaxed text-hunter">{scope.trim()}</p>
          </section>
        )}

        {bullets.length > 0 && (
          <section className="mb-8 print:mb-5 break-inside-avoid">
            <h2 className="text-xs uppercase tracking-wider text-hunter/60 mb-2">What's included</h2>
            <ul className="grid grid-cols-2 gap-x-6 gap-y-1.5 text-hunter">
              {bullets.map((b, i) => (
                <li key={i} className="flex items-start gap-2">
                  <span aria-hidden="true" className="text-burnt">✓</span><span>{b}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section className="mb-8 print:mb-5 break-inside-avoid rounded-lg border-2 border-hunter p-6 flex items-end justify-between gap-6">
          <div>
            <h2 className="text-xs uppercase tracking-wider text-hunter/60 mb-1">Your investment</h2>
            <div className="text-hunter/80 text-sm">
              All labor, materials and cleanup included.
              {cardFee > 0 && <> Includes a {fmt(cardFee)} card processing fee.</>}
            </div>
          </div>
          <div className="text-right">
            <div className="text-4xl font-bold text-hunter">{fmt(total)}</div>
            {sf > 0 && <div className="text-sm text-hunter/70">{fmt(estimate.totals.price_per_sf)} per square foot</div>}
          </div>
        </section>

        {company?.warranty && (
          <section className="mb-8 print:mb-5 break-inside-avoid">
            <h2 className="text-xs uppercase tracking-wider text-hunter/60 mb-2">Warranty</h2>
            <p className="text-hunter">{company.warranty}</p>
          </section>
        )}

        {terms.trim() && (
          <section className="mb-8 print:mb-5 break-inside-avoid">
            <h2 className="text-xs uppercase tracking-wider text-hunter/60 mb-2">Terms and next steps</h2>
            <p className="whitespace-pre-wrap leading-relaxed text-hunter">{terms.trim()}</p>
          </section>
        )}

        {/* break-before-avoid: never let the contact line land alone on a new page */}
        <footer className="break-inside-avoid break-before-avoid border-t border-hunter/20 pt-4 text-center text-sm text-hunter/80">
          <div className="font-semibold text-hunter">Ready to get started? Call or text {company?.phone}</div>
          <div>{name}{company?.website ? ` · ${company.website}` : ''}</div>
        </footer>
      </article>
    </div>
  );
}
