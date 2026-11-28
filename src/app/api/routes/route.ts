import { error, json } from '@/server/http';
import { routeBoard } from '@/server/stats';

export async function GET(req: Request) {
  const u = new URL(req.url);
  const from = u.searchParams.get('from');
  const to = u.searchParams.get('to');
  if (!from || !to || !/^\w{1,20}$/.test(from) || !/^\w{1,20}$/.test(to)) return error('from and to are station ids');
  return json(await routeBoard(from, to));
}
