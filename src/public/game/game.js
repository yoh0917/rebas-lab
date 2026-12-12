function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
}

function scoreTotal(scores) {
  if (!Array.isArray(scores)) return '—';
  return scores.reduce((sum, score) => sum + (Number(score) || 0), 0);
}

function formatPitchingInnings(outs) {
  const value = Number(outs);
  if (!Number.isFinite(value) || value <= 0) return '0';
  const whole = Math.floor(value / 3);
  const remainder = value % 3;
  if (remainder === 0) return String(whole);
  return whole > 0 ? `${whole} ${remainder}/3` : `${remainder}/3`;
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

function renderTable(headers, rows) {
  if (!rows.length) return '<p class="table-empty">尚無資料</p>';
  return `
    <table class="detail-page-table">
      <thead><tr>${headers.map((header) => `<th${header.className ? ` class="${escapeHtml(header.className)}"` : ''}>${escapeHtml(header.label)}</th>`).join('')}</tr></thead>
      <tbody>${rows.map((row) => `
        <tr>${headers.map((header) => {
          const value = String(row[header.key] ?? '—');
          const cell = header.key === 'batterName'
            ? escapeHtml(value)
              .replace(/\([^)]*\)/g, (symbol) => `<i>${symbol}</i>`)
              .replace(/,(DH|[A-Z]{1,3}(?:,[A-Z]{1,3})*)$/, (suffix) => `<i>${suffix}</i>`)
            : escapeHtml(value).replace(/\n/g, '<br>');
          return `<td${header.className ? ` class="${escapeHtml(header.className)}"` : ''}>${cell}</td>`;
        }).join('')}</tr>
      `).join('')}</tbody>
    </table>`;
}

