import { handleReceiptPost } from '@/src/lib/handlers/ai-receipt';

export async function POST(req: Request) {
  return handleReceiptPost(req);
}
