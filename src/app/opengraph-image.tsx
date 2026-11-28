import { CARD_SIZE, siteCard } from '@/server/card';

export const alt = 'publimaxxing: who’s maxxing PubliBike in Zürich?';
export const size = CARD_SIZE;
export const contentType = 'image/png';
export const dynamic = 'force-dynamic';

export default function Image() {
  return siteCard();
}
