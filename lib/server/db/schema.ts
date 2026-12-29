import { sql, type SQL } from 'drizzle-orm';
import {
  bigint,
  boolean,
  check,
  date,
  doublePrecision,
  foreignKey,
  index,
  integer,
  jsonb,
  pgSchema,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  type AnyPgColumn,
} from 'drizzle-orm/pg-core';
import type { Category } from '../../domain/budget';
import { ACTIVITY_CATEGORIES, BUDGET_CATEGORIES, COST_LEVELS, type CostBreakdown } from '../../domain/types';
import { LOCALES } from '../../domain/locale';
import { TRAVEL_MODES } from '../../domain/travel';
import type { StoredRound } from '../fair/round';

// Never `public`: Supabase can expose that schema to anyone with the site's public key.
export const app = pgSchema('app');

export const EXPENSE_CATEGORIES = ['transport', 'accommodation', 'activities', 'food', 'misc'] as const satisfies Category[];
const USER_ROLES = ['user', 'admin'] as const;
const CATALOGUE_KINDS = ['city', 'itinerary'] as const;
const PLACE_SOURCES = ['geoapify'] as const;
const TRIP_ROLES = ['owner', 'editor', 'viewer'] as const;
/** There is one owner, so nobody is invited as one. */
export const GUEST_ROLES = ['editor', 'viewer'] as const;
export const COST_BASES = ['person', 'group'] as const;

const id = () => uuid().primaryKey().defaultRandom();
const moment = () => timestamp({ withTimezone: true });
const createdAt = () => moment().notNull().defaultNow();
const updatedAt = () =>
  moment()
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date());
/** When an admin made or last edited the row. The catalogue load leaves such rows alone. */
const adminEditedAt = () => moment();
/** Whole minor units. JavaScript numbers hold them exactly up to 9 × 10^15. */
const money = () => bigint({ mode: 'number' });

/** For a picture found at Wikimedia: its author and licence, which must be shown with it, and when one was looked for last. */
const foundImage = () => ({
  imageCredit: text(),
  imageLicence: text(),
  imageCheckedAt: moment(),
});

const oneOf = (column: AnyPgColumn, values: readonly string[]): SQL =>
  sql`${column} in (${sql.raw(values.map((value) => `'${value}'`).join(', '))})`;
const currencyCode = (column: AnyPgColumn): SQL => sql`${column} ~ '^[A-Z]{3}$'`;
/** Also refuses NaN, which PostgreSQL sorts above infinity. */
const validRate = (column: AnyPgColumn): SQL => sql`${column} > 0 and ${column} < 'infinity'`;

// Accounts. The first four tables are Better Auth's (1.7). It finds columns by
// the property names here, so do not rename them. It must be told to make UUIDs.

