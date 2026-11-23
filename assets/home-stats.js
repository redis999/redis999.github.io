document.addEventListener('DOMContentLoaded', async () => {
  const target = document.querySelector('#home-stats');
  const config = window.SUPABASE_CONFIG;

  if (!target || !config) return;

  try {
    const response = await fetch(`${config.url}/rest/v1/rpc/get_quiz_stats`, {
      method: 'POST',
      headers: {
        apikey: config.publishableKey,
        Authorization: `Bearer ${config.publishableKey}`,
        'Content-Type': 'application/json'
      },
      body: '{}'
    });

    if (!response.ok) throw new Error('Статистика недоступна');

    const data = await response.json();
    const attempts = Number(data.attempts) || 0;
    const average = Number(data.averagePercent) || 0;

    target.innerHTML = `<div class="stat"><strong>${attempts}</strong><span>прохождений</span></div><div class="stat"><strong>${attempts ? `${average}%` : '—'}</strong><span>средний результат</span></div>`;
  } catch {
    target.innerHTML = '<div class="stat stat-wide"><strong>Нет соединения</strong><span>Обновите страницу, чтобы загрузить общую статистику</span></div>';
  } finally {
    target.setAttribute('aria-busy', 'false');
  }
});
