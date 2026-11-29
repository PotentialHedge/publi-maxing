/** "Your year on Publi": what the story shows. Computed in src/server/wrapped.ts, drawn by src/lib/wrapped-render.ts. */
export type WrappedRoute = { from: string; to: string; bestS: number; riders: number; rank: number };

export type WrappedData = {
  year: number;
  nickname: string;
  rides: number;
  totalS: number;
  distanceM: number;
  /** Days with at least one ride. */
  activeDays: number;
  /** Calendar days of the year so far (the whole year once it is over). */
  daysInYear: number;
  bestStreak: number;
  /** By time riding this year, among public riders (and the rider, public or not). */
  rank: { rank: number; of: number; isPublic: boolean } | null;
  /** The route ridden this year where the rider's best time ranks highest (ideally #1). */
  fastestRoute: WrappedRoute | null;
  longest: { durationS: number; from: string; to: string; month: number } | null;
  /** Month (1-12) with the most rides. */
  topMonth: { month: number; rides: number } | null;
  /** What the trips would have cost on local transport (estimate). */
  ticketRappen: number;
  feeRappen: number;
  feeRides: number;
  ebikeShare: number;
};

/** For the logged-out /wrapped page: what a story looks like, plainly labelled as an example. */
export const DEMO_WRAPPED: WrappedData = {
  year: new Date().getFullYear(),
  nickname: 'velo_vreni',
  rides: 412,
  totalS: 171_300,
  distanceM: 603_400,
  activeDays: 187,
  daysInYear: 333,
  bestStreak: 23,
  rank: { rank: 7, of: 214, isPublic: true },
  fastestRoute: { from: 'Bahnhof Stadelhofen', to: 'ETH/Universitätsspital', bestS: 252, riders: 9, rank: 1 },
  longest: { durationS: 4_520, from: 'Zürich HB', to: 'Strandbad Tiefenbrunnen', month: 7 },
  topMonth: { month: 6, rides: 58 },
  ticketRappen: 121_480,
  feeRappen: 1_500,
  feeRides: 3,
  ebikeShare: 0.64,
};
