const gameList = document.querySelector('#games');
const searchInput = document.querySelector('#search');
const sortInput = document.querySelector('#sort');
const resultCount = document.querySelector('#result-count');
const pagination = document.querySelector('#pagination');
const dialog = document.querySelector('#game-dialog');
const adminLink = document.querySelector('#admin-link');
const logoutButton = document.querySelector('#logout');
let currentPage = 1;
let searchTimer;

async function setupAdminLink() {
  try {
    const response = await fetch('/api/auth');
    if (!response.ok) throw new Error('無法確認使用者登入狀態。');
    const auth = await response.json();
    if (auth.authenticated) {
      adminLink.href = '/import';
      adminLink.innerHTML = '資料匯入 <span aria-hidden="true">↗</span>';
      logoutButton.hidden = false;
    }
  } catch (error) {
    console.error(error);
  }
}

logoutButton.addEventListener('click', async () => {
  try {
    const response = await fetch('/api/logout', { method: 'POST' });
    if (!response.ok) throw new Error('登出失敗，請稍後再試。');
    window.location.reload();
  } catch (error) {
    window.alert(error.message);
  }
});

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
}

function scoreTotal(scores) {
  if (!Array.isArray(scores)) return '—';
  return scores.reduce((sum, score) => sum + (Number(score) || 0), 0);
}

function formatLocalDate(value) {
  if (!value) return '—';
  const text = String(value);
  const match = text.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T\s](\d{2}):(\d{2}))?/);
  if (!match) return text;
  const [, year, month, day, hour, minute] = match;
  let date;
  if (hour !== undefined) {
    date = text.includes('Z') || /[+-]\d{2}:?\d{2}$/.test(text)
      ? new Date(text)
      : new Date(Number(year), Number(month) - 1, Number(day), Number(hour), Number(minute));
  } else {
    date = new Date(Number(year), Number(month) - 1, Number(day));
  }
  if (Number.isNaN(date.getTime())) return text;
  const formattedYear = date.getFullYear();
  const formattedMonth = String(date.getMonth() + 1).padStart(2, '0');
  const formattedDay = String(date.getDate()).padStart(2, '0');
  if (hour !== undefined) {
    const formattedHour = String(date.getHours()).padStart(2, '0');
    const formattedMinute = String(date.getMinutes()).padStart(2, '0');
    return `${formattedYear}-${formattedMonth}-${formattedDay} ${formattedHour}:${formattedMinute}`;
  }
  return `${formattedYear}-${formattedMonth}-${formattedDay}`;
}

function formatLocalTime(value) {
  if (!value) return '—';
  const text = String(value);
  const match = text.match(/(?:T|\s)(\d{2}):(\d{2})/);
  if (!match) return '—';
  const [, hour, minute] = match;
  if (/Z$/.test(text) || /[+-]\d{2}:?\d{2}$/.test(text)) {
    const date = new Date(text);
    if (!Number.isNaN(date.getTime())) {
      return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
    }
  }
  return `${hour.padStart(2, '0')}:${minute.padStart(2, '0')}`;
}

async function loadGames() {
  const [sort, order] = sortInput.value.split('-');
  const params = new URLSearchParams({ page: currentPage, limit: 15, date: searchInput.value.trim(), sort, order });
  gameList.innerHTML = '<tr><td colspan="6" class="empty-state">正在載入比賽資料…</td></tr>';
  try {
    const response = await fetch(`/api/games?${params}`);
    if (!response.ok) throw new Error('無法載入比賽資料，請稍後再試。');
    const data = await response.json();
    const selectedDate = searchInput.value.trim();
    const visibleGames = selectedDate
      ? data.games.filter((game) => String(game.gameDate || '').startsWith(selectedDate))
      : data.games;
    resultCount.textContent = `共 ${selectedDate ? visibleGames.length : data.total} 場比賽`;
    if (!visibleGames.length) {
      gameList.innerHTML = '<tr><td colspan="6" class="empty-state">找不到符合條件的比賽。</td></tr>';
    } else {
      gameList.innerHTML = visibleGames.map((game) => `
        <tr>
          <td><span class="game-date">${escapeHtml(formatLocalDate(game.gameDate))}</span><span class="game-season">${escapeHtml(formatLocalTime(game.gameDate))} · ${escapeHtml(game.stadium || '場地未提供')}</span></td>
          <td><span class="team-name">${escapeHtml(game.awayTeam)}</span></td>
          <td class="score-cell"><b>${scoreTotal(game.awayScores)}</b><span>:</span><b>${scoreTotal(game.homeScores)}</b></td>
          <td><span class="team-name">${escapeHtml(game.homeTeam)}</span></td>
          <td><span class="pa-count">${escapeHtml(game.paCount)} <small>PA</small></span></td>
          <td><a class="detail-button" href="/game/${encodeURIComponent(game.id)}" aria-label="查看 ${escapeHtml(game.awayTeam)} 對 ${escapeHtml(game.homeTeam)} 詳情">查看 <span>→</span></a></td>
        </tr>`).join('');
    }
    const pages = Math.ceil(data.total / data.limit);
    pagination.innerHTML = pages > 1
      ? `<button ${currentPage <= 1 ? 'disabled' : ''} data-page="${currentPage - 1}">← 上一頁</button><span>第 ${currentPage} / ${pages} 頁</span><button ${currentPage >= pages ? 'disabled' : ''} data-page="${currentPage + 1}">下一頁 →</button>`
      : '';
    pagination.querySelectorAll('[data-page]').forEach((button) => button.addEventListener('click', () => {
      currentPage = Number(button.dataset.page);
      loadGames();
    }));
  } catch (error) {
    gameList.innerHTML = `<tr><td colspan="6" class="empty-state error-text">${escapeHtml(error.message)}</td></tr>`;
    resultCount.textContent = '';
  }
}

