const crypto = require('node:crypto');
const express = require('express');

const sessionDuration = 8 * 60 * 60 * 1000;
const cookieName = 'rebas_admin';
const cookieSecure = process.env.NODE_ENV === 'production';

const importTables = {
    pa: {
        table: 'pa',
        columns: ['paSeq', 'inning', 'scored', 'batterName', 'batterHand', 'pitcherName', 'pitcherHand', 'catcherName', 'fielderNames', 'paRound', 'paOrder', 'isPH', 'awayScores', 'homeScores', 'strikes', 'balls', 'outs', 'bases', 'homeWE', 'RE', 'pitchCodes', 'results', 'RBI', 'locationCode', 'trajectory', 'hardness', 'endAwayScores', 'endHomeScores', 'endOuts', 'endBases', 'WPA', 'RE24'],
        parentColumn: 'gameId'
    },
    gameBatterBox: {
        table: 'gameBatterBox',
        columns: ['side', 'boxSeq', 'playerName', 'pa', 'ab', 'r', 'h', 'rbi', 'bb', 'so', 'hr', 'sb', 'extraStats'],
        parentColumn: 'gameId'
    },
    gamePitcherBox: {
        table: 'gamePitcherBox',
        columns: ['side', 'boxSeq', 'playerName', 'outs', 'np', 'h', 'hr', 'bb', 'so', 'r', 'er', 'decision', 'extraStats'],
        parentColumn: 'gameId'
    },
    Event: {
        table: 'Event',
        columns: ['eventSeq', 'type', 'inPlay', 'isStrike', 'isBall', 'pitcherName', 'catcherName', 'batterName', 'pitchCode', 'pitchType', 'velocity', 'coordX', 'coordY', 'fielderNames', 'runners'],
        parentColumn: 'paId'
    },
    Runner: {
        table: 'Runner',
        columns: ['runnerSeq', 'type', 'runnerName', 'isOut', 'scored', 'isRBI', 'isER', 'erPitcherName'],
        parentColumn: 'eventId'
    }
};

const gameColumns = ['seasonId', 'season', 'seq', 'gameDate', 'stadium', 'awayTeamId', 'awayTeam', 'awayScores', 'homeTeamId', 'homeTeam', 'homeScores'];
const gameRequired = ['seasonId', 'season', 'seq', 'gameDate', 'awayTeamId', 'awayTeam', 'homeTeamId', 'homeTeam'];
const jsonColumnsByTable = {
    game: new Set(['awayScores', 'homeScores']),
    pa: new Set(['fielderNames', 'pitchCodes']),
    gameBatterBox: new Set(['extraStats']),
    gamePitcherBox: new Set(['extraStats']),
    Event: new Set(['fielderNames', 'runners'])
};
const requiredRowColumns = {
    pa: ['paSeq', 'inning', 'batterName', 'pitcherName', 'awayScores', 'homeScores', 'strikes', 'balls', 'outs', 'bases', 'endAwayScores', 'endHomeScores', 'endOuts', 'endBases'],
    gameBatterBox: ['side', 'boxSeq', 'playerName'],
    gamePitcherBox: ['side', 'boxSeq', 'playerName'],
    Event: ['eventSeq', 'type', 'pitcherName', 'batterName'],
    Runner: ['runnerSeq', 'type', 'runnerName']
};
const integerColumns = new Set(['seq', 'paSeq', 'inning', 'paRound', 'paOrder', 'awayScores', 'homeScores', 'strikes', 'balls', 'outs', 'bases', 'RBI', 'endAwayScores', 'endHomeScores', 'endOuts', 'endBases', 'boxSeq', 'pa', 'ab', 'r', 'h', 'rbi', 'bb', 'so', 'hr', 'sb', 'np', 'er', 'eventSeq', 'runnerSeq']);
const tableNames = ['pa', 'gameBatterBox', 'gamePitcherBox', 'Event', 'Runner'];

function safeEqual(left, right) {
    const leftBuffer = Buffer.from(String(left));
    const rightBuffer = Buffer.from(String(right));
    return leftBuffer.length === rightBuffer.length && crypto.timingSafeEqual(leftBuffer, rightBuffer);
}

