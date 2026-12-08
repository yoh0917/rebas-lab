require('dotenv').config();
const express = require('express');
const { Pool } = require('pg');
const { createApiRouter, isAuthenticated, validateGameBundle } = require('./api');
const { createPagesRouter } = require('./pages');
const https = require('https');

const app = express();
const port = Number(process.env.PORT) || 3000;

function getPostgresSslOptions(mode = process.env.PGSSLMODE) {
    if (!mode || mode.toLowerCase() === 'disable') return false;
    if (mode.toLowerCase() === 'require') return { rejectUnauthorized: false };
    throw new Error(`Unsupported PGSSLMODE "${mode}". Use "disable" or "require".`);
}

const pool = new Pool({
    host: process.env.PGHOST,
    port: Number(process.env.PGPORT) || 5432,
    database: process.env.PGDATABASE,
    user: process.env.PGUSER,
    password: process.env.PGPASSWORD,
    ssl: getPostgresSslOptions()
});

app.use(express.json({ limit: '25mb' }));
app.use(createApiRouter(pool));
app.use(createPagesRouter(isAuthenticated));

app.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    if (error instanceof SyntaxError && error.status === 400 && 'body' in error) {
        return res.status(400).json({ error: 'JSON 格式無效' });
    }
    if (error.status === 413) return res.status(413).json({ error: '請求資料超過 25 MB 上限' });
    console.error('Unhandled request error:', error);
    res.status(500).json({ error: '伺服器處理請求時發生錯誤' });
});

async function start() {
    try {
        const server = app.listen(port, '0.0.0.0', () => console.log(`Server listening on port ${port}`));
        await pool.query('SELECT 1');
        console.log('Connected to PostgreSQL pool');
        const shutdown = async (signal) => {
            console.log(`Received ${signal}, closing server and PostgreSQL pool...`);
            server.close(async () => {
                try {
                    await pool.end();
                    process.exit(0);
                } catch (error) {
                    console.error('Error closing PostgreSQL pool:', error);
                    process.exit(1);
                }
            });
        };
        process.on('SIGINT', () => shutdown('SIGINT'));
        process.on('SIGTERM', () => shutdown('SIGTERM'));
    } catch (error) {
        console.error(error);
        process.exit(1);
    }
}

if (require.main === module) start();

module.exports = { app, pool, validateGameBundle, getPostgresSslOptions };
