const { normalizeRawGame } = require('./validate');

async function insertRow(client, table, columns, row) {
    const present = columns.filter((column) => row[column] !== undefined);
    if (!present.length) throw new Error(`${table} 資料列沒有可匯入欄位`);
    const jsonTables = { pa: new Set(['fielderNames', 'pitchCodes']), gameBatterBox: new Set(['extraStats']), gamePitcherBox: new Set(['extraStats']), event: new Set(['fielderNames', 'runners']) };
    const jsonColumns = jsonTables[table] || new Set();
    const placeholders = present.map((column, index) => `$${index + 1}${jsonColumns.has(column) ? '::jsonb' : ''}`);
    const values = present.map((column) => jsonColumns.has(column) && row[column] !== null ? JSON.stringify(row[column]) : row[column]);
    const sql = `INSERT INTO "${table}" (${present.map((column) => `"${column}"`).join(', ')}) VALUES (${placeholders.join(', ')}) RETURNING "id"`;
    const result = await client.query(sql, values);
    return result.rows[0].id;
}

async function importGame(client, input) {
    const bundle = Array.isArray(input.pa) || Array.isArray(input.Event) || input.game
        ? {
            game: input.game || {},
            pa: input.pa || [],
            gameBatterBox: input.gameBatterBox || [],
            gamePitcherBox: input.gamePitcherBox || [],
            Event: input.Event || [],
            Runner: input.Runner || []
        }
        : normalizeRawGame(input);

    const game = bundle.game;
    const gameColumns = ['seasonId', 'season', 'seq', 'date', 'stadium', 'awayTeamId', 'awayTeam', 'awayScores', 'homeTeamId', 'homeTeam', 'homeScores'];
    const gameValues = gameColumns.map((column) => {
        if (column === 'awayScores' || column === 'homeScores') return JSON.stringify(game[column] || []);
        return game[column] ?? null;
    });
    const gameResult = await client.query(
        `INSERT INTO "game" ("seasonId","season","seq","date","stadium","awayTeamId","awayTeam","awayScores","homeTeamId","homeTeam","homeScores")
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9,$10,$11::jsonb)
         ON CONFLICT ("seasonId","seq") DO UPDATE SET
           "season"=EXCLUDED."season","date"=EXCLUDED."date","stadium"=EXCLUDED."stadium",
           "awayTeamId"=EXCLUDED."awayTeamId","awayTeam"=EXCLUDED."awayTeam","awayScores"=EXCLUDED."awayScores",
           "homeTeamId"=EXCLUDED."homeTeamId","homeTeam"=EXCLUDED."homeTeam","homeScores"=EXCLUDED."homeScores"
         RETURNING "id"`,
        gameValues
    );
    const gameId = gameResult.rows[0].id;

    await client.query(
        `DELETE FROM "runner" r
         USING "event" e, "pa" p
         WHERE r."eventId" = e."id"
           AND e."paId" = p."id"
           AND p."gameId" = $1`,
        [String(gameId)]
    );
    await client.query(
        `DELETE FROM "event" e
         USING "pa" p
         WHERE e."paId" = p."id"
           AND p."gameId" = $1`,
        [String(gameId)]
    );
    await client.query('DELETE FROM "pa" WHERE "gameId" = $1', [String(gameId)]);
    await client.query('DELETE FROM "gameBatterBox" WHERE "gameId" = $1', [gameId]);
    await client.query('DELETE FROM "gamePitcherBox" WHERE "gameId" = $1', [gameId]);

    const counts = { game: 1, pa: 0, gameBatterBox: 0, gamePitcherBox: 0, Event: 0, Runner: 0 };
    for (const [table, columns] of [
        ['gameBatterBox', ['gameId', 'side', 'order', 'playerName', 'pa', 'ab', 'r', 'h', 'rbi', 'bb', 'so', 'hr', 'sb', 'extraStats']],
        ['gamePitcherBox', ['gameId', 'side', 'order', 'playerName', 'outs', 'np', 'h', 'hr', 'bb', 'so', 'r', 'er', 'decision', 'extraStats']]
    ]) {
        for (const row of bundle[table]) {
            await insertRow(client, table, columns, { ...row, gameId });
            counts[table]++;
        }
    }
    for (const side of ['HOME', 'AWAY']) {
        const pas = bundle.pa.filter(p => side == p.side);
        for (const pa of pas) {
            const paId = await insertRow(client, 'pa', [
                'gameId', 'side', 'paSeq', 'inning', 'scored', 'batterName', 'batterHand', 'pitcherName', 'pitcherHand',
                'catcherName', 'fielderNames', 'paRound', 'paOrder', 'isPH', 'awayScores', 'homeScores', 'strikes', 'balls',
                'outs', 'bases', 'homeWE', 'RE', 'pitchCodes', 'results', 'RBI', 'locationCode', 'trajectory', 'hardness',
                'endAwayScores', 'endHomeScores', 'endOuts', 'endBases', 'WPA', 'RE24'
            ], { ...pa, gameId: String(gameId) });
            counts.pa++;
            const events = bundle.Event.filter(e => side == e.side && pa.paSeq == e.paSeq);
            for (const event of events) {
                const eventId = await insertRow(client, 'event', [
                    'side', 'paId', 'eventSeq', 'type', 'inPlay', 'isStrike', 'isBall', 'pitcherName', 'catcherName', 'batterName',
                    'pitchCode', 'pitchType', 'velocity', 'coordX', 'coordY', 'fielderNames'
                ], { ...event, paId: paId });

                const runners = bundle.Runner.filter(r => side == r.side && pa.paSeq == r.paSeq && event.eventSeq == r.eventSeq);
                for (const runner of runners) {
                    await insertRow(client, 'runner', [
                        'side', 'paId', 'eventId', 'runnerSeq', 'type', 'runnerName', 'isOut', 'scored', 'isRBI', 'isER', 'erPitcherName'
                    ], { ...runner, paId: paId, eventId: eventId });
                    counts.Runner++;
                }
                counts.Event++;
            }
        }
    }
    return { gameId, counts };
}



module.exports = { importGame };