function signSession(value) {
    return crypto.createHmac('sha256', process.env.ADMIN_SESSION_SECRET).update(value).digest('hex');
}

function createSessionToken(username) {
    const payload = Buffer.from(JSON.stringify({ username, expires: Date.now() + sessionDuration })).toString('base64url');
    return `${payload}.${signSession(payload)}`;
}

function isAuthenticated(req) {
    if (!process.env.ADMIN_SESSION_SECRET) return false;
    const cookies = Object.fromEntries((req.headers.cookie || '').split(';').map((cookie) => {
        const separator = cookie.indexOf('=');
        return separator === -1
            ? ['', '']
            : [cookie.slice(0, separator).trim(), cookie.slice(separator + 1).trim()];
    }));
    const [payload, signature, ...rest] = (cookies[cookieName] || '').split('.');
    if (!payload || !signature || rest.length || !safeEqual(signature, signSession(payload))) return false;
    try {
        const session = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
        return session.username === process.env.ADMIN_USERNAME && session.expires > Date.now();
    } catch (error) {
        return false;
    }
}

function requireAdmin(req, res, next) {
    if (!isAuthenticated(req)) return res.status(401).json({ error: '請先以管理者身分登入' });
    next();
}

function validateGameBundle(bundle) {
    const errors = [];
    if (!bundle || typeof bundle !== 'object' || Array.isArray(bundle)) return ['每筆匯入資料必須是物件'];
    const game = bundle.game;
    if (!game || typeof game !== 'object' || Array.isArray(game)) errors.push('game 必須是物件');
    else {
        const allowedGameColumns = new Set([...gameColumns, 'id', 'createdAt']);
        const unknown = Object.keys(game).filter((key) => !allowedGameColumns.has(key));
        if (unknown.length) errors.push(`game 含未知欄位：${unknown.join(', ')}`);
        for (const column of gameRequired) {
            if (game[column] === undefined || game[column] === null || game[column] === '') errors.push(`game.${column} 為必填欄位`);
        }
        if (game.seq !== undefined && !Number.isInteger(Number(game.seq))) errors.push('game.seq 必須是整數');
        if (game.gameDate !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(String(game.gameDate))) errors.push('game.gameDate 必須使用 YYYY-MM-DD 格式');
        for (const column of ['awayScores', 'homeScores']) {
            if (game[column] !== undefined && !Array.isArray(game[column])) errors.push(`game.${column} 必須是陣列`);
        }
    }
    for (const name of tableNames) {
        if (!Array.isArray(bundle[name])) errors.push(`${name} 必須是陣列`);
        if (Array.isArray(bundle[name])) {
            bundle[name].forEach((row, index) => {
                if (!row || typeof row !== 'object' || Array.isArray(row)) errors.push(`${name}[${index}] 必須是物件`);
                else {
                    const allowed = new Set([...importTables[name].columns, importTables[name].parentColumn, 'id']);
                    if (name === 'Event' || name === 'Runner') allowed.add('createdAt');
                    const unknown = Object.keys(row).filter((key) => !allowed.has(key));
                    if (unknown.length) errors.push(`${name}[${index}] 含未知欄位：${unknown.join(', ')}`);
                    for (const column of requiredRowColumns[name]) {
                        if (row[column] === undefined || row[column] === null || row[column] === '') errors.push(`${name}[${index}].${column} 為必填欄位`);
                    }
                    for (const [column, value] of Object.entries(row)) {
                        if (integerColumns.has(column) && value !== null && !Number.isInteger(value)) {
                            errors.push(`${name}[${index}].${column} 必須是整數`);
                        }
                    }
                    for (const column of ['pitchCodes', 'runners']) {
                        if (row[column] !== undefined && row[column] !== null && !Array.isArray(row[column])) {
                            errors.push(`${name}[${index}].${column} 必須是陣列`);
                        }
                    }
                    if ((name === 'Event' || name === 'Runner') && row[importTables[name].parentColumn] === undefined) {
                        errors.push(`${name}[${index}].${importTables[name].parentColumn} 為必填欄位`);
                    }
                }
            });
        }
    }
    const paRows = Array.isArray(bundle.pa) ? bundle.pa : [];
    const eventRows = Array.isArray(bundle.Event) ? bundle.Event : [];
    const runnerRows = Array.isArray(bundle.Runner) ? bundle.Runner : [];
    const paIds = new Set(paRows.filter((row) => row && row.id !== undefined).map((row) => String(row.id)));
    const eventIds = new Set(eventRows.filter((row) => row && row.id !== undefined).map((row) => String(row.id)));
    if (paIds.size !== paRows.filter((row) => row && row.id !== undefined).length) errors.push('pa.id 不可重複');
    if (eventIds.size !== eventRows.filter((row) => row && row.id !== undefined).length) errors.push('Event.id 不可重複');
    eventRows.forEach((row, index) => {
        if (row && row.paId !== undefined && !paIds.has(String(row.paId))) errors.push(`Event[${index}].paId 找不到對應的 pa.id`);
    });
    runnerRows.forEach((row, index) => {
        if (row && row.eventId !== undefined && !eventIds.has(String(row.eventId))) errors.push(`Runner[${index}].eventId 找不到對應的 Event.id`);
    });
    return errors;
}

