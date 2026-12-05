require('dotenv').config();
const express = require('express');
const sql = require('mssql');

const app = express();
app.use(express.json());

// const port = Number(process.env.PORT) || 3000;
// const dbConfig = {
//     user: process.env.DB_USER,
//     password: process.env.DB_PASSWORD,
//     server: process.env.DB_SERVER,
//     port: Number(process.env.DB_PORT),
//     database: process.env.DB_NAME,
//     options: {
//         encrypt: true,
//         trustServerCertificate: process.env.DB_TRUST_SERVER_CERTIFICATE === 'true',
//     },
//     pool: {
//         max: 10,
//         min: 0,
//         idleTimeoutMillis: 30000,
//     },
// };
const dbConfig = process.env.CONNECTIONSTRING;
let pool;

// 健康檢查：確認 Express 運作與資料庫連線池狀態
app.get('/health', async (req, res) => {
    try {
        if (!pool || !pool.connected) {
            return res.status(503).json({ status: 'error', db: 'disconnected' });
        }
        await pool.request().query('SELECT 1 AS ok');
        res.json({ status: 'ok', db: 'connected' });
    } catch (err) {
        console.error('GET /health error:', err);
        res.status(500).json({ status: 'error', message: 'Database health check failed' });
    }
});

// 取得所有 items
app.get('/items', async (req, res) => {
    try {
        const result = await pool
            .request()
            .query('SELECT id, name, quantity, created_at FROM dbo.items ORDER BY id DESC');
        res.json(result.recordset);
    } catch (err) {
        console.error('GET /items error:', err);
        res.status(500).json({ error: 'Failed to fetch items' });
    }
});

// 新增一筆 item 並回傳剛建立的紀錄
app.post('/items', async (req, res) => {
    const { name, quantity = 1 } = req.body ?? {};
    const parsedQuantity = Number(quantity);

    if (!name || typeof name !== 'string' || !name.trim()) {
        return res.status(400).json({ error: 'name is required' });
    }
    if (!Number.isInteger(parsedQuantity) || parsedQuantity < 0) {
        return res.status(400).json({ error: 'quantity must be a non-negative integer' });
    }

    try {
        const result = await pool
            .request()
            .input('name', sql.NVarChar(100), name.trim())
            .input('quantity', sql.Int, parsedQuantity)
            .query(`
        INSERT INTO dbo.items (name, quantity)
        OUTPUT INSERTED.SN, INSERTED.Name, INSERTED.Quantity, INSERTED.CreatedAt
        VALUES (@name, @quantity);
      `);

        res.status(201).json(result.recordset[0]);
    } catch (err) {
        console.error('POST /items error:', err);
        res.status(500).json({ error: 'Failed to create item' });
    }
});

async function start() {
    try {
        pool = await sql.connect(dbConfig);
        console.log('Connected to MSSQL pool');

        const server = app.listen(port, () => {
            console.log(`Server listening on http://localhost:${port}`);
        });

        const shutdown = async (signal) => {
            console.log(`Received ${signal}, closing server and SQL pool...`);
            server.close(async () => {
                try {
                    await sql.close();
                    process.exit(0);
                } catch (closeErr) {
                    console.error('Error closing SQL pool:', closeErr);
                    process.exit(1);
                }
            });
        };

        process.on('SIGINT', () => shutdown('SIGINT'));
        process.on('SIGTERM', () => shutdown('SIGTERM'));
    } catch (err) {
        console.error('Failed to connect to MSSQL:', err);
        process.exit(1);
    }
}

start();