export async function fetchAllRows(
  client,
  table,
  columns,
  orderColumn,
  pageSize = 1000,
  applyFilters = (query) => query,
) {
  const rows = [];

  for (let from = 0; ; from += pageSize) {
    const query = client
      .from(table)
      .select(columns)
      .order(orderColumn, { ascending: true });
    const response = await applyFilters(query).range(from, from + pageSize - 1);

    if (response.error) {
      throw new Error(`Load ${table} rows ${from + 1}-${from + pageSize}: ${response.error.message}`);
    }

    const page = response.data || [];
    rows.push(...page);
    if (page.length < pageSize) return rows;
  }
}

export async function fetchRowsByIds(client, table, columns, idColumn, ids, batchSize = 500) {
  const rows = [];

  for (let start = 0; start < ids.length; start += batchSize) {
    const batch = ids.slice(start, start + batchSize);
    const response = await client.from(table).select(columns).in(idColumn, batch);
    if (response.error) {
      throw new Error(`Load ${table} by IDs ${start + 1}-${start + batch.length}: ${response.error.message}`);
    }
    rows.push(...(response.data || []));
  }

  return rows;
}
