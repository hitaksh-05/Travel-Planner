import type { Budget, Category } from './budget';
import type { DateStr } from './dates';
import type { Wish } from './fair';
import type { LegView } from './travel';

export const COST_LEVELS = ['budget', 'moderate', 'luxury'] as const;
export type CostLevel = (typeof COST_LEVELS)[number];

export const BUDGET_CATEGORIES = ['budget', 'moderate', 'premium'] as const;
export type BudgetCategory = (typeof BUDGET_CATEGORIES)[number];

export const ACTIVITY_CATEGORIES = [
  'sightseeing',
  'food',
  'culture',
  'adventure',
  'shopping',
  'entertainment',
  'other',
] as const;
export type ActivityCategory = (typeof ACTIVITY_CATEGORIES)[number];

/** For filters. A city can be in two, such as "Europe/Asia", and admins can enter others. */
export const REGIONS = ['Africa', 'Asia', 'Europe', 'Middle East', 'North America', 'Oceania', 'South America'] as const;

export interface City {
  key: string;
  name: string;
  countryName: string;
  /** ISO 3166-1 alpha-2. */
  countryCode: string;
  /** State or province, or empty. Tells towns with the same name apart. */
  admin: string;
  region: string;
  lat: number;
  lng: number;
  imageUrl: string | null;
  /** Author and licence of the picture, to be shown with it. Null if it needs no credit. */
  imageCredit: string | null;
  description: string;
  costLevel: CostLevel;
  /** Rough estimate per person. */
  dailyCostInr: number;
  /** The estimate is the same for the whole country, because there is none for this town. */
  costFromCountry: boolean;
  /** 0-100, only for display order. */
  popularity: number;
}

export interface Activity {
  key: string;
  name: string;
  category: ActivityCategory;
  description: string;
  imageUrl: string | null;
  /** As for a city. */
  imageCredit: string | null;
  /** Per person. Null means unknown, never free. */
  costInr: number | null;
  durationMin: number;
  /** Whose list it is from, to be credited. Null for those of the app itself. */
  source: 'geoapify' | null;
  /** Where it is, if known. */
  lat: number | null;
  lng: number | null;
  /** As OpenStreetMap writes them, such as `Mo-Fr 09:00-17:00`. Null if unknown. */
  openingHours: string | null;
}

/**
 * How it went to look for places in a city: `ready`; `stale` when the list is old
 * and a new one is on its way; `limit` when today's allowance is used up;
 * `unconfirmed` when the person has to confirm their email address first; or
 * `unavailable`. Whatever was saved before is there in any case.
 */
export type PlacesStatus = 'ready' | 'stale' | 'limit' | 'unconfirmed' | 'unavailable';

export interface CityPlaces {
  status: PlacesStatus;
  /** With its picture, if one was found just now. */
  city: City;
  activities: Activity[];
}

/** A ready-made trip's guide price, split up. */
export interface CostBreakdown {
  accommodation: number;
  food: number;
  localTransport: number;
  intercityTransport: number;
  activities: number;
  miscellaneous: number;
}

/** A ready-made trip in a list. */
export interface ItinerarySummary {
  key: string;
  title: string;
  description: string;
  country: string;
  region: string;
  coverUrl: string | null;
  travelStyles: string[];
  bestTime: string;
  budgetCategory: BudgetCategory;
  /** Per person. Typed in by hand, so it is only a guide. */
  guidePriceInr: number;
  featured: boolean;
  dayCount: number;
  activityCount: number;
  /** In route order, so one can appear twice. */
  cities: CitySummary[];
}

export interface ItineraryDay {
  /** The first is 1. */
  dayNumber: number;
  city: CitySummary;
  title: string;
  description: string;
  activities: string[];
  costInr: number;
  foodInr: number;
  transportInr: number;
  note: string;
}

export interface ItineraryDetail extends ItinerarySummary {
  costBreakdown: CostBreakdown;
  days: ItineraryDay[];
}

