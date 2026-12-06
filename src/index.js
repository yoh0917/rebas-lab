require('dotenv').config();
const express = require('express');
const { Pool } = require('pg');

const app = express();
app.use(express.json());

const port = Number(process.env.PORT) || 3000;

// 使用 Neon 或雲端 PostgreSQL 時必須開啟 ssl: { rejectUnauthorized: false }
const pool = new Pool({
    host: process.env.PGHOST,
    port: Number(process.env.PGPORT),
    database: process.env.PGDATABASE,
    user: process.env.PGUSER,
    ssl: { rejectUnauthorized: false }
    // password: process.env.PGPASSWORD,
});

// 健康檢查：確認 Express 運作與資料庫連線池狀態
app.get('/health', async (req, res) => {
    try {
        await pool.query('SELECT 1 AS ok');
        res.json({ status: 'ok', db: 'connected' });
    } catch (err) {
        console.error('GET /health error:', err);
        res.status(503).json({ status: 'error', db: 'disconnected', message: 'Database health check failed' });
    }
});

// 取得所有 items
app.get('/items', async (req, res) => {
    try {
        const result = await pool.query(
            'SELECT sn, name, quantity, created_at FROM items ORDER BY sn DESC'
        );
        res.json(result.rows);
    } catch (err) {
        console.error('GET /items error:', err);
        res.status(500).json({ error: 'Failed to fetch items' });
    }
});

// 新增一筆 item 並回傳剛建立的紀錄
app.post('/items', async (req, res) => {
    const { name, quantity } = req.body ?? {};

    const parsedQuantity = Number(quantity);

    if (!name || typeof name !== 'string' || !name.trim()) {
        return res.status(400).json({ error: 'name is required' });
    }
    if (!Number.isInteger(parsedQuantity) || parsedQuantity < 0) {
        return res.status(400).json({ error: 'quantity must be a non-negative integer' });
    }

    try {
        const result = await pool.query(
            `INSERT INTO items (name, quantity)
             VALUES ($1, $2)
             RETURNING sn, name, quantity, created_at`,
            [name.trim(), parsedQuantity]
        );

        res.status(201).json(result.rows[0]);
    } catch (err) {
        console.error('POST /items error:', err);
        res.status(500).json({ error: 'Failed to create item' });
    }
});

async function start() {
    try {
        const server = app.listen(port, '0.0.0.0', () => {
            console.log(`Server listening on http://'0.0.0.0':${port}`);
        });
        // 啟動前先測試一次連線是否正常
        await pool.query('SELECT 1');
        console.log('Connected to PostgreSQL pool');


        const shutdown = async (signal) => {
            console.log(`Received ${signal}, closing server and PostgreSQL pool...`);
            server.close(async () => {
                try {
                    await pool.end();
                    process.exit(0);
                } catch (closeErr) {
                    console.error('Error closing PostgreSQL pool:', closeErr);
                    process.exit(1);
                }
            });
        };

        process.on('SIGINT', () => shutdown('SIGINT'));
        process.on('SIGTERM', () => shutdown('SIGTERM'));
    } catch (err) {
        console.error('Failed to connect to PostgreSQL:', err);
        process.exit(1);
    }
}

start();