function renderRows(title, rows, columns) {
  const heading = `<div class="data-heading"><h3>${escapeHtml(title)}</h3><span>${rows.length} 筆</span></div>`;
  if (!rows.length) return `${heading}<p class="table-empty">尚無資料</p>`;
  const headers = columns.map((column) => `<th>${escapeHtml(column)}</th>`).join('');
  const body = rows.map((row) => `<tr>${columns.map((column) => `<td>${escapeHtml(typeof row[column] === 'object' && row[column] !== null ? JSON.stringify(row[column]) : row[column] ?? '—')}</td>`).join('')}</tr>`).join('');
  return `${heading}<div class="detail-table-wrap"><table class="detail-table"><thead><tr>${headers}</tr></thead><tbody>${body}</tbody></table></div>`;
}

async function showGame(id) {
  dialog.showModal();
  document.querySelector('#dialog-content').innerHTML = '<p class="muted">載入中…</p>';
  try {
    const response = await fetch(`/api/games/${encodeURIComponent(id)}`);
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || '載入比賽詳情失敗');
    document.querySelector('#dialog-title').textContent = `${data.game.awayTeam} ${scoreTotal(data.game.awayScores)} : ${scoreTotal(data.game.homeScores)} ${data.game.homeTeam}`;
    const sections = [
      renderRows('打席紀錄 · PA', data.pa, ['paSeq', 'inning', 'batterName', 'pitcherName', 'results', 'RBI', 'awayScores', 'homeScores', 'endAwayScores', 'endHomeScores']),
      renderRows('打者成績', data.gameBatterBox, ['side', 'boxSeq', 'playerName', 'pa', 'ab', 'h', 'r', 'rbi', 'bb', 'so', 'hr']),
      renderRows('投手成績', data.gamePitcherBox, ['side', 'boxSeq', 'playerName', 'outs', 'np', 'h', 'r', 'er', 'so', 'decision']),
      renderRows('投球 / 比賽事件', data.Event, ['paId', 'eventSeq', 'type', 'pitchCode', 'pitchType', 'velocity', 'batterName', 'pitcherName', 'runners']),
      renderRows('跑壘紀錄', data.Runner, ['eventId', 'runnerSeq', 'type', 'runnerName', 'isOut', 'scored', 'isRBI', 'isER'])
    ];
    document.querySelector('#dialog-content').innerHTML = sections.join('');
  } catch (error) {
    document.querySelector('#dialog-content').innerHTML = `<p class="error-text">${escapeHtml(error.message)}</p>`;
  }
}

searchInput.addEventListener('input', () => {
  window.clearTimeout(searchTimer);
  searchTimer = window.setTimeout(() => { currentPage = 1; loadGames(); }, 250);
});
searchInput.addEventListener('change', () => {
  window.clearTimeout(searchTimer);
  currentPage = 1;
  loadGames();
});
sortInput.addEventListener('change', () => { currentPage = 1; loadGames(); });
document.querySelector('#close-dialog').addEventListener('click', () => dialog.close());
dialog.addEventListener('click', (event) => {
  if (event.target === dialog) dialog.close();
});
setupAdminLink();
loadGames();
