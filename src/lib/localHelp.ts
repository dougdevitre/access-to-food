// Real organizations this site points people to. Each one is independent:
// none of them runs, endorses or answers for access-to-food, and pages must
// not call them "our" team, partner or agency.
//
// Phone numbers and addresses were checked on the date below. Check them again
// before changing a page that uses them.
export const LOCAL_HELP_CHECKED = '2026-12-25';

/** The state office that runs SNAP in Missouri. */
export const MISSOURI_SNAP = {
  name: 'Missouri Family Support Division',
  phone: '1-855-373-4636',
  tel: 'tel:+18553734636',
  website: 'https://dss.mo.gov/food-assistance',
} as const;

export const FOODBANK = {
  name: 'St. Louis Area Foodbank',
  phone: '(314) 292-6262',
  tel: 'tel:+13142926262',
  website: 'https://stlfoodbank.org/',
  pantries: 'https://stlfoodbank.org/find-food/pantry-locations/',
  events: 'https://stlfoodbank.org/find-food/food-distribution-events/',
  snap: 'https://stlfoodbank.org/find-food/snap/',
  volunteer: 'https://stlfoodbank.org/give-time/volunteer-opportunities/',
  giveMoney: 'https://stlfoodbank.org/give-funds/',
  giveFood: 'https://stlfoodbank.org/give-food/',
} as const;

export const FOOD_SEARCH = {
  name: 'Operation Food Search',
  phone: '(314) 726-5355',
  tel: 'tel:+13147265355',
  website: 'https://www.operationfoodsearch.org/',
  pantries: 'https://www.operationfoodsearch.org/find-food/#food-map',
  giveFood: 'https://www.operationfoodsearch.org/how-to-help/give-food/food-fund-drive/',
} as const;
