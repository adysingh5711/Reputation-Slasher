export async function queryIndexer<T>(gql: string, variables?: Record<string, unknown>): Promise<T> {
  const res = await fetch(process.env.NEXT_PUBLIC_INDEXER_URL!, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ query: gql, variables }),
  });
  const { data, errors } = await res.json();
  if (errors) throw new Error(errors[0]?.message ?? "GraphQL error");
  return data as T;
}