export const users = app.table(
  'users',
  {
    id: id(),
    name: text().notNull(),
    email: text().notNull().unique(),
    emailVerified: boolean().notNull().default(false),
    /** Photo link. */
    image: text(),
    currency: text().notNull().default('INR'),
    role: text({ enum: USER_ROLES }).notNull().default('user'),
    /** Not a person: the owner of the demo trip. */
    isSystem: boolean().notNull().default(false),
    /** The language of emails to this person. Null for accounts from before there was a choice. */
    locale: text({ enum: LOCALES }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    check('users_currency', currencyCode(t.currency)),
    check('users_role', oneOf(t.role, USER_ROLES)),
    check('users_locale', oneOf(t.locale, LOCALES)),
    // Every way to log in starts with an email address, so nobody can log in to an account that has none.
    check('users_system', sql`not ${t.isSystem} or (${t.role} = 'user' and position('@' in ${t.email}) = 0)`),
  ],
);
const userId = () =>
  uuid()
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' });

export const sessions = app.table(
  'sessions',
  {
    id: id(),
    userId: userId(),
    token: text().notNull().unique(),
    expiresAt: moment().notNull(),
    ipAddress: text(),
    userAgent: text(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index().on(t.userId)],
);

export const accounts = app.table(
  'accounts',
  {
    id: id(),
    userId: userId(),
    accountId: text().notNull(),
    providerId: text().notNull(),
    accessToken: text(),
    refreshToken: text(),
    idToken: text(),
    accessTokenExpiresAt: moment(),
    refreshTokenExpiresAt: moment(),
    scope: text(),
    /** Hashed. */
    password: text(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index().on(t.userId)],
);

export const verifications = app.table(
  'verifications',
  {
    id: id(),
    identifier: text().notNull(),
    value: text().notNull(),
    expiresAt: moment().notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index().on(t.identifier)],
);

// Catalogue. `key` is stable and used in links; ids stay internal.

export const cities = app.table(
  'cities',
  {
    id: id(),
    key: text().notNull().unique(),
    name: text().notNull(),
    /** Other names that search should find. */
    aliases: text().array().notNull().default([]),
    countryName: text().notNull(),
    countryCode: text().notNull(),
    region: text().notNull(),
    lat: doublePrecision().notNull(),
    lng: doublePrecision().notNull(),
    imageUrl: text(),
    ...foundImage(),
    description: text().notNull(),
    costLevel: text({ enum: COST_LEVELS }).notNull(),
    dailyCostInr: integer().notNull(),
    popularity: integer().notNull().default(0),
    /** Its number at GeoNames. Null for a city that is not there, or that an admin made. */
    geonameId: integer().unique('cities_geoname_id'),
    /** Such as `Europe/Paris`. */
    timeZone: text(),
    /** State or province. */
    admin: text().notNull().default(''),
    /** 0 if unknown. */
    population: integer().notNull().default(0),
    /** What search looks in. A trigger writes it; see `citySearch`. */
    search: text().notNull().default(''),
    adminEditedAt: adminEditedAt(),
  },
  (t) => [
    // For `POPULAR_FIRST`. PostgreSQL uses it only if the nulls, of which there are none, are where that has them.
    index('cities_by_popularity').on(t.popularity.desc().nullsFirst(), t.population.desc().nullsFirst(), t.name, t.key),
    index('cities_position').on(t.lat, t.lng),
    index('cities_search').using('gin', sql`${t.search} app.gin_trgm_ops`),
    check('cities_population', sql`${t.population} >= 0`),
    check('cities_country_code', sql`${t.countryCode} ~ '^[A-Z]{2}$'`),
    check('cities_position', sql`${t.lat} between -90 and 90 and ${t.lng} between -180 and 180`),
    check('cities_cost_level', oneOf(t.costLevel, COST_LEVELS)),
    check('cities_daily_cost', sql`${t.dailyCostInr} >= 0`),
    check('cities_popularity', sql`${t.popularity} between 0 and 100`),
  ],
);

export const activities = app.table(
  'activities',
  {
    id: id(),
    key: text().notNull().unique(),
    cityId: uuid()
      .notNull()
      .references(() => cities.id, { onDelete: 'cascade' }),
    name: text().notNull(),
    category: text({ enum: ACTIVITY_CATEGORIES }).notNull(),
    description: text().notNull(),
    imageUrl: text(),
    ...foundImage(),
    /** Per person. Null means unknown, never free. */
    costInr: integer(),
    durationMin: integer().notNull(),
    /** Where a place was found. Null for those in `lib/data`, and then so is everything below. */
    source: text({ enum: PLACE_SOURCES }),
    /** Its id there. Two towns near each other can both have it, each with a row of its own. */
    placeId: text(),
    lat: doublePrecision(),
    lng: doublePrecision(),
    /** As OpenStreetMap writes them, such as `Mo-Fr 09:00-17:00`. */
    openingHours: text(),
    /** Its entry at Wikidata, such as `Q243`. */
    wikidataId: text(),
  },
  (t) => [
    index().on(t.cityId),
    uniqueIndex('activities_place').on(t.cityId, t.placeId),
    check('activities_source', oneOf(t.source, PLACE_SOURCES)),
    check('activities_position', sql`${t.lat} between -90 and 90 and ${t.lng} between -180 and 180`),
    check('activities_category', oneOf(t.category, ACTIVITY_CATEGORIES)),
    check('activities_cost', sql`${t.costInr} >= 0`),
    check('activities_duration', sql`${t.durationMin} > 0`),
  ],
);

/** When the places of a city were fetched. Also makes sure that only one server does so at a time. */
export const cityPlaceFetches = app.table('city_place_fetches', {
  cityId: uuid()
    .primaryKey()
    .references(() => cities.id, { onDelete: 'cascade' }),
  /** Set while a fetch is under way. */
  startedAt: moment(),
  /** The last one that worked. */
  fetchedAt: moment(),
  /** Set after one that failed: not again before then. */
  retryAt: moment(),
});

/** Credits spent at the places service per UTC day, to stay within its free plan. */
export const dailyCredits = app.table('daily_credits', {
  day: date({ mode: 'string' }).primaryKey(),
  credits: integer().notNull().default(0),
});

export const itineraries = app.table(
  'itineraries',
  {
    id: id(),
    key: text().notNull().unique(),
    title: text().notNull(),
    description: text().notNull(),
    country: text().notNull(),
    region: text().notNull(),
    coverUrl: text(),
    travelStyles: text().array().notNull().default([]),
    bestTime: text().notNull(),
    budgetCategory: text({ enum: BUDGET_CATEGORIES }).notNull(),
    guidePriceInr: integer().notNull(),
    costBreakdown: jsonb().$type<CostBreakdown>().notNull(),
    featured: boolean().notNull().default(false),
    published: boolean().notNull().default(true),
    adminEditedAt: adminEditedAt(),
  },
  (t) => [
    check('itineraries_budget_category', oneOf(t.budgetCategory, BUDGET_CATEGORIES)),
    check('itineraries_guide_price', sql`${t.guidePriceInr} >= 0`),
  ],
);

export const itineraryDays = app.table(
  'itinerary_days',
  {
    itineraryId: uuid()
      .notNull()
      .references(() => itineraries.id, { onDelete: 'cascade' }),
    dayNumber: integer().notNull(),
    cityId: uuid()
      .notNull()
      .references(() => cities.id, { onDelete: 'restrict' }),
    title: text().notNull(),
    description: text().notNull(),
    /** Names only. */
    activities: text().array().notNull().default([]),
    costInr: integer().notNull().default(0),
    foodInr: integer().notNull().default(0),
    transportInr: integer().notNull().default(0),
    note: text().notNull().default(''),
  },
  (t) => [
    primaryKey({ columns: [t.itineraryId, t.dayNumber] }),
    index().on(t.cityId),
    check('itinerary_days_number', sql`${t.dayNumber} >= 1`),
    check('itinerary_days_costs', sql`${t.costInr} >= 0 and ${t.foodInr} >= 0 and ${t.transportInr} >= 0`),
  ],
);

/**
 * Catalogue items that an admin deleted, so that the catalogue load does not
 * bring them back. A row stays when an admin makes an item with the same key:
 * that one is the admin's, and the load must not touch it.
 */
export const catalogueDeletions = app.table(
  'catalogue_deletions',
  {
    kind: text({ enum: CATALOGUE_KINDS }).notNull(),
    key: text().notNull(),
  },
  (t) => [primaryKey({ columns: [t.kind, t.key] }), check('catalogue_deletions_kind', oneOf(t.kind, CATALOGUE_KINDS))],
);

/** Which version of a data file was loaded last, so that a release loads it only when it has changed. */
export const loadedData = app.table('loaded_data', {
  name: text().primaryKey(),
  version: text().notNull(),
});

export const savedCities = app.table(
  'saved_cities',
  {
    userId: userId(),
    cityId: uuid()
      .notNull()
      .references(() => cities.id, { onDelete: 'cascade' }),
  },
  (t) => [primaryKey({ columns: [t.userId, t.cityId] }), index().on(t.cityId)],
);

export const savedItineraries = app.table(
  'saved_itineraries',
  {
    userId: userId(),
    itineraryId: uuid()
      .notNull()
      .references(() => itineraries.id, { onDelete: 'cascade' }),
  },
  (t) => [primaryKey({ columns: [t.userId, t.itineraryId] }), index().on(t.itineraryId)],
);

// Trips

export const trips = app.table(
  'trips',
  {
    id: id(),
    /** Always the owner. Deleting this user deletes the trip, for all its members. */
    createdBy: userId(),
    /** Chosen by the browser, so that sending the same trip twice creates it once. */
    clientToken: uuid().notNull(),
    title: text().notNull(),
    note: text().notNull().default(''),
    coverUrl: text(),
    startDate: date({ mode: 'string' }).notNull(),
    endDate: date({ mode: 'string' }).notNull(),
    travellers: integer().notNull().default(1),
    currency: text().notNull().default('INR'),
    /** Trip-currency units per 1 INR, kept from when the currency was chosen. */
    inrRate: doublePrecision().notNull().default(1),
    targetMinor: money(),
    estimateAccommodation: boolean().notNull().default(true),
    estimateFood: boolean().notNull().default(true),
    isPublic: boolean().notNull().default(false),
    shareKey: text().unique('trips_share_key_unique'),
    version: integer().notNull().default(1),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex('trips_client_token').on(t.createdBy, t.clientToken),
    check('trips_dates', sql`${t.endDate} >= ${t.startDate} and ${t.endDate} - ${t.startDate} <= 365`),
    check('trips_travellers', sql`${t.travellers} between 1 and 50`),
    check('trips_currency', currencyCode(t.currency)),
    check('trips_inr_rate', validRate(t.inrRate)),
    check('trips_target', sql`${t.targetMinor} >= 0`),
    check('trips_public', sql`not ${t.isPublic} or ${t.shareKey} is not null`),
  ],
);
const tripId = () =>
  uuid()
    .notNull()
    .references(() => trips.id, { onDelete: 'cascade' });

export const tripMembers = app.table(
  'trip_members',
  {
    tripId: tripId(),
    userId: userId(),
    role: text({ enum: TRIP_ROLES }).notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.tripId, t.userId] }),
    index().on(t.userId),
    uniqueIndex('trip_members_one_owner')
      .on(t.tripId)
      .where(sql`${t.role} = 'owner'`),
    check('trip_members_role', oneOf(t.role, TRIP_ROLES)),
  ],
);