/** The logged-in person, as sent to their own browser. */
export interface Me {
  id: string;
  name: string;
  email: string;
  emailConfirmed: boolean;
  currency: string;
  role: 'user' | 'admin';
  photoUrl: string | null;
  savedCityKeys: string[];
  savedItineraryKeys: string[];
}

/** What a trip shows of a city. */
export type CitySummary = Pick<City, 'key' | 'name' | 'admin' | 'countryName' | 'countryCode' | 'lat' | 'lng' | 'imageUrl' | 'imageCredit'>;

export type TripRole = 'owner' | 'editor' | 'viewer';

/** A whole trip, as sent to its members. Amounts are minor units of `currency`. */
export interface TripView {
  id: string;
  title: string;
  note: string;
  coverUrl: string | null;
  startDate: DateStr;
  endDate: DateStr;
  travellers: number;
  currency: string;
  targetMinor: number | null;
  estimateAccommodation: boolean;
  estimateFood: boolean;
  isPublic: boolean;
  shareKey: string | null;
  /** Goes up by one with every change. Send it with the next one. */
  version: number;
  /** Of the person asking. */
  role: TripRole;
  /** With the owner, so 1 for a trip that nobody else is on. */
  memberCount: number;
  stops: StopView[];
  /** One between each two neighbouring stops, in route order. */
  legs: LegView[];
  expenses: ExpenseView[];
  unplannedNights: number;
  budget: Budget;
}

export interface StopView {
  id: string;
  nights: number;
  arrival: DateStr;
  departure: DateStr;
  city: CitySummary;
  /** By day, then in the order of `sortDay`; those without a day come last, by position only. */
  activities: PlannedActivity[];
}

export interface PlannedActivity {
  id: string;
  /** Null for the traveller's own activities. */
  activityKey: string | null;
  name: string;
  category: ActivityCategory;
  imageUrl: string | null;
  /** Days after arriving at the stop. Null means not scheduled. */
  dayOffset: number | null;
  /** `HH:MM`. */
  startTime: string | null;
  durationMin: number | null;
  /** Null means unknown, never free. */
  costMinor: number | null;
  costBasis: 'person' | 'group';
  note: string;
  position: number;
  /** Where it is, for places of the catalogue whose position is known. */
  lat: number | null;
  lng: number | null;
  /** Whose list it is from, to be credited. As for `Activity`. */
  source: Activity['source'];
}

export interface ExpenseView {
  id: string;
  title: string;
  category: Category;
  /** For the whole group. */
  amountMinor: number;
  date: DateStr | null;
}

/** A trip in a list. `cities` follow the route, so one can appear twice. */
export interface TripSummary
  extends Pick<
    TripView,
    | 'id'
    | 'title'
    | 'coverUrl'
    | 'startDate'
    | 'endDate'
    | 'travellers'
    | 'currency'
    | 'targetMinor'
    | 'isPublic'
    | 'version'
    | 'role'
    | 'memberCount'
  > {
  totalMinor: number;
  /** Activities whose price is unknown, so not in the total. */
  unpricedActivities: number;
  cities: CitySummary[];
}

export type GuestRole = Exclude<TripRole, 'owner'>;

/** Who is on a trip. Members see each other's names, and never email addresses. */
export interface TripGroup {
  /** The owner first, then by name. */
  members: { id: string; name: string; role: TripRole }[];
  /** Links that still work. Only the owner gets them; for others this is empty. */
  invites: { id: string; role: GuestRole; /** ISO 8601. */ expiresAt: string }[];
  /** The owner's friends who are not on the trip, again only for the owner. `left` if they left it by themselves. */
  friends: { id: string; name: string; left: boolean }[];
}

/** One's own friends and the links made for new ones. Never an email address. */
export interface FriendList {
  /** By name. */
  friends: { id: string; name: string }[];
  /** Links that still work. */
  links: { id: string; /** ISO 8601. */ expiresAt: string }[];
}

/** What someone with a friend link sees before they accept it. `own` is their own link. */
export interface FriendPreview {
  name: string;
  state: 'open' | 'own' | 'friends';
}

