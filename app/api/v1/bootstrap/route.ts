import { handleBootstrapGet } from '@/src/lib/handlers/bootstrap';

export async function GET(req: Request) {
  return handleBootstrapGet(req);
}