async function insertRow(client, table, columns, row) {
    const presentColumns = columns.filter((column) => row[column] !== undefined);
    if (!presentColumns.length) throw new Error(`${table} 資料列沒有可匯入欄位`);
    const values = presentColumns.map((column) => row[column]);
    const placeholders = values.map((value, index) => `$${index + 1}${jsonColumnsByTable[table].has(presentColumns[index]) ? '::jsonb' : ''}`);
    const result = await client.query(
        `INSERT INTO "${table}" (${presentColumns.map((column) => `"${column}"`).join(', ')})
         VALUES (${placeholders.join(', ')}) RETURNING "id"`,
        values.map((value, index) => jsonColumnsByTable[table].has(presentColumns[index]) && value !== null ? JSON.stringify(value) : value)
    );
    return result.rows[0].id;
}

async function importGame(client, bundle) {
    const game = bundle.game;
    const gameValues = gameColumns.map((column) => {
        if (game[column] !== undefined) return game[column];
        return ['awayScores', 'homeScores'].includes(column) ? [] : null;
    });
    const updatedColumns = gameColumns.filter((column) => !['seasonId', 'seq'].includes(column));
    const result = await client.query(
        `INSERT INTO "game" (${gameColumns.map((column) => `"${column}"`).join(', ')})
         VALUES (${gameColumns.map((_, index) => `$${index + 1}${jsonColumnsByTable.game.has(gameColumns[index]) ? '::jsonb' : ''}`).join(', ')})
         ON CONFLICT ("seasonId", "seq") DO UPDATE SET ${updatedColumns.map((column) => `"${column}" = EXCLUDED."${column}"`).join(', ')}
         RETURNING "id"`,
        gameValues.map((value, index) => jsonColumnsByTable.game.has(gameColumns[index]) && value !== null ? JSON.stringify(value) : value)
    );
    const gameId = result.rows[0].id;

    await client.query('DELETE FROM "pa" WHERE "gameId" = $1', [String(gameId)]);
    await client.query('DELETE FROM "gameBatterBox" WHERE "gameId" = $1', [gameId]);
    await client.query('DELETE FROM "gamePitcherBox" WHERE "gameId" = $1', [gameId]);

    const paIds = new Map();
    const eventIds = new Map();
    const counts = { game: 1, pa: 0, gameBatterBox: 0, gamePitcherBox: 0, Event: 0, Runner: 0 };

    for (const row of bundle.pa || []) {
        const sourceId = row.id;
        const insertedId = await insertRow(client, 'pa', ['gameId', ...importTables.pa.columns], { ...row, gameId: String(gameId) });
        if (sourceId !== undefined) paIds.set(String(sourceId), insertedId);
        counts.pa += 1;
    }
    for (const name of ['gameBatterBox', 'gamePitcherBox']) {
        const spec = importTables[name];
        for (const row of bundle[name] || []) {
            await insertRow(client, spec.table, [spec.parentColumn, ...spec.columns], { ...row, [spec.parentColumn]: gameId });
            counts[name] += 1;
        }
    }
    for (const row of bundle.Event || []) {
        const sourcePaId = paIds.get(String(row.paId));
        if (!sourcePaId) throw new Error(`Event.paId ${row.paId} 找不到匯入後的打席`);
        const insertedId = await insertRow(client, 'Event', ['paId', ...importTables.Event.columns], { ...row, paId: sourcePaId });
        if (row.id !== undefined) eventIds.set(String(row.id), insertedId);
        counts.Event += 1;
    }
    for (const row of bundle.Runner || []) {
        const sourceEventId = eventIds.get(String(row.eventId));
        if (!sourceEventId) throw new Error(`Runner.eventId ${row.eventId} 找不到匯入後的事件`);
        await insertRow(client, 'Runner', ['eventId', ...importTables.Runner.columns], { ...row, eventId: sourceEventId });
        counts.Runner += 1;
    }
    return { gameId, counts };
}

