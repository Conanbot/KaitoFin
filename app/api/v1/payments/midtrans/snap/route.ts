import { handleMidtransSnapPost } from '@/src/lib/handlers/midtrans.ts';

export async function POST(req: Request) {
  return handleMidtransSnapPost(req);
}
