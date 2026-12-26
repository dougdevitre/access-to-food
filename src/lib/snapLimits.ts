// SNAP gross monthly income limits: 130% of the federal poverty level, for the
// 48 states and D.C. They change every October 1. When they do, update this
// file from the state's flyer; until then the page says the numbers are old
// instead of using them.
export const SNAP_LIMITS = {
  from: '2026-10-01',
  through: '2027-09-30',
  /** Limit for 1 to 8 people, in dollars a month before taxes and deductions. */
  bySize: [1729, 2345, 2960, 3575, 4191, 4806, 5421, 6037],
  eachAddedPerson: 616,
  source: 'https://dssmanuals.mo.gov/wp-content/uploads/2021/10/snap-changes-flyer.pdf',
  checkedOn: '2026-12-25',
} as const;

export function grossLimit(people: number): number {
  const sizes = SNAP_LIMITS.bySize;
  if (people <= sizes.length) return sizes[people - 1];
  return sizes[sizes.length - 1] + (people - sizes.length) * SNAP_LIMITS.eachAddedPerson;
}

export type IncomeCheck =
  | { status: 'at_or_below'; limit: number }
  | { status: 'above'; limit: number }
  | { status: 'limits_out_of_date' }
  | { status: 'not_a_number' };

/** Today's date in St. Louis, as YYYY-MM-DD. */
function todayInStLouis(now: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(now);
}

/** Compares one income with the first SNAP limit. It never decides who qualifies. */
export function checkIncome(people: number, monthlyIncome: number, now: Date = new Date()): IncomeCheck {
  if (!Number.isInteger(people) || people < 1 || !Number.isFinite(monthlyIncome) || monthlyIncome < 0) {
    return { status: 'not_a_number' };
  }
  const today = todayInStLouis(now);
  if (today < SNAP_LIMITS.from || today > SNAP_LIMITS.through) return { status: 'limits_out_of_date' };
  const limit = grossLimit(people);
  return { status: monthlyIncome <= limit ? 'at_or_below' : 'above', limit };
}
