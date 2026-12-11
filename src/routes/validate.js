const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

function isValidDate(value) {
    if (typeof value !== 'string') return false;
    // const date = value.match(/^(\d{4}-\d{2}-\d{2})(?:[ T].*)?$/);
    const date = value.match(/^(\d{4}-\d{2}-\d{2} \d{2}:\d{2})(?::\d{2}(?:\.\d+)?)?$/);
    if (!date) return false;
    return true;
    // const parsed = new Date(`${date[1]}T00:00:00Z`);
    // return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date[1];
}

function toSafeInteger(value) {
    if (typeof value === 'number' && Number.isSafeInteger(value)) return value;
    if (typeof value === 'string' && /^-?\d+$/.test(value.trim())) {
        const parsed = Number(value);
        if (Number.isSafeInteger(parsed)) return parsed;
    }
    return undefined;
}

function normalizeDecimal(value) {
    if (value === null || value === undefined || value === '') return null;
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : undefined;
}

function normalizeRawGame(game) {
    const gameId = game.gameId;
    const date = game.date;
    // const normalizedDate = typeof date === 'string' ? date.match(/^(\d{4}-\d{2}-\d{2})/)?.[1] : undefined;
    const pa = [];
    const batterBox = [];
    const pitcherBox = [];
    const events = [];
    const runners = [];

    for (const side of ['away', 'home']) {
        const sideUpper = side.toUpperCase();
        for (const [index, row] of (game[`${side}BatterBox`] || []).entries()) {
            const extra = {};
            for (const [key, value] of Object.entries(row)) {
                if (!['order', 'playerId', 'playerNumber', 'playerName', 'PA', 'AB', 'R', 'H', 'RBI', 'BB', 'SO', 'HR', 'SB'].includes(key)) extra[key] = value;
            }
            batterBox.push({
                gameId: gameId,
                side: sideUpper,
                order: toSafeInteger(row.order) ?? index + 1,
                playerName: row.playerName,
                pa: toSafeInteger(row.PA) ?? 0,
                ab: toSafeInteger(row.AB) ?? 0,
                r: toSafeInteger(row.R) ?? 0,
                h: toSafeInteger(row.H) ?? 0,
                rbi: toSafeInteger(row.RBI) ?? 0,
                bb: toSafeInteger(row.BB) ?? 0,
                so: toSafeInteger(row.SO) ?? 0,
                hr: toSafeInteger(row.HR) ?? 0,
                sb: toSafeInteger(row.SB) ?? 0,
                extraStats: extra
            });
        }

        for (const [index, row] of (game[`${side}PitcherBox`] || []).entries()) {
            const extra = {};
            for (const [key, value] of Object.entries(row)) {
                if (!['order', 'playerId', 'playerNumber', 'playerName', 'IPOuts', 'NP', 'H', 'HR', 'BB', 'SO', 'R', 'ER', 'decision'].includes(key)) extra[key] = value;
            }
            pitcherBox.push({
                gameId: gameId,
                side: sideUpper,
                order: toSafeInteger(row.order) ?? index + 1,
                playerName: row.playerName,
                outs: toSafeInteger(row.IPOuts) ?? 0,
                np: toSafeInteger(row.NP) ?? 0,
                h: toSafeInteger(row.H) ?? 0,
                hr: toSafeInteger(row.HR) ?? 0,
                bb: toSafeInteger(row.BB) ?? 0,
                so: toSafeInteger(row.SO) ?? 0,
                r: toSafeInteger(row.R) ?? 0,
                er: toSafeInteger(row.ER) ?? 0,
                decision: row.decision,
                extraStats: extra
            });
        }

        for (const [index, row] of (game[`${side}PAList`] || []).entries()) {
            const paSeq = index + 1;
            pa.push({
                // id: sourceId,
                gameId: gameId,
                paSeq: paSeq,
                side: sideUpper,
                inning: toSafeInteger(row.inning),
                scored: row.scored,
                batterName: row.batterName,
                batterHand: row.batterHand,
                pitcherName: row.pitcherName,
                pitcherHand: row.pitcherHand,
                catcherName: row.catcherName,
                fielderNames: row.fielderNames,
                paRound: toSafeInteger(row.paRound),
                paOrder: toSafeInteger(row.paOrder),
                isPH: row.isPH,
                awayScores: toSafeInteger(row.awayScores),
                homeScores: toSafeInteger(row.homeScores),
                strikes: toSafeInteger(row.strikes),
                balls: toSafeInteger(row.balls),
                outs: toSafeInteger(row.outs),
                bases: toSafeInteger(row.bases),
                homeWE: normalizeDecimal(row.homeWE),
                RE: normalizeDecimal(row.RE),
                pitchCodes: row.pitchCodes,
                results: row.result || null,
                RBI: toSafeInteger(row.RBI) ?? 0,
                locationCode: row.locationCode,
                trajectory: row.trajectory || null,
                hardness: row.hardness || null,
                endAwayScores: toSafeInteger(row.endAwayScores),
                endHomeScores: toSafeInteger(row.endHomeScores),
                endOuts: toSafeInteger(row.endOuts),
                endBases: toSafeInteger(row.endBases),
                WPA: normalizeDecimal(row.WPA),
                RE24: normalizeDecimal(row.RE24)
            });

            for (const [index, event] of (row.events || []).entries()) {
                const eventSeq = index + 1;
                events.push({
                    // id: eventId,
                    paSeq: paSeq,
                    side: sideUpper,
                    eventSeq: eventSeq,
                    type: event.type,
                    inPlay: event.inPlay,
                    isStrike: event.isStrike,
                    isBall: event.isBall,
                    pitcherName: event.pitcherName,
                    catcherName: event.catcherName,
                    batterName: event.batterName,
                    pitchCode: event.pitchCode,
                    pitchType: event.pitchType,
                    velocity: event.velocity,
                    coordX: event.coordX,
                    coordY: event.coordY,
                    fielderNames: event.fielderNames,
                    // runners: event.runners || []
                });
                for (const [index, runner] of (event.runners || []).entries()) {
                    const runnerSeq = index + 1;
                    runners.push({
                        // eventId,
                        paSeq: paSeq,
                        eventSeq: eventSeq,
                        side: sideUpper,
                        runnerSeq: runnerSeq,
                        type: runner.type,
                        runnerName: runner.runnerName,
                        isOut: runner.isOut,
                        scored: runner.scored,
                        isRBI: runner.isRBI,
                        isER: runner.isER,
                        erPitcherName: runner.ERPitcherName
                    });
                }
            }
        }
    }

    return {
        game: {
            seasonId: game.seasonId,
            season: game.season,
            seq: toSafeInteger(game.seq),
            date: date,
            stadium: game.stadium,
            awayTeamId: game.awayTeamId,
            awayTeam: game.awayTeam,
            awayScores: game.awayScores || [],
            homeTeamId: game.homeTeamId,
            homeTeam: game.homeTeam,
            homeScores: game.homeScores || []
        },
        pa: pa,
        gameBatterBox: batterBox,
        gamePitcherBox: pitcherBox,
        Event: events,
        Runner: runners
    };
}

