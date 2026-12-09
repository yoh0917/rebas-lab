const { insertColumns, jsonColumnsByTable } = require('./validate');

async function insertRow(client, table, columns, row) {
    const presentColumns = columns.filter((column) => row[column] !== undefined);
    if (!presentColumns.length) throw new Error(`${table} 資料列沒有可匯入欄位`);
    const values = presentColumns.map((column) => row[column]);
    const placeholders = values.map((_, index) => `$${index + 1}${jsonColumnsByTable[table].has(presentColumns[index]) ? '::jsonb' : ''}`);
    const result = await client.query(
        `INSERT INTO "${table}" (${presentColumns.map((column) => `"${column}"`).join(', ')})
         VALUES (${placeholders.join(', ')}) RETURNING "id"`,
        values.map((value, index) => jsonColumnsByTable[table].has(presentColumns[index]) && value !== null ? JSON.stringify(value) : value)
    );
    return result.rows[0].id;
}

async function importGame(client, bundle) {
    const columns = insertColumns.game;
    const values = columns.map((column) => {
        if (bundle.game[column] !== undefined) return bundle.game[column];
        return ['awayScores', 'homeScores'].includes(column) ? [] : null;
    });
    const updates = columns.filter((column) => !['seasonId', 'seq'].includes(column));
    const insertResult = await client.query(
        `INSERT INTO "game" (${columns.map((column) => `"${column}"`).join(', ')})
         VALUES (${columns.map((column, index) => `$${index + 1}${jsonColumnsByTable.game.has(column) ? '::jsonb' : ''}`).join(', ')})
         ON CONFLICT ("seasonId", "seq") DO UPDATE SET ${updates.map((column) => `"${column}" = EXCLUDED."${column}"`).join(', ')}
         RETURNING "id"`,
        values.map((value, index) => jsonColumnsByTable.game.has(columns[index]) && value !== null ? JSON.stringify(value) : value)
    );
    const gameId = insertResult.rows[0].id;

    await client.query('DELETE FROM "pa" WHERE "gameId" = $1', [String(gameId)]);
    await client.query('DELETE FROM "gameBatterBox" WHERE "gameId" = $1', [gameId]);
    await client.query('DELETE FROM "gamePitcherBox" WHERE "gameId" = $1', [gameId]);

    const sourcePaIds = new Map();
    const sourceEventIds = new Map();
    const counts = { game: 1, pa: 0, gameBatterBox: 0, gamePitcherBox: 0, Event: 0, Runner: 0 };

    for (const row of bundle.pa) {
        const insertedId = await insertRow(
            client,
            'pa',
            ['gameId', ...insertColumns.pa],
            { ...row, gameId: String(gameId) }
        );
        if (row.id !== undefined) sourcePaIds.set(String(row.id), insertedId);
        counts.pa += 1;
    }

    for (const table of ['gameBatterBox', 'gamePitcherBox']) {
        for (const row of bundle[table]) {
            await insertRow(
                client,
                table,
                ['gameId', ...insertColumns[table]],
                { ...row, gameId }
            );
            counts[table] += 1;
        }
    }

    for (const row of bundle.Event) {
        const paId = sourcePaIds.get(String(row.paId));
        if (!paId) throw new Error(`Event.paId ${row.paId} 找不到匯入後的打席`);
        const eventId = await insertRow(
            client,
            'Event',
            ['paId', ...insertColumns.Event],
            { ...row, paId }
        );
        if (row.id !== undefined) sourceEventIds.set(String(row.id), eventId);
        counts.Event += 1;
    }

    for (const row of bundle.Runner) {
        const eventId = sourceEventIds.get(String(row.eventId));
        if (!eventId) throw new Error(`Runner.eventId ${row.eventId} 找不到匯入後的事件`);
        await insertRow(
            client,
            'Runner',
            ['eventId', ...insertColumns.Runner],
            { ...row, eventId }
        );
        counts.Runner += 1;
    }

    return { gameId, counts };
}

module.exports = { importGame };