function createApiRouter(pool) {
    const router = express.Router();

    router.get('/health', async (req, res) => {
        try {
            await pool.query('SELECT 1 AS ok');
            res.json({ status: 'ok', db: 'connected' });
        } catch (error) {
            console.error('GET /health error:', error);
            res.status(503).json({ status: 'error', db: 'disconnected', message: 'Database health check failed' });
        }
    });

    router.get('/api/games', async (req, res) => {
        const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
        const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 20));
        const search = typeof req.query.q === 'string' ? req.query.q.trim() : '';
        const sortColumns = { date: '"gameDate"', seq: '"seq"', season: '"season"' };
        const sort = sortColumns[req.query.sort] || sortColumns.date;
        const direction = req.query.order === 'asc' ? 'ASC' : 'DESC';
        const offset = (page - 1) * limit;
        const filters = search ? 'WHERE "season" ILIKE $1 OR "awayTeam" ILIKE $1 OR "homeTeam" ILIKE $1 OR CAST("seq" AS TEXT) ILIKE $1' : '';
        const args = search ? [`%${search}%`] : [];
        try {
            const [games, total] = await Promise.all([
                pool.query(
                    `SELECT g."id", g."seasonId", g."season", g."seq", g."gameDate", g."stadium",
                            g."awayTeam", g."awayScores", g."homeTeam", g."homeScores",
                            COUNT(DISTINCT p."id")::int AS "paCount"
                     FROM "game" g LEFT JOIN "pa" p ON p."gameId" = CAST(g."id" AS TEXT)
                     ${filters}
                     GROUP BY g."id"
                     ORDER BY ${sort} ${direction}, g."id" DESC
                     LIMIT $${args.length + 1} OFFSET $${args.length + 2}`,
                    [...args, limit, offset]
                ),
                pool.query(`SELECT COUNT(*)::int AS count FROM "game" ${filters}`, args)
            ]);
            res.json({ games: games.rows, total: total.rows[0].count, page, limit });
        } catch (error) {
            console.error('GET /api/games error:', error);
            res.status(500).json({ error: '讀取比賽資料失敗' });
        }
    });

    router.get('/api/games/:id', async (req, res) => {
        try {
            const gameResult = await pool.query('SELECT * FROM "game" WHERE "id" = $1', [req.params.id]);
            if (!gameResult.rowCount) return res.status(404).json({ error: '找不到這場比賽' });
            const game = gameResult.rows[0];
            const paResult = await pool.query('SELECT * FROM "pa" WHERE "gameId" = $1 ORDER BY "paSeq"', [String(game.id)]);
            const [batters, pitchers] = await Promise.all([
                pool.query('SELECT * FROM "gameBatterBox" WHERE "gameId" = $1 ORDER BY "side", "boxSeq"', [game.id]),
                pool.query('SELECT * FROM "gamePitcherBox" WHERE "gameId" = $1 ORDER BY "side", "boxSeq"', [game.id])
            ]);
            const paIds = paResult.rows.map((row) => row.id);
            const events = paIds.length
                ? await pool.query('SELECT * FROM "Event" WHERE "paId" = ANY($1::bigint[]) ORDER BY "paId", "eventSeq"', [paIds])
                : { rows: [] };
            const eventIds = events.rows.map((row) => row.id);
            const runners = eventIds.length
                ? await pool.query('SELECT * FROM "Runner" WHERE "eventId" = ANY($1::bigint[]) ORDER BY "eventId", "runnerSeq"', [eventIds])
                : { rows: [] };
            res.json({ game, pa: paResult.rows, gameBatterBox: batters.rows, gamePitcherBox: pitchers.rows, Event: events.rows, Runner: runners.rows });
        } catch (error) {
            console.error(`GET /api/games/${req.params.id} error:`, error);
            res.status(500).json({ error: '讀取比賽詳細資料失敗' });
        }
    });

    router.get('/api/auth', (req, res) => res.json({ authenticated: isAuthenticated(req) }));

    router.post('/api/login', (req, res) => {
        if (!process.env.ADMIN_USERNAME || !process.env.ADMIN_PASSWORD || !process.env.ADMIN_SESSION_SECRET) {
            return res.status(503).json({ error: '管理者登入尚未設定，請聯絡系統管理員' });
        }
        const { username, password } = req.body || {};
        if (!safeEqual(username || '', process.env.ADMIN_USERNAME) || !safeEqual(password || '', process.env.ADMIN_PASSWORD)) {
            return res.status(401).json({ error: '帳號或密碼錯誤' });
        }
        res.cookie(cookieName, createSessionToken(process.env.ADMIN_USERNAME), {
            httpOnly: true,
            secure: cookieSecure,
            sameSite: 'strict',
            maxAge: sessionDuration,
            path: '/'
        });
        res.json({ authenticated: true });
    });

    router.post('/api/logout', (req, res) => {
        res.clearCookie(cookieName, { httpOnly: true, secure: cookieSecure, sameSite: 'strict', path: '/' });
        res.json({ authenticated: false });
    });

    router.post('/api/import', requireAdmin, async (req, res) => {
        const bundles = Array.isArray(req.body && req.body.games) ? req.body.games : [req.body];
        if (!bundles.length || bundles.length > 500) return res.status(400).json({ error: '批次資料需包含 1 至 500 場比賽' });
        const outcomes = [];
        const client = await pool.connect();
        try {
            await client.query('BEGIN');
            for (let index = 0; index < bundles.length; index += 1) {
                const errors = validateGameBundle(bundles[index]);
                if (errors.length) {
                    outcomes.push({ index, success: false, errors });
                    continue;
                }
                const savepoint = `game_import_${index}`;
                await client.query(`SAVEPOINT ${savepoint}`);
                try {
                    const result = await importGame(client, bundles[index]);
                    await client.query(`RELEASE SAVEPOINT ${savepoint}`);
                    outcomes.push({ index, success: true, ...result });
                } catch (error) {
                    await client.query(`ROLLBACK TO SAVEPOINT ${savepoint}`);
                    await client.query(`RELEASE SAVEPOINT ${savepoint}`);
                    console.error(`POST /api/import game ${index} error:`, error);
                    outcomes.push({ index, success: false, errors: [error.message] });
                }
            }
            await client.query('COMMIT');
            const successCount = outcomes.filter((outcome) => outcome.success).length;
            res.status(successCount === bundles.length ? 200 : successCount ? 207 : 422)
                .json({ success: successCount === bundles.length, imported: successCount, failed: bundles.length - successCount, results: outcomes });
        } catch (error) {
            await client.query('ROLLBACK');
            console.error('POST /api/import error:', error);
            res.status(500).json({ error: '匯入交易失敗' });
        } finally {
            client.release();
        }
    });

    return router;
}

module.exports = { createApiRouter, isAuthenticated, validateGameBundle };
