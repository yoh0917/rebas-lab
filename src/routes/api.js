const crypto = require('node:crypto');
const express = require('express');
const { validateImportBundle } = require('./validate');
const { importGame } = require('./service');

const sessionDuration = 8 * 60 * 60 * 1000;
const cookieName = 'rebas_admin';
const cookieSecure = process.env.NODE_ENV === 'production';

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
        const date = typeof req.query.date === 'string' ? req.query.date.trim() : '';
        const sortColumns = { date: '"date"', seq: '"seq"', season: '"season"' };
        const sort = sortColumns[req.query.sort] || sortColumns.date;
        const direction = req.query.order === 'asc' ? 'ASC' : 'DESC';
        const offset = (page - 1) * limit;
        const conditions = [];
        const args = [];
        if (search) {
            args.push(`%${search}%`);
            conditions.push(`("season" ILIKE $${args.length} OR "awayTeam" ILIKE $${args.length} OR "homeTeam" ILIKE $${args.length} OR CAST("seq" AS TEXT) ILIKE $${args.length})`);
        }
        if (/^\d{4}-\d{2}-\d{2}$/.test(date)) {
            args.push(date);
            conditions.push(`CAST("date" AS TEXT) LIKE $${args.length} || '%'`);
        }
        const filters = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
        try {
            const [games, total] = await Promise.all([
                pool.query(
                    `SELECT g."id", g."seasonId", g."season", g."seq", g."date" AS "gameDate", g."stadium",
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
                pool.query('SELECT * FROM "gameBatterBox" WHERE "gameId" = $1 ORDER BY "side", "order"', [game.id]),
                pool.query('SELECT * FROM "gamePitcherBox" WHERE "gameId" = $1 ORDER BY "side", "order"', [game.id])
            ]);
            const paIds = paResult.rows.map((row) => row.id);
            const events = paIds.length
                ? await pool.query('SELECT * FROM "event" WHERE "paId" = ANY($1::bigint[]) ORDER BY "paId", "eventSeq"', [paIds])
                : { rows: [] };
            const eventIds = events.rows.map((row) => row.id);
            const runners = eventIds.length
                ? await pool.query('SELECT * FROM "runner" WHERE "eventId" = ANY($1::bigint[]) ORDER BY "eventId", "runnerSeq"', [eventIds])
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
        if (req.body && Array.isArray(req.body.games)) {
            return res.status(400).json({ error: '僅支援單場比賽匯入，請直接提供單場比賽物件' });
        }
        const errors = validateImportBundle(req.body);
        if (errors.length) return res.status(422).json({ success: false, errors });

        const client = await pool.connect();
        try {
            await client.query('BEGIN');
            const result = await importGame(client, req.body);
            await client.query('COMMIT');
            res.json({ success: true, ...result });
        } catch (error) {
            await client.query('ROLLBACK');
            console.error('POST /api/import error:', error);
            res.status(422).json({ success: false, error: error.message });
        } finally {
            client.release();
        }
    });

    return router;
}

module.exports = { createApiRouter, isAuthenticated };
