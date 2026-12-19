import { handleMidtransStatusGet } from '@/src/lib/handlers/midtrans.ts';

export async function GET(req: Request) {
  return handleMidtransStatusGet(req);
}
