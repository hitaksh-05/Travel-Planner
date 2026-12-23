/** The page of the demo trip that the landing page links to is `/shared/demo`. Other keys are random. */
export const DEMO_SHARE_KEY = 'demo';

export interface DemoStop {
  cityKey: string;
  nights: number;
  /** Keys from the catalogue. */
  activities: { key: string; dayOffset: number | null; startTime: string | null }[];
}

/** Shown to visitors who have no account yet. */
export const DEMO_TRIP = {
  title: 'A week in Italy',
  note: 'An example of a shared trip. Copy it to make it your own.',
  coverUrl: 'https://images.unsplash.com/photo-1552832230-c0197dd311b5?auto=format&fit=crop&w=1200&q=80',
  travellers: 2,
  /** In route order. */
  stops: [
    {
      cityKey: 'rome',
      nights: 3,
      activities: [
        { key: 'act-rome-1', dayOffset: 1, startTime: '09:30' },
        { key: 'act-rome-3', dayOffset: 1, startTime: '18:00' },
        { key: 'act-rome-2', dayOffset: 2, startTime: '10:00' },
      ],
    },
    {
      cityKey: 'florence',
      nights: 2,
      activities: [
        { key: 'act-florence-1', dayOffset: 0, startTime: '15:00' },
        { key: 'act-florence-3', dayOffset: 1, startTime: null },
      ],
    },
    { cityKey: 'venice', nights: 2, activities: [{ key: 'act-venice-1', dayOffset: 0, startTime: '18:30' }] },
  ] satisfies DemoStop[],
};