/** Links that let people join a trip. Anyone who has one can use it until it expires or is withdrawn. */
export const tripInvites = app.table(
  'trip_invites',
  {
    id: id(),
    tripId: tripId(),
    role: text({ enum: GUEST_ROLES }).notNull(),
    /** Of the secret in the link, which itself is stored nowhere. */
    tokenHash: text().notNull().unique('trip_invites_token'),
    expiresAt: moment().notNull(),
    createdAt: createdAt(),
  },
  (t) => [index().on(t.tripId), check('trip_invites_role', oneOf(t.role, GUEST_ROLES))],
);

/**
 * Who has left a trip by themselves. The owner cannot add them back from their
 * friends, only send an invitation, which they can turn down.
 */
export const tripLeavers = app.table(
  'trip_leavers',
  { tripId: tripId(), userId: userId() },
  (t) => [primaryKey({ columns: [t.tripId, t.userId] }), index().on(t.userId)],
);

// Friends

/** One row for each of the two, so that each one's list is read by one column. */
export const friendships = app.table(
  'friendships',
  {
    userId: userId(),
    friendId: userId(),
    createdAt: createdAt(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.friendId] }),
    index().on(t.friendId),
    check('friendships_two', sql`${t.userId} <> ${t.friendId}`),
  ],
);