/** What someone with an invitation sees before they join. */
export interface InvitePreview extends Pick<TripView, 'title' | 'startDate' | 'endDate'> {
  ownerName: string;
  role: GuestRole;
  /** Set for someone who is on the trip already. */
  tripId: string | null;
}

/** A town, or an activity in it, that a member suggests. */
export interface TripIdea {
  id: string;
  city: CitySummary;
  /** Null for a town. */
  name: string | null;
  note: string;
  /** Null if that person is no longer on the trip. */
  suggestedBy: string | null;
  /** Whether the person asking may remove it. */
  removable: boolean;
  yes: number;
  no: number;
  /** Of the person asking. */
  vote: Vote | null;
}
export const VOTES = ['yes', 'no'] as const;
export type Vote = (typeof VOTES)[number];

/** A member's own budget for a trip. Never sent to anyone else, so never part of anything about the trip. */
export interface PrivateBudget {
  /** Of the amounts here. The trip can have another one. */
  currency: string;
  targetMinor: number | null;
  expenses: { id: string; title: string; amountMinor: number }[];
}

/** A published trip, as anyone with its link sees it. Nothing here may come from expenses, notes on activities, the target, or the times and costs of travel. */
export interface SharedTrip
  extends Pick<TripView, 'title' | 'note' | 'coverUrl' | 'startDate' | 'endDate' | 'travellers' | 'currency'> {
  ownerName: string;
  /** Both estimates plus the activities shown. The owner's own total can differ, because it has their expenses. */
  totalMinor: number;
  /** Activities whose price is unknown, so not in the total. */
  unpricedActivities: number;
  stops: SharedStop[];
  /** The first is between the first two stops. */
  legs: Pick<LegView, 'km' | 'mode' | 'estimatedMinutes'>[];
}

export interface SharedStop extends Pick<StopView, 'city' | 'arrival' | 'departure'> {
  /** Ordered as in `StopView`. */
  activities: Omit<PlannedActivity, 'id' | 'note' | 'lat' | 'lng'>[];
}

/** Part of a long list. */
export interface Page<T> {
  items: T[];
  /** The first is 1. */
  page: number;
  pageSize: number;
  /** On all pages together. */
  total: number;
}

/** Counts of what people have. The demo trip and its owner are left out. */
export interface AdminOverview {
  users: number;
  confirmedUsers: number;
  admins: number;
  trips: number;
  sharedTrips: number;
  cities: number;
  itineraries: number;
  savedCities: number;
  savedItineraries: number;
}

export interface AdminUser extends Pick<Me, 'id' | 'name' | 'email' | 'emailConfirmed' | 'role'> {
  /** ISO 8601. */
  createdAt: string;
}

/** Everything an admin can change. All but the key can be sent back. */
export interface AdminCity extends Omit<City, 'costFromCountry' | 'imageCredit'> {
  /** Other names that search finds. */
  aliases: string[];
}

export interface AdminItinerary extends Omit<ItinerarySummary, 'dayCount' | 'activityCount' | 'cities'> {
  published: boolean;
  costBreakdown: CostBreakdown;
  /** In order. The place in the list is the day's number. */
  days: AdminItineraryDay[];
}

export interface AdminItineraryDay extends Omit<ItineraryDay, 'dayNumber' | 'city'> {
  cityKey: string;
}

/** What a change would also do. Sent with CONFIRM_REQUIRED; repeat the request with `confirm: true` to go ahead. */
export type ConfirmDetails =
  /** The trip gets this many nights longer. */
  | { kind: 'extend'; nights: number }
  /** These stops lose nights, and `unscheduled` activities lose their day. */
  | { kind: 'shorten'; stops: { id: string; from: number; to: number }[]; unscheduled: number }
  /** This many activities lose their day. */
  | { kind: 'unschedule'; count: number }
  /** This many activities are deleted with the stop, and the times or costs of this many legs. */
  | { kind: 'removeStop'; activities: number; legs?: number }
  /** This many legs lose the times or cost entered, because their cities are no longer neighbours. */
  | { kind: 'dropLegs'; count: number };

