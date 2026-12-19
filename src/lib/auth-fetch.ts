export async function fetchWithTokenRefresh(params: {
  input: string;
  init?: RequestInit;
  getToken: (forceRefresh: boolean) => Promise<string>;
  fetchFn?: typeof fetch;
}): Promise<Response> {
  const { input, init = {}, getToken, fetchFn = fetch } = params;

  const makeRequest = async (forceRefresh: boolean) => {
    const token = await getToken(forceRefresh);
    const headers = new Headers(init.headers);
    headers.set('Authorization', `Bearer ${token}`);
    if (typeof init.body === 'string' && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }
    return fetchFn(input, { ...init, headers });
  };

  const firstRes = await makeRequest(false);
  if (firstRes.status === 401) {
    return makeRequest(true);
  }
  return firstRes;
}
