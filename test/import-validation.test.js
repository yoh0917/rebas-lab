const test = require('node:test');
const assert = require('node:assert/strict');
const { app, getPostgresSslOptions } = require('../src/app');
const { validateImportBundle } = require('../src/routes/validate');

function validBundle() {
    return {
        game: {
            seasonId: 'CPBL-2025',
            season: '中職 2025',
            seq: 1,
            gameDate: '2025-04-01',
            stadium: '測試球場',
            awayTeamId: 'A',
            awayTeam: '客隊',
            homeTeamId: 'H',
            homeTeam: '主隊'
        },
        pa: [{
            id: 11, paSeq: 1, inning: 1, batterName: '打者', pitcherName: '投手',
            catcherName: '捕手', fielderNames: {}, paRound: 1, paOrder: 1, homeWE: '0.5', RE: '0.5',
            awayScores: 0, homeScores: 0, strikes: 0, balls: 0, outs: 0, bases: 0,
            endAwayScores: 0, endHomeScores: 0, endOuts: 0, endBases: 0
        }],
        gameBatterBox: [],
        gamePitcherBox: [],
        Event: [{ id: 21, paId: 11, eventSeq: 1, type: 'PITCH', pitcherName: '投手', batterName: '打者' }],
        Runner: [{ eventId: 21, runnerSeq: 1, type: 'PA', runnerName: '打者' }]
    };
}

test('accepts a complete bundle with linked PA, event, and runner records', () => {
    assert.deepEqual(validateImportBundle(validBundle()), []);
});

// test('validates a game object directly using only DDL game columns', () => {
//     const game = validBundle().game;
//     assert.deepEqual(validateGameBundle(game), []);

//     const errors = validateGameBundle({ ...game, unexpectedColumn: 'value' });
//     assert.ok(errors.some((error) => error.includes('game.unexpectedColumn 是未定義欄位')));
// });

test('requires all six table payloads to prevent accidental partial replacement', () => {
    const bundle = validBundle();
    delete bundle.gamePitcherBox;
    assert.ok(validateImportBundle(bundle).some((error) => error.includes('gamePitcherBox 必須是陣列')));
});

test('rejects event and runner references that cannot be remapped', () => {
    const bundle = validBundle();
    bundle.Event[0].paId = 999;
    bundle.Runner[0].eventId = 998;
    const errors = validateImportBundle(bundle);
    assert.ok(errors.some((error) => error.includes('Event[0].paId 找不到')));
    assert.ok(errors.some((error) => error.includes('Runner[0].eventId 找不到')));
});

test('reports malformed arrays and unexpected columns without throwing', () => {
    const bundle = validBundle();
    bundle.pa = { id: 11 };
    bundle.game.someTypo = true;
    assert.doesNotThrow(() => validateImportBundle(bundle));
    const errors = validateImportBundle(bundle);
    assert.ok(errors.some((error) => error.includes('pa 必須是陣列')));
    assert.ok(errors.some((error) => error.includes('someTypo')));
});

test('rejects missing required PA fields and non-integer score values', () => {
    const bundle = validBundle();
    delete bundle.pa[0].batterName;
    bundle.pa[0].awayScores = 'zero';
    const errors = validateImportBundle(bundle);
    assert.ok(errors.some((error) => error.includes('pa[0].batterName 為必填')));
    assert.ok(errors.some((error) => error.includes('pa[0].awayScores 必須是安全範圍內的整數')));
});

test('validates SQL enum checks, varchar lengths, JSON array values, and numeric bounds', () => {
    const bundle = validBundle();
    bundle.pa[0].batterHand = 'X';
    bundle.pa[0].trajectory = 'X';
    bundle.pa[0].hardness = 'X';
    bundle.pa[0].batterName = '打者'.repeat(26);
    bundle.pa[0].pitchCodes = ['S', 'INVALID'];
    bundle.Event[0].pitchType = 'UNKNOWN';
    bundle.game.seq = 2147483648;
    const errors = validateImportBundle(bundle);
    assert.ok(errors.some((error) => error.includes('pa[0].batterHand 必須是以下其中一個值')));
    assert.ok(errors.some((error) => error.includes('pa[0].trajectory 必須是以下其中一個值')));
    assert.ok(errors.some((error) => error.includes('pa[0].hardness 必須是以下其中一個值')));
    assert.ok(errors.some((error) => error.includes('pa[0].batterName 最多 50 個字元')));
    assert.ok(errors.some((error) => error.includes('pa[0].pitchCodes[1]')));
    assert.ok(errors.some((error) => error.includes('Event[0].pitchType 必須是以下其中一個值')));
    assert.ok(errors.some((error) => error.includes('game.seq 超出資料庫欄位可儲存範圍')));
});

