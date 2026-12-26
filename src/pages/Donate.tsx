import { useState } from 'react';
import { usePageMeta } from '../lib/usePageMeta';
import { Calculator, Info, Package, Phone, Users } from 'lucide-react';
import ExternalLinkButton from '../components/ExternalLinkButton';
import NotSentNotice from '../components/NotSentNotice';
import { FOODBANK, FOOD_SEARCH } from '../lib/localHelp';

const cardClass = 'bg-white rounded-3xl p-5 sm:p-8 border border-stone-100 shadow-[0_2px_8px_rgba(0,0,0,0.04)]';
const phoneClass = 'flex min-h-11 items-center gap-2 font-semibold text-emerald-800 underline underline-offset-2 hover:text-emerald-900';

export default function Donate() {
  usePageMeta('Donate');
  const [participants, setParticipants] = useState<number>(100);
  const [itemsPerParticipant, setItemsPerParticipant] = useState<number>(2);
  const estimatedItems = Math.max(0, Math.round(participants * itemsPerParticipant));

  return (
    <div className="max-w-4xl mx-auto space-y-8">
      <div>
        <h1 className="text-3xl font-bold text-stone-800 mb-2">Donate</h1>
        <p className="text-stone-600 font-medium">Where to give money or food near St. Louis.</p>
      </div>

      <NotSentNotice storageKey="donate.foodLogged">
        <p>
          <strong>The food donation you logged here was not sent to anyone.</strong> This page said it was recorded, but
          that was wrong. If you need a receipt, please ask the place where you dropped off the food.
        </p>
      </NotSentNotice>

      <div className="bg-blue-50 text-blue-900 p-4 rounded-2xl border border-blue-100 text-sm font-medium flex items-start gap-3">
        <Info className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
        <div className="space-y-2">
          <p>
            To help people get food, give to a food bank. This website does not collect food, or money for food. The
            two food banks below take both. They are separate organizations, not part of this website. Ask them for a
            receipt when you give.
          </p>
          <p>
            The Venmo and Cash App links at the bottom of this page are different. They help pay for building this
            website. They do not buy food.
          </p>
        </div>
      </div>

      <div className="grid md:grid-cols-2 gap-8">
        <div className={cardClass}>
          <h2 className="text-xl font-semibold text-stone-800 mb-4">{FOODBANK.name}</h2>
          <ExternalLinkButton href={FOODBANK.giveMoney}>Give money</ExternalLinkButton>
          <ExternalLinkButton href={FOODBANK.giveFood}>Give food or run a food drive</ExternalLinkButton>
          <a href={FOODBANK.tel} className={phoneClass}>
            <Phone className="w-4 h-4 shrink-0" aria-hidden="true" /> Call {FOODBANK.phone}
          </a>
        </div>

        <div className={cardClass}>
          <h2 className="text-xl font-semibold text-stone-800 mb-4">{FOOD_SEARCH.name}</h2>
          <ExternalLinkButton href={FOOD_SEARCH.website}>Give money (choose Donate on their website)</ExternalLinkButton>
          <ExternalLinkButton href={FOOD_SEARCH.giveFood}>Give food or run a food drive</ExternalLinkButton>
          <a href={FOOD_SEARCH.tel} className={phoneClass}>
            <Phone className="w-4 h-4 shrink-0" aria-hidden="true" /> Call {FOOD_SEARCH.phone}
          </a>
        </div>
      </div>

      <div className="bg-amber-50 rounded-3xl p-5 sm:p-8 border border-amber-100 shadow-[0_2px_8px_rgba(0,0,0,0.04)]">
        <h2 className="text-2xl font-bold text-amber-800 mb-3 flex items-center gap-3">
          <Calculator className="w-7 h-7 text-amber-600 shrink-0" aria-hidden="true" />
          Food Drive Calculator
        </h2>
        <p className="text-amber-800 mb-8 text-sm font-medium">
          Planning a food drive? Estimate how many items people might bring. Nothing you type is saved or sent.
        </p>

        <div className="grid md:grid-cols-2 gap-8">
          <div className="space-y-6">
            <div>
              <label htmlFor="drive-participants" className="text-sm font-medium text-amber-800 mb-2 flex items-center gap-2">
                <Users className="w-4 h-4" aria-hidden="true" /> Number of Participants
              </label>
              <input
                id="drive-participants"
                type="number"
                min="0"
                value={participants}
                onChange={(e) => setParticipants(Number(e.target.value))}
                className="w-full px-4 py-3 border border-amber-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500 focus:border-transparent bg-white shadow-sm"
              />
            </div>
            <div>
              <label htmlFor="drive-items" className="text-sm font-medium text-amber-800 mb-2 flex items-center gap-2">
                <Package className="w-4 h-4" aria-hidden="true" /> Items per Participant
              </label>
              <input
                id="drive-items"
                type="number"
                min="0"
                value={itemsPerParticipant}
                onChange={(e) => setItemsPerParticipant(Number(e.target.value))}
                className="w-full px-4 py-3 border border-amber-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500 focus:border-transparent bg-white shadow-sm"
              />
            </div>
          </div>

          <div className="bg-white rounded-2xl p-5 sm:p-8 shadow-sm border border-amber-200 text-center flex flex-col justify-center">
            <span className="block text-sm font-bold text-stone-500 uppercase tracking-wider mb-2">Estimated Collection</span>
            <span className="block text-6xl font-black text-amber-600 tracking-tight">{estimatedItems.toLocaleString()}</span>
            <span className="block text-xl font-semibold text-stone-600 mt-2">Items</span>
          </div>
        </div>
      </div>
    </div>
  );
}