function validateImportBundle(input) {
    const errors = [];
    if (!isObject(input)) return ['匯入資料必須是物件'];

    let bundle;
    if (Array.isArray(input.pa) || Array.isArray(input.Event) || isObject(input.game)) {
        bundle = {
            game: input.game || {},
            pa: input.pa || [],
            gameBatterBox: input.gameBatterBox || [],
            gamePitcherBox: input.gamePitcherBox || [],
            Event: input.Event || [],
            Runner: input.Runner || []
        };
    } else {
        bundle = normalizeRawGame(input);
    }
    if (!bundle.game.date && bundle.game.gameDate) {
        bundle.game = { ...bundle.game, date: bundle.game.gameDate };
    }

    const requiredGame = [
        ['seasonId', '字串'], ['season', '字串'], ['seq', '整數'], ['date', 'YYYY-MM-DD 日期'],
        ['stadium', '字串'], ['awayTeamId', '字串'], ['awayTeam', '字串'], ['homeTeamId', '字串'], ['homeTeam', '字串']
    ];
    for (const [key] of requiredGame) {
        if (bundle.game[key] === undefined || bundle.game[key] === null) errors.push(`game.${key} 為必填欄位`);
    }
    if (bundle.game.date !== undefined && !isValidDate(bundle.game.date)) errors.push('game.date 必須是有效的 YYYY-MM-DD 日期');
    if (!Number.isSafeInteger(bundle.game.seq)) errors.push('game.seq 必須是安全範圍內的整數');
    if (!Number.isInteger(bundle.game.seq) || bundle.game.seq < -2147483648 || bundle.game.seq > 2147483647) {
        errors.push('game.seq 超出資料庫欄位可儲存範圍');
    }

    for (const [table, rows] of Object.entries({ pa: bundle.pa, gameBatterBox: bundle.gameBatterBox, gamePitcherBox: bundle.gamePitcherBox, Event: bundle.Event, Runner: bundle.Runner })) {
        if (!Array.isArray(rows)) errors.push(`${table} 必須是陣列`);
    }

    const paIds = new Set();
    for (const [index, row] of bundle.pa.entries()) {
        if (!isObject(row)) {
            errors.push(`pa[${index}] 必須是物件`);
            continue;
        }
        for (const key of ['batterName', 'pitcherName', 'inning', 'awayScores', 'homeScores', 'strikes', 'balls', 'outs', 'bases', 'endAwayScores', 'endHomeScores', 'endOuts', 'endBases']) {
            if (row[key] === undefined || row[key] === null) errors.push(`pa[${index}].${key} 為必填欄位`);
        }
        for (const key of ['inning', 'paRound', 'paOrder', 'awayScores', 'homeScores', 'strikes', 'balls', 'outs', 'bases', 'endAwayScores', 'endHomeScores', 'endOuts', 'endBases']) {
            if (row[key] !== undefined && row[key] !== null && !Number.isSafeInteger(row[key])) errors.push(`pa[${index}].${key} 必須是安全範圍內的整數`);
        }
        const sourcePaId = row.id ?? `${row.side}-${row.paSeq}`;
        if (sourcePaId !== undefined) paIds.add(String(sourcePaId));
    }

    // const eventIds = new Set();
    // for (const [index, row] of bundle.Event.entries()) {
    //     if (!isObject(row)) {
    //         errors.push(`Event[${index}] 必須是物件`);
    //         continue;
    //     }
    //     const sourcePaId = row.paId ?? `${row.side}-${row.paSeq}`;
    //     if (!paIds.has(String(sourcePaId))) errors.push(`Event[${index}].paId 找不到本次匯入的 pa.id`);
    //     const sourceEventId = row.id ?? `${sourcePaId}-event-${row.eventSeq}`;
    //     if (sourceEventId !== undefined) eventIds.add(String(sourceEventId));
    // }
    // for (const [index, row] of bundle.Runner.entries()) {
    //     if (isObject(row) && !eventIds.has(String(row.eventId))) errors.push(`Runner[${index}].eventId 找不到本次匯入的 events.id`);
    // }

    return errors;
}

const jsonColumnsByTable = {
    game: new Set(['awayScores', 'homeScores']),
    pa: new Set(['fielderNames', 'pitchCodes']),
    gameBatterBox: new Set(['extraStats']),
    gamePitcherBox: new Set(['extraStats']),
    Event: new Set(['fielderNames', 'runners']),
    Runner: new Set()
};

module.exports = { normalizeRawGame, validateImportBundle, jsonColumnsByTable };
