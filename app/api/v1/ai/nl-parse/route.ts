import { handleNlParsePost } from '@/src/lib/handlers/ai-nl-parse';

export async function POST(req: Request) {
  return handleNlParsePost(req);
}