export type ErrorCode =
  | 'BAD_INPUT'
  | 'LOGIN_REQUIRED'
  | 'LOGIN_FAILED'
  | 'WRONG_PASSWORD'
  | 'LINK_INVALID'
  | 'EMAIL_UNCONFIRMED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'EMAIL_TAKEN'
  | 'CONFIRM_REQUIRED'
  | 'STALE_VERSION'
  | 'LIMIT_REACHED'
  | 'IN_USE'
  | 'TOO_LARGE'
  | 'RATE_LIMITED'
  | 'RATES_UNAVAILABLE'
  | 'EMAIL_QUOTA'
  | 'INTERNAL';

/** A cost that members of a trip share. Amounts are minor units of its own currency. */
export interface SharedCost {
  id: string;
  title: string;
  amountMinor: number;
  currency: string;
  /** An id of `SplitView.people`, as are all others here that name a person. */
  paidBy: string;
  /** Shared equally, rather than by amounts that were typed. */
  equal: boolean;
  /** Who owes what of it. They add up to the amount. */
  shares: { personId: string; shareMinor: number }[];
  addedBy: string;
  /** ISO 8601. */
  createdAt: string;
  /** Send it with a change or removal. */
  version: number;
  /** Whether the person asking may change or remove it. */
  editable: boolean;
}

/** That someone paid someone back. */
export interface RecordedPayment {
  id: string;
  fromId: string;
  toId: string;
  amountMinor: number;
  currency: string;
  /** ISO 8601. */
  createdAt: string;
  /** Whether the person asking may undo it. */
  removable: boolean;
}

export interface SplitEvent {
  id: string;
  kind: 'added' | 'changed' | 'removed' | 'paid' | 'unpaid';
  actorId: string;
  /** Of the cost. Null for payments. */
  title: string | null;
  amountMinor: number;
  currency: string;
  /** Before a change. Null otherwise. */
  oldAmountMinor: number | null;
  oldCurrency: string | null;
  /** Who paid whom back. Null for costs. */
  fromId: string | null;
  toId: string | null;
  /** ISO 8601. */
  createdAt: string;
}

/** What the members of a trip share. Every member gets all of it. */
export interface SplitView {
  /** Everyone on the trip, and everyone else who is named here. A name is null once the account is deleted. */
  people: { id: string; name: string | null; member: boolean }[];
  /** The newest first. */
  expenses: SharedCost[];
  /** One for each currency in which someone owes something. Currencies are never converted into each other. */
  balances: {
    currency: string;
    /** Above zero for those who are owed. They add up to zero. */
    balances: { personId: string; minor: number }[];
    /** What would settle them, in as few payments as can be. `recordable`: by the person asking. */
    payments: { fromId: string; toId: string; amountMinor: number; recordable: boolean }[];
  }[];
  /** The newest first. */
  payments: RecordedPayment[];
  /** The newest first; only the latest ones. */
  log: SplitEvent[];
}

/**
 * The search for a place that suits a group, as one member may see it: their own
 * answer, and of everyone else's only how many there are.
 */
export interface FairView {
  start: CitySummary | null;
  days: number | null;
  mine: { budgetMinor: number; currency: string; wishes: Wish[] } | null;
  /** The other members of the trip, whom an answer is combined with. */
  group: { id: string; name: string; friend: boolean }[];
  /** How many answers can be used now. */
  answered: number;
  /** This member's answer is not used: who is on the trip changed since they saved it. */
  paused: boolean;
  /** This member's answer is not in the latest suggestions. */
  waiting: boolean;
  round: FairRound | null;
}

export interface FairRound {
  startName: string;
  days: number;
  /** Set where travel by land follows published bus fares: whose, or null for typical ones. */
  busFares?: { state: string | null };
  currency: string;
  places: FairPlace[];
}

export interface FairPlace {
  key: string;
  name: string;
  countryCode: string;
  countryName: string;
  admin: string;
  km: number;
  /** Estimated per person, travel included. */
  lowMinor: number;
  highMinor: number;
  /** It may cost more than the member who asks entered. */
  aboveMine: boolean;
  /** How many of the group's wishes it answers, or null if that was not checked. */
  matched: number | null;
  abroad: boolean;
}
