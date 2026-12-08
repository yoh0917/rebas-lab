const gameList = document.querySelector('#games');
const searchInput = document.querySelector('#search');
const sortInput = document.querySelector('#sort');
const resultCount = document.querySelector('#result-count');
const pagination = document.querySelector('#pagination');
const dialog = document.querySelector('#game-dialog');
const adminLink = document.querySelector('#admin-link');
let currentPage = 1;
let searchTimer;

async function setupAdminLink() {
  let authenticated = false;
  const label = document.querySelector('#admin-link-label');
  const icon = document.querySelector('#admin-link-icon');

  adminLink.addEventListener('click', async (event) => {
    if (!authenticated) return;
    event.preventDefault();
    try {
      const response = await fetch('/api/logout', { method: 'POST' });
      if (!response.ok) throw new Error('使用者登出失敗，請稍後再試。');
      authenticated = false;
      adminLink.href = '/admin';
      label.textContent = '使用者登入';
      icon.hidden = false;
    } catch (error) {
      window.alert(error.message);
    }
  });

  try {
    const response = await fetch('/api/auth');
    if (!response.ok) throw new Error('無法確認使用者登入狀態。');
    const auth = await response.json();
    authenticated = auth.authenticated === true;
    if (authenticated) {
      adminLink.href = '#logout';
      label.textContent = '使用者登出';
      icon.hidden = true;
    }
  } catch (error) {
    console.error(error);
  }
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
}

function scoreTotal(scores) {
  if (!Array.isArray(scores)) return '—';
  return scores.reduce((sum, score) => sum + (Number(score) || 0), 0);
}

async function loadGames() {
  const [sort, order] = sortInput.value.split('-');
  const params = new URLSearchParams({ page: currentPage, limit: 15, q: searchInput.value.trim(), sort, order });
  gameList.innerHTML = '<tr><td colspan="6" class="empty-state">正在載入比賽資料…</td></tr>';
  try {
    const response = await fetch(`/api/games?${params}`);
    if (!response.ok) throw new Error('無法載入比賽資料，請稍後再試。');
    const data = await response.json();
    resultCount.textContent = `共 ${data.total} 場比賽`;
    if (!data.games.length) {
      gameList.innerHTML = '<tr><td colspan="6" class="empty-state">找不到符合條件的比賽。</td></tr>';
    } else {
      gameList.innerHTML = data.games.map((game) => `
        <tr>
          <td><span class="game-date">${escapeHtml(game.gameDate)}</span><span class="game-season">${escapeHtml(game.season)} · 第 ${escapeHtml(game.seq)} 場</span></td>
          <td><span class="team-name">${escapeHtml(game.awayTeam)}</span><span class="team-id">${escapeHtml(game.seasonId)}</span></td>
          <td class="score-cell"><b>${scoreTotal(game.awayScores)}</b><span>:</span><b>${scoreTotal(game.homeScores)}</b></td>
          <td><span class="team-name">${escapeHtml(game.homeTeam)}</span><span class="team-id">主場</span></td>
          <td><span class="pa-count">${escapeHtml(game.paCount)} <small>PA</small></span><span class="game-season">${escapeHtml(game.stadium || '場地未提供')}</span></td>
          <td><button class="detail-button" data-game-id="${escapeHtml(game.id)}" aria-label="查看 ${escapeHtml(game.awayTeam)} 對 ${escapeHtml(game.homeTeam)} 詳情">查看 <span>→</span></button></td>
        </tr>`).join('');
      gameList.querySelectorAll('[data-game-id]').forEach((button) => button.addEventListener('click', () => showGame(button.dataset.gameId)));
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
sortInput.addEventListener('change', () => { currentPage = 1; loadGames(); });
document.querySelector('#close-dialog').addEventListener('click', () => dialog.close());
dialog.addEventListener('click', (event) => {
  if (event.target === dialog) dialog.close();
});
setupAdminLink();
loadGames();
