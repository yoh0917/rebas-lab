const test = require('node:test');
const assert = require('node:assert/strict');
const { app, validateGameBundle, getPostgresSslOptions } = require('../src/index');

function validBundle() {
    return {
        game: {
            seasonId: 'CPBL-2025',
            season: '中職 2025',
            seq: 1,
            gameDate: '2025-04-01',
            awayTeamId: 'A',
            awayTeam: '客隊',
            homeTeamId: 'H',
            homeTeam: '主隊'
        },
        pa: [{
            id: 11, paSeq: 1, inning: 1, batterName: '打者', pitcherName: '投手',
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
    assert.deepEqual(validateGameBundle(validBundle()), []);
});

test('requires all six table payloads to prevent accidental partial replacement', () => {
    const bundle = validBundle();
    delete bundle.gamePitcherBox;
    assert.ok(validateGameBundle(bundle).some((error) => error.includes('gamePitcherBox 必須是陣列')));
});

test('rejects event and runner references that cannot be remapped', () => {
    const bundle = validBundle();
    bundle.Event[0].paId = 999;
    bundle.Runner[0].eventId = 998;
    const errors = validateGameBundle(bundle);
    assert.ok(errors.some((error) => error.includes('Event[0].paId 找不到')));
    assert.ok(errors.some((error) => error.includes('Runner[0].eventId 找不到')));
});

test('reports malformed arrays and unexpected columns without throwing', () => {
    const bundle = validBundle();
    bundle.pa = { id: 11 };
    bundle.game.someTypo = true;
    assert.doesNotThrow(() => validateGameBundle(bundle));
    const errors = validateGameBundle(bundle);
    assert.ok(errors.some((error) => error.includes('pa 必須是陣列')));
    assert.ok(errors.some((error) => error.includes('someTypo')));
});

test('rejects missing required PA fields and non-integer score values', () => {
    const bundle = validBundle();
    delete bundle.pa[0].batterName;
    bundle.pa[0].awayScores = 'zero';
    const errors = validateGameBundle(bundle);
    assert.ok(errors.some((error) => error.includes('pa[0].batterName 為必填')));
    assert.ok(errors.some((error) => error.includes('pa[0].awayScores 必須是整數')));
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
    const deniedPage = await fetch(`${baseUrl}/admin`, { redirect: 'manual' });
    assert.equal(deniedPage.status, 302);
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
    const adminPage = await fetch(`${baseUrl}/admin`, { headers: { Cookie: cookie } });
    assert.equal(adminPage.status, 200);
});