async function loadGame() {
  const id = window.location.pathname.split('/').pop();
  try {
    const response = await fetch(`/api/games/${encodeURIComponent(id)}`);
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || '載入比賽詳情失敗');

    const game = data.game;
    const awayScore = scoreTotal(game.awayScores);
    const homeScore = scoreTotal(game.homeScores);
    document.title = `${game.awayTeam} vs ${game.homeTeam} — Baseball-lab`;
    document.querySelector('#game-header').innerHTML = `
      <div>
        <p class="eyebrow">${escapeHtml(game.season)} · 第 ${escapeHtml(game.seq)} 場</p>
        <h1>${escapeHtml(game.awayTeam)} <span>${awayScore}</span> <i>:</i> <span>${homeScore}</span> ${escapeHtml(game.homeTeam)}</h1>
        <p class="muted">${escapeHtml(formatLocalDate(game.gameDate || game.date))} · ${escapeHtml(game.stadium || '場地未提供')}</p>
      </div>`;

    const awayScores = Array.isArray(game.awayScores) ? game.awayScores : [];
    const homeScores = Array.isArray(game.homeScores) ? game.homeScores : [];
    const inningCount = Math.max(awayScores.length, homeScores.length);
    const batterTotalsBySide = {
      AWAY: data.gameBatterBox.filter((row) => row.side === 'AWAY'),
      HOME: data.gameBatterBox.filter((row) => row.side === 'HOME')
    };
    const sumBatterStat = (side, key) => batterTotalsBySide[side].reduce((sum, row) => sum + (Number(row[key]) || 0), 0);
    const paErrorTotals = {
      AWAY: data.pa.filter((pa) => pa.side === 'AWAY' && (pa.results === 'E' || pa.results === 'SH_E')).length,
      HOME: data.pa.filter((pa) => pa.side === 'HOME' && (pa.results === 'E' || pa.results === 'SH_E')).length
    };
    const inningHeaders = [
      { key: 'team', label: '球隊' },
      ...Array.from({ length: inningCount }, (_, index) => ({
        key: `inning${index + 1}`,
        label: String(index + 1)
      })),
      { key: 'runs', label: 'R', className: 'rhe-separator' },
      { key: 'hits', label: 'H' },
      { key: 'errors', label: 'E' }
    ];
    document.querySelector('#inning-score').innerHTML = renderTable(inningHeaders, [
      {
        team: game.awayTeam,
        ...Object.fromEntries(awayScores.map((score, index) => [`inning${index + 1}`, score])),
        runs: awayScore,
        hits: sumBatterStat('AWAY', 'h'),
        errors: paErrorTotals.HOME
      },
      {
        team: game.homeTeam,
        ...Object.fromEntries(homeScores.map((score, index) => [`inning${index + 1}`, score])),
        runs: homeScore,
        hits: sumBatterStat('HOME', 'h'),
        errors: paErrorTotals.AWAY
      }
    ]);

    const paBySide = {
      AWAY: data.pa.filter((pa) => pa.side === 'AWAY'),
      HOME: data.pa.filter((pa) => pa.side === 'HOME')
    };
    const batterBoxBySide = {
      AWAY: data.gameBatterBox.filter((row) => row.side === 'AWAY'),
      HOME: data.gameBatterBox.filter((row) => row.side === 'HOME')
    };
    const batterNamesBySide = {
      AWAY: new Set(data.gameBatterBox.filter((row) => row.side === 'AWAY').map((row) => row.playerName)),
      HOME: new Set(data.gameBatterBox.filter((row) => row.side === 'HOME').map((row) => row.playerName))
    };
    let activeSide = 'AWAY';

    const positionLabels = ['P', 'C', '1B', '2B', 'SS', '3B', 'LF', 'CF', 'RF'];
    function buildPositionMap(side) {
      const positionMap = new Map();
      const defensiveRows = paBySide[side === 'AWAY' ? 'HOME' : 'AWAY'] || [];

      for (const pa of defensiveRows) {
        const lineups = [pa.fielderNames];
        for (const event of data.Event.filter((item) => item.paId === pa.id && Array.isArray(item.fielderNames))) {
          lineups.push(event.fielderNames);
        }
        for (const lineup of lineups) {
          if (!Array.isArray(lineup)) continue;
          lineup.forEach((name, index) => {
            if (!name) return;
            const positions = positionMap.has(name) ? positionMap.get(name) : [];
            const position = positionLabels[index];
            if (position && !positions.includes(position)) positions.push(position);
            positionMap.set(name, positions);
          });
        }
      }
      return positionMap;
    }

    const positionBySide = {
      AWAY: buildPositionMap('AWAY'),
      HOME: buildPositionMap('HOME')
    };

    function getDefensivePosition(side, name, replacementInning) {
      if (!name) return '';
      const opponentSide = side === 'AWAY' ? 'HOME' : 'AWAY';
      const opponentRows = paBySide[opponentSide] || [];
      const positions = new Set();

      for (const pa of opponentRows) {
        if (replacementInning !== undefined && Number(pa.inning) < Number(replacementInning) + 1) continue;
        const lineups = [pa.fielderNames];
        for (const event of data.Event.filter((item) => item.paId === pa.id && Array.isArray(item.fielderNames))) {
          lineups.push(event.fielderNames);
        }
        for (const lineup of lineups) {
          if (!Array.isArray(lineup)) continue;
          lineup.forEach((lineupName, index) => {
            if (lineupName === name) positions.add(positionLabels[index]);
          });
        }
      }

      return [...positions].join(',');
    }

    function renderPlateAppearances(side) {
      const rows = paBySide[side] || [];
      const innings = Array.from({ length: inningCount }, (_, index) => index + 1);
      const paHeaders = [
        { key: 'battingOrder', label: '打序' },
        { key: 'batterName', label: '打者' },
        ...innings.map((inning) => ({ key: `inning${inning}`, label: String(inning) }))
      ];
      const paRows = Array.from({ length: 9 }, (_, index) => {
        const order = index + 1;
        const orderRows = rows.filter((pa) => Number(pa.paOrder) === order);
        const subEvents = data.Event.filter((event) => {
          if (event.type !== 'SUB') return false;
          const pa = data.pa.find((item) => item.id === event.paId);
          return pa && pa.side === side && Number(pa.paOrder) === order;
        });
        const subRunnerNames = new Set();
        const subBatterNames = new Set();
        const replacementInningByName = new Map();
        for (const event of subEvents) {
          const pa = data.pa.find((item) => item.id === event.paId);
          const inning = Number(pa?.inning);
          if (event.batterName) {
            subBatterNames.add(event.batterName);
            if (Number.isFinite(inning) && !replacementInningByName.has(event.batterName)) {
              replacementInningByName.set(event.batterName, inning);
            }
          }
          for (const runner of event.runners || []) {
            if (runner?.runnerName) {
              subRunnerNames.add(runner.runnerName);
              if (Number.isFinite(inning) && !replacementInningByName.has(runner.runnerName)) {
                replacementInningByName.set(runner.runnerName, inning);
              }
            }
          }
          for (const runner of data.Runner.filter((runner) => runner.eventId === event.id)) {
            if (runner.runnerName) {
              subRunnerNames.add(runner.runnerName);
              if (Number.isFinite(inning) && !replacementInningByName.has(runner.runnerName)) {
                replacementInningByName.set(runner.runnerName, inning);
              }
            }
          }
        }

        const boxRows = batterBoxBySide[side]
          .filter((row) => Number(row.order) === order)
          .sort((a, b) => Number(a.order) - Number(b.order));
        const entries = [];

        if (boxRows.length) {
          const starterName = boxRows[0].playerName;
          entries.push({
            name: starterName,
            role: '先發',
            replacementInning: undefined,
            pas: orderRows.filter((pa) => pa.batterName === starterName && pa.isPH !== true)
          });

          for (const boxRow of boxRows.slice(1)) {
            const name = boxRow.playerName;
            if (!name) continue;
            const replacementPas = orderRows.filter((pa) => pa.batterName === name);
            let role = '換人';
            if (replacementPas.some((pa) => pa.isPH === true) || subBatterNames.has(name)) role = '代打';
            if (subRunnerNames.has(name)) role = '代跑';
            entries.push({
              name,
              role,
              replacementInning: replacementInningByName.get(name),
              pas: replacementPas
            });
          }
        } else {
          const starter = orderRows
            .filter((pa) => pa.isPH !== true)
            .sort((a, b) => Number(a.inning) - Number(b.inning) || Number(a.paSeq) - Number(b.paSeq))[0];
          if (starter) {
            entries.push({
              name: starter.batterName,
              role: '先發',
              pas: orderRows.filter((pa) => pa.batterName === starter.batterName)
            });
          }
        }

        if (!entries.length) {
          return { battingOrder: `${order}`, batterName: '—' };
        }

        return entries.map((entry) => {
          const positions = positionBySide[side].get(entry.name) || [];
          let suffix = '';
          if (entry.role === '先發') {
            suffix = positions.length ? `,${positions.join(',')}` : ',DH';
          } else if (entry.role === '代打') {
            suffix = ' (PH)';
          } else if (entry.role === '代跑') {
            const defensivePosition = getDefensivePosition(side, entry.name, entry.replacementInning);
            const positionSuffix = defensivePosition
              ? defensivePosition.split(',').map((position) => `(${position})`).join('')
              : '';
            suffix = ` (PR)${positionSuffix}`;
          } else if (entry.role === '換人') {
            const defensivePosition = getDefensivePosition(side, entry.name, entry.replacementInning);
            suffix = defensivePosition
              ? defensivePosition.split(',').map((position) => `(${position})`).join('')
              : '';
          }
          const row = { battingOrder: entry.role === '先發' ? `${order}` : '', batterName: `${entry.name}${suffix}` };
          for (const inning of innings) {
            const inningRows = entry.pas.filter((pa) => Number(pa.inning) === inning);
            row[`inning${inning}`] = inningRows.map((pa) => `${pa.results || '—'}${pa.RBI ? ` · ${pa.RBI} RBI` : ''}`).join(' / ');
          }
          return row;
        });
      }).flat();
      document.querySelector('#pa-list').innerHTML = renderTable(paHeaders, paRows);
    }

    const tabs = [
      { side: 'AWAY', label: game.awayTeam },
      { side: 'HOME', label: game.homeTeam }
    ];
    document.querySelector('#pa-tabs').innerHTML = tabs.map((tab) => `
      <button type="button" class="team-tab${tab.side === activeSide ? ' active' : ''}"
        role="tab" aria-selected="${tab.side === activeSide}" data-side="${tab.side}">
        ${escapeHtml(tab.label)}
      </button>
    `).join('');
    document.querySelectorAll('#pa-tabs [data-side]').forEach((tab) => {
      tab.addEventListener('click', () => {
        activeSide = tab.dataset.side;
        document.querySelectorAll('#pa-tabs [data-side]').forEach((item) => {
          const selected = item.dataset.side === activeSide;
          item.classList.toggle('active', selected);
          item.setAttribute('aria-selected', String(selected));
        });
        renderPlateAppearances(activeSide);
        renderPitchers(activeSide);
      });
    });
    renderPlateAppearances(activeSide);

    const pitchersBySide = {
      AWAY: data.gamePitcherBox.filter((pitcher) => pitcher.side === 'AWAY'),
      HOME: data.gamePitcherBox.filter((pitcher) => pitcher.side === 'HOME')
    };
    function renderPitchers(side) {
      const pitchers = pitchersBySide[side] || [];
      document.querySelector('#pitcher-list').innerHTML = renderTable([
        { key: 'order', label: '登板' },
        { key: 'playerName', label: '投手' },
        { key: 'outs', label: '投球局' },
        { key: 'np', label: '用球數' },
        { key: 'h', label: '被安打' },
        { key: 'hr', label: '被全壘打' },
        { key: 'bb', label: '四壞' },
        { key: 'so', label: '三振' },
        { key: 'r', label: '失分' },
        { key: 'er', label: '自責分' }
        // { key: 'decision', label: '決勝' }
      ], pitchers.map((pitcher) => ({
        ...pitcher,
        outs: formatPitchingInnings(pitcher.outs)
      })));
    }

    renderPitchers(activeSide);
  } catch (error) {
    document.querySelector('#game-header').innerHTML = `<p class="error-text">${escapeHtml(error.message)}</p>`;
  }
}

loadGame();