/** A link that makes its maker a friend of the first person who accepts it. */
export const friendLinks = app.table(
  'friend_links',
  {
    id: id(),
    userId: userId(),
    /** Of the secret in the link, which itself is stored nowhere. */
    tokenHash: text().notNull().unique('friend_links_token'),
    expiresAt: moment().notNull(),
    createdAt: createdAt(),
  },
  (t) => [index().on(t.userId)],
);

/** A town or, with a name, an activity in that town that someone suggests for the trip. */
export const tripIdeas = app.table(
  'trip_ideas',
  {
    id: id(),
    tripId: tripId(),
    cityId: uuid()
      .notNull()
      .references(() => cities.id, { onDelete: 'cascade' }),
    /** Empty for the member's own activities, and for towns. */
    activityId: uuid().references(() => activities.id, { onDelete: 'set null' }),
    name: text(),
    note: text().notNull().default(''),
    /** Empty once the account is deleted. */
    createdBy: uuid().references(() => users.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
  },
  (t) => [
    index().on(t.tripId),
    index().on(t.cityId),
    index().on(t.activityId),
    index().on(t.createdBy),
    check('trip_ideas_activity', sql`${t.activityId} is null or ${t.name} is not null`),
  ],
);

/** What belongs to one member of a trip. It goes when they leave, however that happens. */
const memberOf = (t: { tripId: AnyPgColumn; userId: AnyPgColumn }, name: string) =>
  foreignKey({ name, columns: [t.tripId, t.userId], foreignColumns: [tripMembers.tripId, tripMembers.userId] }).onDelete('cascade');

export const ideaVotes = app.table(
  'idea_votes',
  {
    ideaId: uuid()
      .notNull()
      .references(() => tripIdeas.id, { onDelete: 'cascade' }),
    tripId: uuid().notNull(),
    userId: uuid().notNull(),
    inFavour: boolean().notNull(),
  },
  (t) => [primaryKey({ columns: [t.ideaId, t.userId] }), index().on(t.tripId, t.userId), memberOf(t, 'idea_votes_member')],
);

/**
 * What a member plans to spend themselves. Private: only `group/myBudget.ts` reads
 * this and the next table, and only for that member. Not even the owner may learn
 * that there is anything.
 */
export const privateBudgets = app.table(
  'private_budgets',
  {
    tripId: uuid().notNull(),
    userId: uuid().notNull(),
    /** Of every amount in it. The trip's own can change without it, because others change that. */
    currency: text().notNull(),
    targetMinor: money(),
  },
  (t) => [
    primaryKey({ columns: [t.tripId, t.userId] }),
    memberOf(t, 'private_budgets_member'),
    check('private_budgets_currency', currencyCode(t.currency)),
    check('private_budgets_target', sql`${t.targetMinor} >= 0`),
  ],
);

export const privateExpenses = app.table(
  'private_expenses',
  {
    id: id(),
    tripId: uuid().notNull(),
    userId: uuid().notNull(),
    title: text().notNull(),
    amountMinor: money().notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    index().on(t.tripId, t.userId),
    foreignKey({
      name: 'private_expenses_budget',
      columns: [t.tripId, t.userId],
      foreignColumns: [privateBudgets.tripId, privateBudgets.userId],
    }).onDelete('cascade'),
    check('private_expenses_amount', sql`${t.amountMinor} >= 0`),
  ],
);

/**
 * What a member can spend and wishes for, when the group looks for a place. As
 * private as the tables above: only `fair/service.ts` reads it, and only its own
 * row is ever sent. Of the others only what the whole group allows is worked out.
 */
export const groupWishes = app.table(
  'group_wishes',
  {
    tripId: uuid().notNull(),
    userId: uuid().notNull(),
    /** The most per person, travel included, as typed. */
    budgetMinor: money().notNull(),
    currency: text().notNull(),
    /** The same in rupees at the rate of that day, so that later rates move nothing. */
    budgetInr: money().notNull(),
    wishes: text().array().notNull().default([]),
    /** The other members who were listed when it was saved. */
    agreed: uuid().array().notNull().default([]),
    /** Part of the latest round of suggestions. */
    counted: boolean().notNull().default(false),
  },
  (t) => [
    primaryKey({ columns: [t.tripId, t.userId] }),
    memberOf(t, 'group_wishes_member'),
    check('group_wishes_currency', currencyCode(t.currency)),
    check('group_wishes_budget', sql`${t.budgetMinor} > 0 and ${t.budgetInr} >= 0`),
  ],
);

/**
 * What a group's search for a place is about, and its latest round. It names no
 * member. The ceiling and wishes of a round are kept so that someone leaving
 * cannot be read from the next one; neither is ever sent.
 */
export const groupPlans = app.table('group_plans', {
  tripId: uuid()
    .primaryKey()
    .references(() => trips.id, { onDelete: 'cascade' }),
  startCityId: uuid().references(() => cities.id, { onDelete: 'set null' }),
  days: integer(),
  /** How many answers the latest round counted. */
  counted: integer().notNull().default(0),
  /** Of the latest round. */
  ceilingInr: money(),
  wishes: text().array().notNull().default([]),
  /** Set once someone left after being counted: later rounds stay at or below it. */
  capInr: money(),
  keptWishes: text().array().notNull().default([]),
  round: jsonb().$type<StoredRound>(),
}, (t) => [index().on(t.startCityId)]);

/**
 * Who was on the trip at the first round or part of a later one (also after leaving), so that
 * answering late, taking an answer back, or leaving and coming back, does not make someone new.
 * It says nothing about their answer.
 */
export const groupCounted = app.table(
  'group_counted',
  { tripId: tripId(), userId: userId() },
  (t) => [primaryKey({ columns: [t.tripId, t.userId] }), index().on(t.userId)],
);

/** What is known about a town for the wishes, from the places service. */
export const townTraits = app.table('town_traits', {
  cityId: uuid()
    .primaryKey()
    .references(() => cities.id, { onDelete: 'cascade' }),
  /** Which lists were asked for. */
  checked: text().array().notNull().default([]),
  /** Which wishes the town answers. */
  traits: text().array().notNull().default([]),
  checkedAt: moment().notNull().defaultNow(),
});

export const expenses = app.table(
  'expenses',
  {
    id: id(),
    tripId: tripId(),
    title: text().notNull(),
    category: text({ enum: EXPENSE_CATEGORIES }).notNull(),
    /** For the whole group. */
    amountMinor: money().notNull(),
    date: date({ mode: 'string' }),
    createdAt: createdAt(),
  },
  (t) => [
    index().on(t.tripId),
    check('expenses_category', oneOf(t.category, EXPENSE_CATEGORIES)),
    check('expenses_amount', sql`${t.amountMinor} >= 0`),
  ],
);

// Costs that members share. The people in these tables are user ids without a
// foreign key: what someone paid or owes has to stay when they leave the trip or
// delete their account. An id without an account is shown as a former member.

export const splitExpenses = app.table(
  'split_expenses',
  {
    id: id(),
    tripId: tripId(),
    /** Chosen by the browser, so that sending the same expense twice adds it once. */
    clientToken: uuid().notNull(),
    title: text().notNull(),
    amountMinor: money().notNull(),
    currency: text().notNull(),
    paidBy: uuid().notNull(),
    /** Shared equally, rather than by amounts that were typed. */
    isEqual: boolean().notNull(),
    createdBy: uuid().notNull(),
    createdAt: createdAt(),
    /** Goes up with every change, so that nobody overwrites what they have not seen. */
    version: integer().notNull().default(1),
  },
  (t) => [
    uniqueIndex('split_expenses_client_token').on(t.tripId, t.clientToken),
    check('split_expenses_amount', sql`${t.amountMinor} > 0`),
    check('split_expenses_currency', currencyCode(t.currency)),
  ],
);

/** What each person owes of an expense. The shares of one add up to its amount. */
export const splitShares = app.table(
  'split_shares',
  {
    expenseId: uuid()
      .notNull()
      .references(() => splitExpenses.id, { onDelete: 'cascade' }),
    userId: uuid().notNull(),
    shareMinor: money().notNull(),
  },
  (t) => [primaryKey({ columns: [t.expenseId, t.userId] }), check('split_shares_amount', sql`${t.shareMinor} >= 0`)],
);

/** That someone paid someone back, outside the app. */
export const splitPayments = app.table(
  'split_payments',
  {
    id: id(),
    tripId: tripId(),
    clientToken: uuid().notNull(),
    fromId: uuid().notNull(),
    toId: uuid().notNull(),
    amountMinor: money().notNull(),
    currency: text().notNull(),
    createdBy: uuid().notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('split_payments_client_token').on(t.tripId, t.clientToken),
    check('split_payments_amount', sql`${t.amountMinor} > 0`),
    check('split_payments_people', sql`${t.fromId} <> ${t.toId}`),
    check('split_payments_currency', currencyCode(t.currency)),
  ],
);

export const SPLIT_EVENTS = ['added', 'changed', 'removed', 'paid', 'unpaid'] as const;

/** Who did what to the shared costs, and when. */
export const splitEvents = app.table(
  'split_events',
  {
    id: id(),
    tripId: tripId(),
    kind: text({ enum: SPLIT_EVENTS }).notNull(),
    actorId: uuid().notNull(),
    /** Of the expense. Empty for payments. */
    title: text(),
    amountMinor: money().notNull(),
    currency: text().notNull(),
    /** What the amount was before a change. */
    oldAmountMinor: money(),
    oldCurrency: text(),
    /** Who paid whom back. */
    fromId: uuid(),
    toId: uuid(),
    createdAt: createdAt(),
  },
  (t) => [index().on(t.tripId, t.createdAt), check('split_events_kind', oneOf(t.kind, SPLIT_EVENTS))],
);

/**
 * `(trip_id, position)` is unique, checked when the transaction commits so that
 * stops can swap places. Drizzle cannot express that, so the constraint is
 * written by hand in the first migration.
 */
export const stops = app.table(
  'stops',
  {
    id: id(),
    tripId: tripId(),
    cityId: uuid()
      .notNull()
      .references(() => cities.id, { onDelete: 'restrict' }),
    position: integer().notNull(),
    nights: integer().notNull(),
  },
  (t) => [
    index().on(t.cityId),
    check('stops_position', sql`${t.position} >= 0`),
    check('stops_nights', sql`${t.nights} between 0 and 365`),
  ],
);

/**
 * What the traveller chose or entered for the way from a stop to the next one.
 * It only counts while the two are neighbours; a pair without a row has a suggestion.
 */
export const tripLegs = app.table(
  'trip_legs',
  {
    tripId: tripId(),
    fromStopId: uuid()
      .primaryKey()
      .references(() => stops.id, { onDelete: 'cascade' }),
    toStopId: uuid()
      .notNull()
      .unique('trip_legs_to_stop')
      .references(() => stops.id, { onDelete: 'cascade' }),
    mode: text({ enum: TRAVEL_MODES }).notNull(),
    /** On the clocks of the city it starts from. */
    departDate: date({ mode: 'string' }),
    /** `HH:MM`. */
    departTime: text(),
    /** On the clocks of the city it goes to. */
    arriveDate: date({ mode: 'string' }),
    arriveTime: text(),
    /** For the whole group. Empty means unknown. */
    costMinor: money(),
    /** Of the cost. An older version of the app can change the currency of the trip without it. */
    costCurrency: text(),
  },
  (t) => [
    index().on(t.tripId),
    check('trip_legs_mode', oneOf(t.mode, TRAVEL_MODES)),
    check('trip_legs_stops', sql`${t.fromStopId} <> ${t.toStopId}`),
    check('trip_legs_depart', sql`(${t.departDate} is null) = (${t.departTime} is null)`),
    check('trip_legs_arrive', sql`(${t.arriveDate} is null) = (${t.arriveTime} is null)`),
    check('trip_legs_depart_time', sql`${t.departTime} ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'`),
    check('trip_legs_arrive_time', sql`${t.arriveTime} ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'`),
    check('trip_legs_cost', sql`${t.costMinor} >= 0`),
    check('trip_legs_cost_currency', sql`(${t.costMinor} is null) = (${t.costCurrency} is null)`),
  ],
);

/** What people do not want to be told again about a trip. The keys are those of `Finding`. */
export const dismissedFindings = app.table(
  'dismissed_findings',
  { tripId: tripId(), key: text().notNull() },
  (t) => [primaryKey({ columns: [t.tripId, t.key] })],
);

export const plannedActivities = app.table(
  'planned_activities',
  {
    id: id(),
    stopId: uuid()
      .notNull()
      .references(() => stops.id, { onDelete: 'cascade' }),
    /** Empty for the traveller's own activities. */
    activityId: uuid().references(() => activities.id, { onDelete: 'set null' }),
    name: text().notNull(),
    category: text({ enum: ACTIVITY_CATEGORIES }).notNull().default('other'),
    imageUrl: text(),
    /** Days after arriving at the stop. Empty means not scheduled. */
    dayOffset: integer(),
    /** `HH:MM`. */
    startTime: text(),
    durationMin: integer(),
    /** Null means unknown, never free. */
    costMinor: money(),
    costBasis: text({ enum: COST_BASES }).notNull().default('person'),
    note: text().notNull().default(''),
    position: integer().notNull(),
  },
  (t) => [
    index().on(t.stopId),
    index().on(t.activityId),
    check('planned_activities_category', oneOf(t.category, ACTIVITY_CATEGORIES)),
    check('planned_activities_day_offset', sql`${t.dayOffset} >= 0`),
    check('planned_activities_start_time', sql`${t.startTime} ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'`),
    check('planned_activities_duration', sql`${t.durationMin} > 0`),
    check('planned_activities_cost', sql`${t.costMinor} >= 0`),
    check('planned_activities_cost_basis', oneOf(t.costBasis, COST_BASES)),
    check('planned_activities_position', sql`${t.position} >= 0`),
  ],
);

// Housekeeping

/** The latest known rate of each currency. */
export const exchangeRates = app.table(
  'exchange_rates',
  {
    currency: text().primaryKey(),
    /** Units of the currency per 1 INR. */
    rate: doublePrecision().notNull(),
    date: date({ mode: 'string' }).notNull(),
  },
  (t) => [check('exchange_rates_currency', currencyCode(t.currency)), check('exchange_rates_rate', validRate(t.rate))],
);

export const rateLimits = app.table(
  'rate_limits',
  {
    key: text().primaryKey(),
    count: integer().notNull(),
    resetsAt: moment().notNull(),
  },
  (t) => [index().on(t.resetsAt)],
);

/** Emails sent per UTC day, to stay under the provider's daily limit. */
export const emailUsage = app.table('email_usage', {
  day: date({ mode: 'string' }).primaryKey(),
  count: integer().notNull().default(0),
});
