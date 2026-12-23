import type { BudgetCategory, CostBreakdown } from '../domain/types';
import { CITIES } from './cities';

export interface ReadyMadeDay {
  cityKey: string;
  title: string;
  description: string;
  activities: string[];
  costInr: number;
  foodInr: number;
  transportInr: number;
  note: string;
}

export interface ReadyMadeTrip {
  key: string;
  title: string;
  description: string;
  country: string;
  region: string;
  coverUrl: string;
  travelStyles: string[];
  bestTime: string;
  budgetCategory: BudgetCategory;
  /** Typed in by hand, so it is only a guide. */
  guidePriceInr: number;
  costBreakdown: CostBreakdown;
  featured: boolean;
  published: boolean;
  /** In order, starting with day 1. */
  days: ReadyMadeDay[];
}

const cityNames = new Map(CITIES.map((city) => [city.key, city.name]));

function day(cityKey: string, title: string, activities: string[], costInr: number): ReadyMadeDay {
  return {
    cityKey,
    title,
    description: `A well-paced day exploring the character, food, and landmarks of ${cityNames.get(cityKey)}.`,
    activities,
    costInr,
    foodInr: Math.round(costInr * 0.25),
    transportInr: Math.round(costInr * 0.12),
    note: '',
  };
}

const trips: ReadyMadeTrip[] = [
  {
    key: 'rajasthan-heritage',
    title: 'Rajasthan Heritage',
    description: 'A vivid introduction to royal forts, desert sunsets, artisan markets, and North Indian cuisine.',
    country: 'India',
    region: 'India',
    coverUrl: 'https://images.unsplash.com/photo-1477587458883-47145ed94245?auto=format&fit=crop&w=1200&q=80',
    travelStyles: ['Culture', 'Food', 'Family'],
    bestTime: 'October to March',
    budgetCategory: 'moderate',
    guidePriceInr: 35000,
    costBreakdown: { accommodation: 14000, food: 7000, localTransport: 3500, intercityTransport: 4500, activities: 4500, miscellaneous: 1500 },
    featured: true,
    published: true,
    days: [
      day('jaipur', 'Arrive in Jaipur', ['Hawa Mahal and old city'], 4000),
      day('jaipur', 'Pink City heritage', ['Amber Fort and City Palace'], 5500),
      day('jodhpur', 'Jaipur to Jodhpur', ['Scenic rail journey'], 5000),
      day('jodhpur', 'Blue City forts', ['Mehrangarh Fort and market'], 5500),
      day('udaipur', 'Jodhpur to Udaipur', ['Lake Pichola boat ride'], 5000),
      day('udaipur', 'Lakes and palaces', ['City Palace and Sajjangarh'], 4500),
      day('udaipur', 'Departure', ['Farewell breakfast'], 2500),
    ],
  },
  {
    key: 'kerala-escape',
    title: 'Kerala Escape',
    description: 'Slow travel through tropical backwaters, tea country, spice gardens, and coastal Kerala.',
    country: 'India',
    region: 'India',
    coverUrl: 'https://images.unsplash.com/photo-1602216056096-3b40cc0c9944?auto=format&fit=crop&w=1200&q=80',
    travelStyles: ['Nature', 'Food', 'Romantic'],
    bestTime: 'October to February',
    budgetCategory: 'moderate',
    guidePriceInr: 30000,
    costBreakdown: { accommodation: 12000, food: 6000, localTransport: 4500, intercityTransport: 3500, activities: 3000, miscellaneous: 1000 },
    featured: true,
    published: true,
    days: [
      day('kochi', 'Fort Kochi arrival', ['Chinese fishing nets'], 4000),
      day('munnar', 'Into the tea hills', ['Tea museum and spice garden'], 5000),
      day('munnar', 'Munnar viewpoints', ['Eravikulam National Park'], 5000),
      day('alleppey', 'Backwater houseboat', ['Houseboat check-in'], 6500),
      day('alleppey', 'Village life', ['Canoe through village canals'], 5500),
      day('kochi', 'Departure', ['Mattancherry cafe trail'], 2500),
    ],
  },
  {
    key: 'himachal-adventure',
    title: 'Himachal Adventure',
    description: 'Mountain roads, pine forests, high-altitude viewpoints, and outdoor adventures in Himachal Pradesh.',
    country: 'India',
    region: 'India',
    coverUrl: 'https://images.unsplash.com/photo-1626621341517-bbf3d9990a23?auto=format&fit=crop&w=1200&q=80',
    travelStyles: ['Adventure', 'Nature', 'Backpacking'],
    bestTime: 'March to June',
    budgetCategory: 'budget',
    guidePriceInr: 28000,
    costBreakdown: { accommodation: 10000, food: 5500, localTransport: 4500, intercityTransport: 4000, activities: 3000, miscellaneous: 1000 },
    featured: false,
    published: true,
    days: [
      day('shimla', 'Arrive in Shimla', ['The Ridge and Mall Road'], 3500),
      day('shimla', 'Colonial trails', ['Jakhoo Temple and Viceregal Lodge'], 4000),
      day('manali', 'Mountain transfer', ['Scenic mountain transfer'], 4500),
      day('manali', 'Manali old town', ['Hadimba Temple and cafe trail'], 4000),
      day('solang', 'Solang adventure day', ['Paragliding or cable car'], 5500),
      day('manali', 'Rohtang landscapes', ['River rafting and viewpoints'], 4500),
      day('manali', 'Departure', ['Local breakfast'], 2000),
    ],
  },
  {
    key: 'goa-beach-culture',
    title: 'Goa Beach & Culture',
    description: 'A relaxed coastal weekender balancing Portuguese heritage, beaches, seafood, and sunset time.',
    country: 'India',
    region: 'India',
    coverUrl: 'https://images.unsplash.com/photo-1512343879784-a960bf40e7f2?auto=format&fit=crop&w=1200&q=80',
    travelStyles: ['Beach', 'Food', 'Romantic'],
    bestTime: 'November to February',
    budgetCategory: 'budget',
    guidePriceInr: 24000,
    costBreakdown: { accommodation: 9000, food: 5500, localTransport: 3000, intercityTransport: 1500, activities: 4000, miscellaneous: 1000 },
    featured: false,
    published: true,
    days: [
      day('north-goa', 'Beach arrival', ['Baga sunset and beach walk'], 4500),
      day('north-goa', 'Old Goa and Panjim', ['Basilica of Bom Jesus'], 5000),
      day('south-goa', 'South coast transfer', ['Palolem beach'], 4500),
      day('south-goa', 'Water and sunset', ['Kayaking and spice lunch'], 5500),
      day('south-goa', 'Slow departure', ['Cola beach sunrise'], 2500),
    ],
  },
  {
    key: 'golden-triangle',
    title: 'Golden Triangle',
    description: 'India’s classic first journey across Delhi’s history, Agra’s Taj Mahal, and Jaipur’s royal streets.',
    country: 'India',
    region: 'India',
    coverUrl: 'https://images.unsplash.com/photo-1564507592333-c60657eea523?auto=format&fit=crop&w=1200&q=80',
    travelStyles: ['Culture', 'History', 'Family'],
    bestTime: 'October to March',
    budgetCategory: 'budget',
    guidePriceInr: 27000,
    costBreakdown: { accommodation: 10000, food: 5500, localTransport: 3000, intercityTransport: 3500, activities: 4000, miscellaneous: 1000 },
    featured: true,
    published: true,
    days: [
      day('delhi', 'Old Delhi arrival', ['Jama Masjid and Chandni Chowk'], 4000),
      day('delhi', 'Imperial Delhi', ['Humayun’s Tomb and India Gate'], 4500),
      day('agra', 'Taj Mahal morning', ['Taj Mahal and Agra Fort'], 5500),
      day('jaipur', 'Agra to Jaipur', ['Fatehpur Sikri en route'], 4500),
      day('jaipur', 'Amber Fort day', ['Amber Fort and City Palace'], 5000),
      day('jaipur', 'Departure', ['Hawa Mahal breakfast'], 2500),
    ],
  },
  {
    key: 'northeast-discovery',
    title: 'Northeast Discovery',
    description: 'Waterfalls, living root bridges, tea gardens, and cloud-wrapped hills around Meghalaya and Assam.',
    country: 'India',
    region: 'India',
    coverUrl: 'https://images.unsplash.com/photo-1609947017136-9daf32a5eb16?auto=format&fit=crop&w=1200&q=80',
    travelStyles: ['Nature', 'Adventure', 'Backpacking'],
    bestTime: 'October to April',
    budgetCategory: 'moderate',
    guidePriceInr: 36000,
    costBreakdown: { accommodation: 13000, food: 6500, localTransport: 6500, intercityTransport: 4500, activities: 4500, miscellaneous: 1000 },
    featured: false,
    published: true,
    days: [
      day('guwahati', 'Guwahati arrival', ['Kamakhya Temple'], 3500),
      day('shillong', 'Shillong transfer', ['Umiam Lake viewpoint'], 4500),
      day('shillong', 'Cascades and cafes', ['Elephant Falls and Police Bazaar'], 4500),
      day('cherrapunji', 'Cherrapunji caves', ['Mawsmai Cave and Nohkalikai Falls'], 5500),
      day('cherrapunji', 'Root bridge trek', ['Living root bridge walk'], 6500),
      day('shillong', 'Mawlynnong village', ['Clean village and bamboo bridge'], 5000),
      day('guwahati', 'Return to Guwahati', ['Brahmaputra sunset cruise'], 4000),
      day('guwahati', 'Departure', ['Assamese breakfast'], 2000),
    ],
  },
  {
    key: 'japan-highlights',
    title: 'Japan Highlights',
    description: 'A first-timer route through neon Tokyo, traditional Kyoto, and Osaka’s generous food culture.',
    country: 'Japan',
    region: 'Asia',
    coverUrl: 'https://images.unsplash.com/photo-1493976040374-85c8e12f0c0e?auto=format&fit=crop&w=1200&q=80',
    travelStyles: ['Culture', 'Food', 'Family'],
    bestTime: 'March to May or October to November',
    budgetCategory: 'premium',
    guidePriceInr: 145000,
    costBreakdown: { accommodation: 65000, food: 24000, localTransport: 12000, intercityTransport: 22000, activities: 17000, miscellaneous: 5000 },
    featured: true,
    published: true,
    days: [
      day('tokyo', 'Tokyo arrival', ['Shibuya crossing and izakaya'], 15000),
      day('tokyo', 'Old and new Tokyo', ['Asakusa and Senso-ji'], 18000),
      day('tokyo', 'Markets and skyline', ['Tsukiji Outer Market and teamLab'], 19000),
      day('kyoto', 'Bullet train to Kyoto', ['Fushimi Inari at dusk'], 20000),
      day('kyoto', 'Kyoto temples', ['Kiyomizu-dera and Gion'], 18000),
      day('osaka', 'Osaka food trail', ['Dotonbori tasting walk'], 19000),
      day('osaka', 'Osaka neighborhoods', ['Osaka Castle and Shinsekai'], 17000),
      day('osaka', 'Departure', ['Last ramen'], 9000),
    ],
  },
  {
    key: 'italy-classics',
    title: 'Italy Classics',
    description: 'Art, ancient history, Renaissance streets, and lagoon evenings across Italy’s essential trio.',
    country: 'Italy',
    region: 'Europe',
    coverUrl: 'https://images.unsplash.com/photo-1529260830199-42c24126f198?auto=format&fit=crop&w=1200&q=80',
    travelStyles: ['Culture', 'Food', 'Romantic'],
    bestTime: 'April to June or September to October',
    budgetCategory: 'premium',
    guidePriceInr: 130000,
    costBreakdown: { accommodation: 60000, food: 26000, localTransport: 8000, intercityTransport: 13000, activities: 18000, miscellaneous: 5000 },
    featured: true,
    published: true,
    days: [
      day('rome', 'Rome arrival', ['Piazza Navona evening'], 14000),
      day('rome', 'Ancient Rome', ['Colosseum and Roman Forum'], 18000),
      day('rome', 'Vatican City', ['Vatican Museums'], 17000),
      day('florence', 'Florence transfer', ['Duomo and Mercato Centrale'], 16000),
      day('florence', 'Renaissance day', ['Uffizi Gallery and Oltrarno'], 18000),
      day('venice', 'Venice arrival', ['Grand Canal vaporetto'], 16000),
      day('venice', 'Lagoon neighborhoods', ['Doge’s Palace and cicchetti'], 18000),
      day('venice', 'Departure', ['Rialto breakfast'], 8000),
    ],
  },
  {
    key: 'european-essentials',
    title: 'European Essentials',
    description: 'Ten days connecting grand boulevards, canal neighborhoods, and Roman ruins at an energetic pace.',
    country: 'Europe',
    region: 'Europe',
    coverUrl: 'https://images.unsplash.com/photo-1502602898657-3e91760cbb34?auto=format&fit=crop&w=1200&q=80',
    travelStyles: ['Culture', 'Food', 'Romantic'],
    bestTime: 'April to June or September',
    budgetCategory: 'premium',
    guidePriceInr: 165000,
    costBreakdown: { accommodation: 76000, food: 32000, localTransport: 12000, intercityTransport: 18000, activities: 21000, miscellaneous: 6000 },
    featured: true,
    published: true,
    days: [
      day('paris', 'Paris arrival', ['Eiffel Tower sunset'], 17000),
      day('paris', 'Left Bank and Louvre', ['Louvre and Tuileries'], 19000),
      day('paris', 'Montmartre and Seine', ['Montmartre and bakery crawl'], 18000),
      day('amsterdam', 'Amsterdam arrival', ['Canal cruise'], 16000),
      day('amsterdam', 'Canals and museums', ['Rijksmuseum and Jordaan'], 18000),
      day('amsterdam', 'Markets and neighborhoods', ['Albert Cuyp Market'], 16000),
      day('rome', 'Rome arrival', ['Spanish Steps evening'], 17000),
      day('rome', 'Ancient Rome', ['Colosseum and Forum'], 19000),
      day('rome', 'Vatican and Trastevere', ['Vatican and food tour'], 18000),
      day('rome', 'Departure', ['Last espresso'], 7000),
    ],
  },
  {
    key: 'thailand-escape',
    title: 'Thailand Escape',
    description: 'Golden temples, warm islands, limestone bays, and some of Southeast Asia’s best street food.',
    country: 'Thailand',
    region: 'Asia',
    coverUrl: 'https://images.unsplash.com/photo-1504214208698-ea1916a2195a?auto=format&fit=crop&w=1200&q=80',
    travelStyles: ['Beach', 'Food', 'Adventure'],
    bestTime: 'November to February',
    budgetCategory: 'moderate',
    guidePriceInr: 65000,
    costBreakdown: { accommodation: 26000, food: 12000, localTransport: 6000, intercityTransport: 8000, activities: 10000, miscellaneous: 3000 },
    featured: false,
    published: true,
    days: [
      day('bangkok', 'Bangkok arrival', ['Wat Pho and Chinatown'], 7500),
      day('bangkok', 'Temples and markets', ['Grand Palace and floating market'], 9000),
      day('phuket', 'Island transfer', ['Old Phuket Town'], 8500),
      day('phuket', 'Phuket beaches', ['Longtail boat and sunset'], 9500),
      day('krabi', 'Krabi arrival', ['Railay Beach'], 9000),
      day('krabi', 'Island day', ['Four Islands boat trip'], 11000),
      day('krabi', 'Departure', ['Thai breakfast'], 4500),
    ],
  },
  {
    key: 'bali-explorer',
    title: 'Bali Explorer',
    description: 'A restorative island loop of rice terraces, temple rituals, beach clubs, and volcanic coastlines.',
    country: 'Indonesia',
    region: 'Asia',
    coverUrl: 'https://images.unsplash.com/photo-1537996194471-e657df975ab4?auto=format&fit=crop&w=1200&q=80',
    travelStyles: ['Beach', 'Nature', 'Romantic'],
    bestTime: 'April to October',
    budgetCategory: 'moderate',
    guidePriceInr: 52000,
    costBreakdown: { accommodation: 21000, food: 10000, localTransport: 6000, intercityTransport: 5000, activities: 8000, miscellaneous: 2000 },
    featured: false,
    published: true,
    days: [
      day('ubud', 'Ubud arrival', ['Campuhan Ridge Walk'], 6500),
      day('ubud', 'Rice terraces and temples', ['Tegallalang and Tirta Empul'], 8000),
      day('seminyak', 'Coast transfer', ['Uluwatu Temple'], 8000),
      day('seminyak', 'Seminyak slow day', ['Beach and sunset dinner'], 8500),
      day('nusa-penida', 'Nusa Penida cliffs', ['Kelingking Beach'], 12000),
      day('nusa-penida', 'Island departure', ['Snorkeling and ferry'], 5000),
    ],
  },
  {
    key: 'dubai-getaway',
    title: 'Dubai Getaway',
    description: 'A compact Gulf escape combining skyline views, souks, desert quiet, and Abu Dhabi grandeur.',
    country: 'United Arab Emirates',
    region: 'Middle East',
    coverUrl: 'https://images.unsplash.com/photo-1512453979798-5ea266f8880c?auto=format&fit=crop&w=1200&q=80',
    travelStyles: ['Luxury', 'Family', 'Food'],
    bestTime: 'November to March',
    budgetCategory: 'premium',
    guidePriceInr: 95000,
    costBreakdown: { accommodation: 42000, food: 18000, localTransport: 9000, intercityTransport: 5000, activities: 17000, miscellaneous: 4000 },
    featured: false,
    published: true,
    days: [
      day('dubai', 'Dubai arrival', ['Marina walk and skyline'], 12000),
      day('dubai', 'Old and modern Dubai', ['Al Fahidi, souks, and Burj Khalifa'], 18000),
      day('abu-dhabi', 'Abu Dhabi day trip', ['Sheikh Zayed Grand Mosque'], 19000),
      day('dubai', 'Desert evening', ['Desert safari and dinner'], 21000),
      day('dubai', 'Departure', ['Jumeirah beach breakfast'], 8000),
    ],
  },
];

export const READY_MADE_TRIPS: ReadyMadeTrip[] = trips.map((trip) => ({
  ...trip,
  days: trip.days.map((d, i) => (i === 0 ? { ...d, note: 'Arrive early and keep the evening flexible.' } : d)),
}));
