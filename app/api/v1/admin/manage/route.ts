import { handleAdminManagePost } from '@/src/lib/handlers/admin.ts';

export async function POST(req: Request) {
  return handleAdminManagePost(req);
}
