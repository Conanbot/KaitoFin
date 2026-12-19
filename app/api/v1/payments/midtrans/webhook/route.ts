import { handleMidtransWebhookPost } from '@/src/lib/handlers/midtrans.ts';

export async function POST(req: Request) {
  return handleMidtransWebhookPost(req);
}
