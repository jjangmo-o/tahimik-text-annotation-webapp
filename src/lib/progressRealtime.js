const PROGRESS_TABLES = [
  'normalizations',
  'labelings',
  'assignments',
  'sentences',
  'users',
];

export function subscribeToProgressChanges(client, onChange, options = {}) {
  const delayMs = options.delayMs ?? 250;
  let reloadTimer = null;
  const scheduleReload = () => {
    clearTimeout(reloadTimer);
    reloadTimer = setTimeout(() => {
      reloadTimer = null;
      onChange();
    }, delayMs);
  };

  const channel = client.channel(`admin-progress-${Date.now()}`);
  PROGRESS_TABLES.forEach((table) => {
    channel.on(
      'postgres_changes',
      { event: '*', schema: 'public', table },
      scheduleReload,
    );
  });
  channel.subscribe();

  return () => {
    clearTimeout(reloadTimer);
    client.removeChannel(channel);
  };
}
