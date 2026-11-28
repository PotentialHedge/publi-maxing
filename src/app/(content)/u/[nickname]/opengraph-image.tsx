import { CARD_SIZE, riderCard, siteCard } from '@/server/card';

export const alt = 'A rider’s PubliBike stats on publimaxxing';
export const size = CARD_SIZE;
export const contentType = 'image/png';
export const dynamic = 'force-dynamic';

export default async function Image({ params }: { params: Promise<{ nickname: string }> }) {
  const { nickname } = await params;
  return (await riderCard(decodeURIComponent(nickname))) ?? siteCard();
}
