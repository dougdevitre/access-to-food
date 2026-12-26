import { useState } from 'react';
import { Link } from 'react-router-dom';
import { usePageMeta } from '../lib/usePageMeta';
import { ArrowRight, Bus, FileText, Phone, CheckCircle2, Calculator, AlertCircle } from 'lucide-react';
import ExternalLinkButton from '../components/ExternalLinkButton';
import NotSentNotice from '../components/NotSentNotice';
import { FOODBANK, MISSOURI_SNAP } from '../lib/localHelp';
import { SNAP_LIMITS, checkIncome, type IncomeCheck } from '../lib/snapLimits';

const dollars = (amount: number) => `$${amount.toLocaleString('en-US')}`;

const longDate = (isoDate: string) =>
  new Date(`${isoDate}T12:00:00Z`).toLocaleDateString('en-US', {
    timeZone: 'UTC', year: 'numeric', month: 'long', day: 'numeric',
  });

function resultText(result: IncomeCheck, people: number): { title: string; body: string } {
  const household = people === 1 ? 'one person' : `${people} people`;
  switch (result.status) {
    case 'at_or_below':
      return {
        title: 'You may qualify.',
        body: `The first income limit for ${household} is ${dollars(result.limit)} a month, and yours is not above it. The state also looks at things like savings and expenses, so apply to find out.`,
      };
    case 'above':
      return {
        title: 'Your income is above the first limit. It is still worth asking.',
        body: `The first income limit for ${household} is ${dollars(result.limit)} a month. Different rules can apply if someone in your home is 60 or older or has a disability. Call the state to be sure.`,
      };
    case 'limits_out_of_date':
      return {
        title: 'Our numbers are out of date.',
        body: 'SNAP limits change every October, and this page has not been updated yet. Call the state for the current limits.',
      };
    case 'not_a_number':
      return {
        title: 'Please check the amount.',
        body: 'Type your monthly income as a number that is zero or more.',
      };
  }
}

