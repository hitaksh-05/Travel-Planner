import account from '@/messages/en.account.json';
import budget from '@/messages/en.budget.json';
import catalogue from '@/messages/en.catalogue.json';
import common from '@/messages/en.json';
import trip from '@/messages/en.trip.json';
import trips from '@/messages/en.trips.json';
import { remember } from './texts';

// What a page would have given to the code outside React, before each file of tests.
for (const texts of [common, account, budget, catalogue, trip, trips]) remember('en', texts);
