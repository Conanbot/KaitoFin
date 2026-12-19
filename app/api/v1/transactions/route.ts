import {
  handleTransactionsDelete,
  handleTransactionsPatch,
  handleTransactionsPost,
} from '@/src/lib/handlers/transactions';

export async function POST(req: Request) {
  return handleTransactionsPost(req);
}

export async function PATCH(req: Request) {
  return handleTransactionsPatch(req);
}

export async function DELETE(req: Request) {
  return handleTransactionsDelete(req);
}