test('accepts documented trajectory and hardness values and permits nulls', () => {
    const bundle = validBundle();
    bundle.pa[0].trajectory = 'P';
    bundle.pa[0].hardness = 'H';
    assert.deepEqual(validateImportBundle(bundle), []);
    bundle.pa[0].trajectory = null;
    bundle.pa[0].hardness = null;
    assert.deepEqual(validateImportBundle(bundle), []);
});

test('validates unique sequence keys and unknown columns against table definitions', () => {
    const bundle = validBundle();
    bundle.pa.push({ ...bundle.pa[0], id: 12 });
    bundle.game.someTypo = 'unexpected';
    const errors = validateImportBundle(bundle);
    assert.ok(errors.some((error) => error.includes('pa[1] 與 pa[0] 的 paSeq 重複')));
    assert.ok(errors.some((error) => error.includes('game.someTypo 是未定義欄位')));
});

test('disables PostgreSQL SSL by default and enables it only when requested', () => {
    assert.equal(getPostgresSslOptions(undefined), false);
    assert.equal(getPostgresSslOptions('disable'), false);
    assert.deepEqual(getPostgresSslOptions('require'), { rejectUnauthorized: false });
    assert.throws(() => getPostgresSslOptions('invalid'), /Unsupported PGSSLMODE/);
});

test('protects import and admin pages and grants a signed session after login', async (t) => {
    const env = {
        ADMIN_USERNAME: process.env.ADMIN_USERNAME,
        ADMIN_PASSWORD: process.env.ADMIN_PASSWORD,
        ADMIN_SESSION_SECRET: process.env.ADMIN_SESSION_SECRET
    };
    process.env.ADMIN_USERNAME = 'test-admin';
    process.env.ADMIN_PASSWORD = 'test-password';
    process.env.ADMIN_SESSION_SECRET = 'test-session-secret-with-sufficient-entropy';

    const server = app.listen(0, '127.0.0.1');
    await new Promise((resolve) => server.once('listening', resolve));
    t.after(async () => {
        await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
        for (const [key, value] of Object.entries(env)) {
            if (value === undefined) delete process.env[key];
            else process.env[key] = value;
        }
    });

    const baseUrl = `http://127.0.0.1:${server.address().port}`;
    const deniedPage = await fetch(`${baseUrl}/import`, { redirect: 'manual' });
    assert.equal(deniedPage.status, 302);
    const deniedStaticPage = await fetch(`${baseUrl}/import.html`, { redirect: 'manual' });
    assert.equal(deniedStaticPage.status, 302);
    const loginPage = await fetch(`${baseUrl}/login`);
    assert.match(await loginPage.text(), /\/login\.js/);
    const deniedImport = await fetch(`${baseUrl}/api/import`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    assert.equal(deniedImport.status, 401);

    const login = await fetch(`${baseUrl}/api/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: 'test-admin', password: 'test-password' })
    });
    assert.equal(login.status, 200);
    const cookie = login.headers.get('set-cookie').split(';')[0];
    const auth = await fetch(`${baseUrl}/api/auth`, { headers: { Cookie: cookie } });
    assert.deepEqual(await auth.json(), { authenticated: true });
    const importPage = await fetch(`${baseUrl}/import`, { headers: { Cookie: cookie } });
    assert.equal(importPage.status, 200);
    assert.match(await importPage.text(), /\/import\.js/);
    const legacyAdminPage = await fetch(`${baseUrl}/admin`, { headers: { Cookie: cookie }, redirect: 'manual' });
    assert.equal(legacyAdminPage.headers.get('location'), '/import');
    const batchImport = await fetch(`${baseUrl}/api/import`, {
        method: 'POST',
        headers: { Cookie: cookie, 'Content-Type': 'application/json' },
        body: JSON.stringify({ games: [] })
    });
    assert.equal(batchImport.status, 400);
});