export default function Snap() {
  usePageMeta('SNAP Help');
  const [householdSize, setHouseholdSize] = useState<number>(1);
  const [monthlyIncome, setMonthlyIncome] = useState<number | ''>('');
  const [result, setResult] = useState<IncomeCheck | null>(null);

  const good = result?.status === 'at_or_below';
  const text = result && resultText(result, householdSize);

  return (
    <div className="max-w-4xl mx-auto space-y-8">
      <NotSentNotice storageKey="snap.callbackSubmitted">
        <p>
          <strong>Your call-back request was not sent.</strong> You asked for a call back on this page before. The page
          said a team would call you, but that was wrong: no one received your request. We are sorry. Please call the
          state's SNAP line at{' '}
          <a href={MISSOURI_SNAP.tel} className="font-bold underline whitespace-nowrap">{MISSOURI_SNAP.phone}</a>. If you
          need food today, dial <a href="tel:211" className="font-bold underline whitespace-nowrap">2-1-1</a>.
        </p>
      </NotSentNotice>

      <div className="bg-blue-600 text-white rounded-3xl p-8 md:p-10 shadow-[0_2px_8px_rgba(0,0,0,0.04)]">
        <div className="flex flex-col md:flex-row gap-8 items-center">
          <div className="bg-blue-500/50 p-5 rounded-full shrink-0">
            <FileText className="w-12 h-12 text-blue-50" aria-hidden="true" />
          </div>
          <div className="text-center md:text-left">
            <h1 className="text-3xl md:text-4xl font-bold mb-3">SNAP Help</h1>
            <p className="text-white text-lg font-medium">
              SNAP (food stamps) helps people buy groceries. See where to apply and who can help.
            </p>
          </div>
        </div>
      </div>

      <Link
        to="/food-near-a-stop"
        className="bg-white rounded-3xl p-5 sm:p-6 border border-stone-200 shadow-[0_2px_8px_rgba(0,0,0,0.04)] hover:border-emerald-400 hover:bg-emerald-50 transition-colors flex items-center gap-4"
      >
        <Bus className="w-8 h-8 text-emerald-700 shrink-0" aria-hidden="true" />
        <span className="flex-grow">
          <span className="block font-bold text-stone-800 text-lg">Already have SNAP?</span>
          <span className="block text-stone-600 font-medium">Find stores that take it near a bus or MetroLink stop.</span>
        </span>
        <ArrowRight className="w-5 h-5 text-stone-500 shrink-0" aria-hidden="true" />
      </Link>

      <div className="grid md:grid-cols-2 gap-8">
        <div className="bg-stone-50 rounded-3xl p-6 sm:p-8 border border-stone-100 shadow-[0_2px_8px_rgba(0,0,0,0.04)]">
          <h2 className="text-2xl font-semibold text-stone-800 mb-2">Apply or get help</h2>
          <p className="text-stone-600 mb-6 font-medium">
            This website cannot take your application or call you back. These offices can help.
          </p>

          <div className="space-y-6">
            <div>
              <h3 className="font-bold text-stone-800">{MISSOURI_SNAP.name}</h3>
              <p className="text-sm text-stone-600 font-medium mt-1 mb-3">The state office that runs SNAP in Missouri.</p>
              <a href={MISSOURI_SNAP.tel} className="flex min-h-11 items-center justify-center gap-3 w-full bg-blue-600 text-white font-medium py-4 rounded-xl hover:bg-blue-700 transition-colors shadow-sm">
                <Phone className="w-5 h-5" aria-hidden="true" />
                Call {MISSOURI_SNAP.phone}
              </a>
              <ExternalLinkButton href={MISSOURI_SNAP.website}>Apply or learn more on the state's website</ExternalLinkButton>
            </div>

            <div className="pt-6 border-t border-stone-200">
              <h3 className="font-bold text-stone-800">{FOODBANK.name}</h3>
              <p className="text-sm text-stone-600 font-medium mt-1 mb-3">
                A separate organization, not part of this website. It helps people fill out the SNAP application, by appointment.
              </p>
              <a href={FOODBANK.tel} className="flex min-h-11 items-center justify-center gap-3 w-full bg-white text-blue-700 border border-blue-200 font-medium py-4 rounded-xl hover:bg-blue-50 transition-colors shadow-sm">
                <Phone className="w-5 h-5" aria-hidden="true" />
                Call {FOODBANK.phone}
              </a>
              <ExternalLinkButton href={FOODBANK.snap}>Set up a SNAP appointment</ExternalLinkButton>
            </div>

            <p className="text-sm text-stone-600 font-medium pt-6 border-t border-stone-200">
              Live outside Missouri? Dial <a href="tel:211" className="font-semibold underline">2-1-1</a> and ask who runs SNAP in your state.
            </p>
          </div>
        </div>

        <div className="bg-white rounded-3xl p-6 sm:p-8 border border-stone-100 shadow-[0_2px_8px_rgba(0,0,0,0.04)]">
          <h2 className="text-2xl font-semibold text-stone-800 mb-4 flex items-center gap-3">
            <Calculator className="w-6 h-6 text-blue-600" aria-hidden="true" />
            Quick income check
          </h2>
          <p className="text-stone-600 mb-8 text-sm font-medium">
            Compare your income with the first SNAP limit. This is a quick look, not a decision. Nothing you type is saved or sent.
          </p>

          <div className="space-y-6">
            <div>
              <label htmlFor="snap-household" className="block text-sm font-medium text-stone-700 mb-2">People in your household</label>
              <select
                id="snap-household"
                value={householdSize}
                onChange={(e) => {
                  setHouseholdSize(Number(e.target.value));
                  setResult(null);
                }}
                className="w-full border border-stone-200 rounded-xl px-4 py-3 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent bg-stone-50 hover:bg-stone-100 transition-colors cursor-pointer"
              >
                {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(num => (
                  <option key={num} value={num}>{num} {num === 1 ? 'Person' : 'People'}</option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="snap-income" className="block text-sm font-medium text-stone-700 mb-2">Monthly income before taxes</label>
              <div className="relative">
                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-stone-500 font-medium">$</span>
                <input
                  id="snap-income"
                  type="number"
                  min="0"
                  inputMode="decimal"
                  placeholder="Before taxes"
                  value={monthlyIncome}
                  onChange={(e) => {
                    setMonthlyIncome(e.target.value ? Number(e.target.value) : '');
                    setResult(null);
                  }}
                  className="w-full pl-8 pr-4 py-3 border border-stone-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent bg-stone-50 hover:bg-stone-100 transition-colors"
                />
              </div>
            </div>

            <button
              type="button"
              onClick={() => { if (monthlyIncome !== '') setResult(checkIncome(householdSize, monthlyIncome)); }}
              disabled={monthlyIncome === ''}
              className="w-full bg-blue-50 text-blue-700 font-medium py-3.5 rounded-xl hover:bg-blue-100 transition-colors disabled:opacity-50 disabled:cursor-not-allowed mt-4"
            >
              Check My Income
            </button>

            <div role="status">
              {text && (
                <div className={`mt-6 p-5 rounded-2xl border ${good ? 'bg-emerald-50 border-emerald-200' : 'bg-amber-50 border-amber-200'}`}>
                  <div className="flex items-start gap-4">
                    {good ? (
                      <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
                    ) : (
                      <AlertCircle className="w-6 h-6 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
                    )}
                    <div>
                      <h3 className={`font-semibold text-lg ${good ? 'text-emerald-800' : 'text-amber-800'}`}>{text.title}</h3>
                      <p className={`text-sm mt-1 ${good ? 'text-emerald-700' : 'text-amber-800'}`}>{text.body}</p>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="text-xs text-stone-600 font-medium">
              <p>
                Limits for {longDate(SNAP_LIMITS.from)} to {longDate(SNAP_LIMITS.through)}, from the Missouri Department of
                Social Services. They count income before taxes and deductions.
              </p>
              <ExternalLinkButton href={SNAP_LIMITS.source}>See the state's list of limits</ExternalLinkButton>
            </div>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-3xl p-6 sm:p-8 border border-stone-100 shadow-[0_2px_8px_rgba(0,0,0,0.04)]">
        <h2 className="text-2xl font-semibold text-stone-800 mb-2">What to have ready when you apply</h2>
        <p className="text-stone-600 font-medium mb-6">
          The state may ask for other papers too. If you are missing something, apply anyway and ask what else you can use.
        </p>
        <div className="grid sm:grid-cols-2 gap-6">
          <div className="bg-stone-50 p-6 rounded-2xl border border-stone-100 shadow-sm">
            <h3 className="font-bold text-stone-800 text-lg mb-2">ID</h3>
            <p className="text-sm text-stone-600 font-medium">Driver's license, state ID, or birth certificate.</p>
          </div>
          <div className="bg-stone-50 p-6 rounded-2xl border border-stone-100 shadow-sm">
            <h3 className="font-bold text-stone-800 text-lg mb-2">Proof of income</h3>
            <p className="text-sm text-stone-600 font-medium">Recent pay stubs or benefit letters.</p>
          </div>
          <div className="bg-stone-50 p-6 rounded-2xl border border-stone-100 shadow-sm">
            <h3 className="font-bold text-stone-800 text-lg mb-2">Proof of expenses</h3>
            <p className="text-sm text-stone-600 font-medium">Rent or mortgage, utility bills, child care costs, and medical bills.</p>
          </div>
          <div className="bg-stone-50 p-6 rounded-2xl border border-stone-100 shadow-sm">
            <h3 className="font-bold text-stone-800 text-lg mb-2">Proof of money in the bank</h3>
            <p className="text-sm text-stone-600 font-medium">Recent bank statements. Missouri began asking new applicants for this in October 2026.</p>
          </div>
        </div>
      </div>
    </div>
  );
}
