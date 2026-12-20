import { handleAdminOverviewGet } from '@/src/lib/handlers/admin.ts';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  return handleAdminOverviewGet(req);
}
