/** A round of suggestions as it is stored: in rupees, and nothing about anyone. */
export interface StoredPlace {
  key: string;
  name: string;
  countryCode: string;
  countryName: string;
  admin: string;
  km: number;
  lowInr: number;
  highInr: number;
  /** How many of the group's wishes the town answers. Null if that was not checked. */
  matched: number | null;
  abroad: boolean;
}

export interface StoredRound {
  startName: string;
  days: number;
  /** Set where travel by land follows published bus fares: whose, or null for typical ones. */
  busFares?: { state: string | null };
  places: StoredPlace[];
}
