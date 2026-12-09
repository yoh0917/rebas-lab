const field = (type, options = {}) => ({ type, ...options });
const text = (maxLength, options = {}) => field('text', { maxLength, ...options });
const smallint = (options = {}) => field('integer', { min: -32768, max: 32767, ...options });
const int = (options = {}) => field('integer', { min: -2147483648, max: 2147483647, ...options });
const bool = (options = {}) => field('boolean', options);
const json = (options = {}) => field('json', options);
const enumText = (values, maxLength, options = {}) => text(maxLength, { values, ...options });
const id = () => field('id');
const optional = { nullable: true };
const required = { required: true };
const generatedId = id();
const createdAt = field('timestamp');

const gameFields = {
    id: generatedId,
    seasonId: text(64, required),
    season: text(100, required),
    seq: int(required),
    date: field('date', required),
    stadium: text(100, required),
    awayTeamId: text(64, required),
    awayTeam: text(100, required),
    awayScores: json({ defaultValue: [] , array: 'score' }),
    awayBatterBox: json({ defaultValue: [], array: 'json' }),
    awayPitcherBox: json({ defaultValue: [], array: 'json' }),
    awayPAList: json({ defaultValue: [] , array: 'json' }),
    homeTeamId: text(64, required),
    homeTeam: text(100, required),
    homeScores: json({ defaultValue: [], array: 'score' }),
    homeBatterBox: json({ defaultValue: [], array: 'json' }),
    homePitcherBox: json({ defaultValue: [], array: 'json' }),
    homePAList: json({ defaultValue: [], array: 'json' }),
    createdAt
};

const tableFields = {
    pa: {
        id: generatedId,
        gameId: text(50),
        paSeq: smallint(required),
        inning: smallint(required),
        scored: bool(optional),
        batterName: text(50, required),
        batterHand: enumText(['R', 'L', 'S'], 1, optional),
        pitcherName: text(50, required),
        pitcherHand: enumText(['R', 'L'], 1, optional),
        catcherName: text(50, required),
        fielderNames: json(required),
        paRound: smallint(required),
        paOrder: smallint(required),
        isPH: bool(optional),
        awayScores: smallint(required),
        homeScores: smallint(required),
        strikes: smallint(required),
        balls: smallint(required),
        outs: smallint(required),
        bases: smallint(required),
        homeWE: text(50, required),
        RE: text(50, required),
        events: json({ defaultValue: [], array: 'json' }),
        runner: json({ defaultValue: [], array: 'json' }),
        pitchCodes: json({ ...optional, array: 'enum', values: ['S', 'SW', 'B', 'F', 'FT', 'FOUL_BUNT', 'TRY_BUNT', 'BUNT', 'H'] }),
        results: enumText(['1B', '2B', '3B', 'HR', 'IHR', 'SO', 'uBB', 'IBB', 'HBP', 'GO', 'FO', 'FC', 'E', 'SH', 'SF', 'GIDP', 'DP', 'TP', 'IH', 'IR', 'ID', 'IGNORE'], 20, optional),
        RBI: smallint({ defaultValue: 0, ...optional }),
        locationCode: text(20, optional),
        trajectory: enumText(['G', 'L', 'F', 'P'], 20, optional),
        hardness: enumText(['S', 'M', 'H'], 20, optional),
        endAwayScores: smallint(required),
        endHomeScores: smallint(required),
        endOuts: smallint(required),
        endBases: smallint(required),
        WPA: field('decimal', { precision: 7, scale: 4, ...optional }),
        RE24: field('decimal', { precision: 7, scale: 4, ...optional })
    },
    gameBatterBox: {
        id: generatedId,
        gameId: id(),
        side: enumText(['AWAY', 'HOME'], 8, required),
        boxSeq: smallint(required),
        playerName: text(100, required),
        pa: smallint({ defaultValue: 0 }),
        ab: smallint({ defaultValue: 0 }),
        r: smallint({ defaultValue: 0 }),
        h: smallint({ defaultValue: 0 }),
        rbi: smallint({ defaultValue: 0 }),
        bb: smallint({ defaultValue: 0 }),
        so: smallint({ defaultValue: 0 }),
        hr: smallint({ defaultValue: 0 }),
        sb: smallint({ defaultValue: 0 }),
        extraStats: json({ defaultValue: {}, object: true })
    },
    gamePitcherBox: {
        id: generatedId,
        gameId: id(),
        side: enumText(['AWAY', 'HOME'], 8, required),
        boxSeq: smallint(required),
        playerName: text(100, required),
        outs: smallint({ defaultValue: 0 }),
        np: smallint({ defaultValue: 0 }),
        h: smallint({ defaultValue: 0 }),
        hr: smallint({ defaultValue: 0 }),
        bb: smallint({ defaultValue: 0 }),
        so: smallint({ defaultValue: 0 }),
        r: smallint({ defaultValue: 0 }),
        er: smallint({ defaultValue: 0 }),
        decision: enumText(['W', 'L', 'HLD', 'SV', 'BS'], 8, optional),
        extraStats: json({ defaultValue: {}, object: true })
    },
    event: {
        id: generatedId,
        // paId: id(required),
        // eventSeq: smallint(required),
        type: enumText(['PITCH', 'BASE', 'NO_PITCH', 'SUB'], 32, required),
        inPlay: bool({ defaultValue: false }),
        isStrike: bool({ defaultValue: false }),
        isBall: bool({ defaultValue: false }),
        pitcherName: text(100, required),
        catcherName: text(100, optional),
        batterName: text(100, required),
        pitchCode: enumText(['S', 'SW', 'B', 'F', 'FT', 'FOUL_BUNT', 'TRY_BUNT', 'BUNT', 'H'], 16, optional),
        pitchType: enumText(['FF', 'SI', 'FC', 'KN', 'SL', 'CU', 'CH', 'FO', 'FS'], 16, optional),
        velocity: text(20, optional),
        coordX: text(20, optional),
        coordY: text(20, optional),
        fielderNames: json(optional),
        runners: json({ defaultValue: [], array: 'json' }),
        createdAt
    },
    runner: {
        id: generatedId,
        // eventId: id(required),
        runnerSeq: smallint(required),
        type: enumText(['PA', 'ADVANCE', 'SB', 'CS', 'CS_E', 'PO'], 16, required),
        runnerName: text(100, required),
        isOut: bool({ defaultValue: false }),
        scored: bool({ defaultValue: false }),
        isRBI: bool({ defaultValue: false }),
        isER: bool({ defaultValue: false }),
        erPitcherName: text(100, optional),
        createdAt
    }
};

const insertColumns = {
    game: Object.keys(gameFields).filter((column) => !['id', 'createdAt'].includes(column)),
    pa: Object.keys(tableFields.pa).filter((column) => !['id', 'gameId'].includes(column)),
    gameBatterBox: Object.keys(tableFields.gameBatterBox).filter((column) => !['id', 'gameId'].includes(column)),
    gamePitcherBox: Object.keys(tableFields.gamePitcherBox).filter((column) => !['id', 'gameId'].includes(column)),
    events: Object.keys(tableFields.events).filter((column) => !['id', 'paId', 'createdAt'].includes(column)),
    runner: Object.keys(tableFields.runner).filter((column) => !['id', 'eventId', 'createdAt'].includes(column))
};

const jsonColumnsByTable = Object.fromEntries(
    Object.entries({ game: gameFields, ...tableFields })
        .map(([table, fields]) => [table, new Set(Object.keys(fields).filter((column) => fields[column].type === 'json'))])
);

const collectionSchemas = { game: gameFields, ...tableFields };

function isPlainObject(value) {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isValidDate(value) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const parsed = new Date(`${value}T00:00:00.000Z`);
    return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function isValidId(value) {
    if (typeof value === 'number') return Number.isSafeInteger(value) && value > 0;
    if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value)) return false;
    return BigInt(value) <= 9223372036854775807n;
}

function validateJsonValue(value, rule, path, errors) {
    if (rule.object && !isPlainObject(value)) errors.push(`${path} 必須是 JSON 物件`);
    if (!rule.array) return;
    if (!Array.isArray(value)) {
        errors.push(`${path} 必須是 JSON 陣列`);
        return;
    }
    value.forEach((item, index) => {
        const itemPath = `${path}[${index}]`;
        if (rule.array === 'enum' && !rule.values.includes(item)) {
            errors.push(`${itemPath} 必須是以下其中一個值：${rule.values.join(', ')}`);
        } else if (rule.array === 'score') {
            const validScore = Number.isInteger(item) && item >= 0
                || typeof item === 'string' && /^\d+$/.test(item);
            if (!validScore) errors.push(`${itemPath} 必須是非負整數或整數字串`);
        } else if (rule.array === 'json' && (item === undefined || typeof item === 'function')) {
            errors.push(`${itemPath} 不是有效的 JSON 值`);
        }
    });
}

function validateField(value, rule, path, errors) {
    if (value === undefined) {
        if (rule.required) errors.push(`${path} 為必填欄位`);
        return;
    }
    if (value === null) {
        if (!rule.nullable) errors.push(`${path} 不可為 null`);
        return;
    }

    switch (rule.type) {
        case 'text': {
            if (typeof value !== 'string') {
                errors.push(`${path} 必須是字串`);
                return;
            }
            if (Array.from(value).length > rule.maxLength) errors.push(`${path} 最多 ${rule.maxLength} 個字元`);
            if (rule.values && !rule.values.includes(value)) errors.push(`${path} 必須是以下其中一個值：${rule.values.join(', ')}`);
            break;
        }
        case 'integer':
            if (!Number.isSafeInteger(value)) errors.push(`${path} 必須是安全範圍內的整數`);
            else if (value < rule.min || value > rule.max) errors.push(`${path} 超出資料庫欄位可儲存範圍 (${rule.min} 至 ${rule.max})`);
            break;
        case 'decimal': {
            const max = 10 ** (rule.precision - rule.scale) - 10 ** -rule.scale;
            if (typeof value !== 'number' || !Number.isFinite(value)) errors.push(`${path} 必須是有限數值`);
            else if (Math.abs(value) > max) errors.push(`${path} 超出 NUMERIC(${rule.precision}, ${rule.scale}) 可儲存範圍`);
            break;
        }
        case 'boolean':
            if (typeof value !== 'boolean') errors.push(`${path} 必須是布林值`);
            break;
        case 'date':
            if (!isValidDate(value)) errors.push(`${path} 必須是有效的 YYYY-MM-DD 日期`);
            break;
        case 'id':
            if (!isValidId(value)) errors.push(`${path} 必須是正整數 ID`);
            break;
        case 'timestamp':
            if (typeof value !== 'string' || Number.isNaN(Date.parse(value))) errors.push(`${path} 必須是有效的日期時間`);
            break;
        case 'json':
            validateJsonValue(value, rule, path, errors);
            break;
        default:
            errors.push(`${path} 使用了未定義的驗證型別`);
    }
}

function validateRows(bundle, table, errors) {
    const rows = bundle[table];
    if (!Array.isArray(rows)) {
        errors.push(`${table} 必須是陣列`);
        return [];
    }

    rows.forEach((row, index) => {
        const rowPath = `${table}[${index}]`;
        if (!isPlainObject(row)) {
            errors.push(`${rowPath} 必須是物件`);
            return;
        }
        const allowed = collectionSchemas[table];
        for (const column of Object.keys(row)) {
            if (!Object.hasOwn(allowed, column)) errors.push(`${rowPath}.${column} 是未定義欄位`);
        }
        for (const [column, rule] of Object.entries(allowed)) {
            validateField(row[column], rule, `${rowPath}.${column}`, errors);
        }
    });
    return rows;
}

function validateUnique(rows, table, columns, errors) {
    const keys = new Map();
    rows.forEach((row, index) => {
        if (!isPlainObject(row) || columns.some((column) => row[column] === undefined || row[column] === null)) return;
        const key = columns.map((column) => String(row[column])).join('\u0000');
        if (keys.has(key)) {
            errors.push(`${table}[${index}] 與 ${table}[${keys.get(key)}] 的 ${columns.join('+')} 重複`);
        } else {
            keys.set(key, index);
        }
    });
}

// function validateGameBundle(game) {
//     const errors = [];

//     return errors;
// }

function validateImportBundle(game) {
    const errors = [];
    if (!isPlainObject(game)) {
        errors.push('game 必須是物件');
    } else {
        Object.keys(game).forEach((column) => {
            if (!Object.hasOwn(gameFields, column)) errors.push(`game.${column} 是未定義欄位`);
        });
        Object.entries(gameFields).forEach(([column, rule]) => {
            validateField(game[column], rule, `game.${column}`, errors);
        });
    }

    // const rows = Object.fromEntries(gameFields.map((table) => [table, validateRows(game, table, errors)]));
    const rows = Object.fromEntries(object.keys(gameFields).map((table) => [table, validateRows(game, table, errors)])
);
    const paIds = new Set();
    const eventIds = new Set();
    const paSourceIndexes = new Map();
    const eventSourceIndexes = new Map();

    rows.pa.forEach((row, index) => {
        if (!isPlainObject(row)) return;
        if (row.id !== undefined) {
            const key = String(row.id);
            if (paIds.has(key)) errors.push(`pa[${index}].id 重複`);
            paIds.add(key);
            paSourceIndexes.set(key, index);
        }
    });
    rows.events.forEach((row, index) => {
        if (!isPlainObject(row)) return;
        if (row.id !== undefined) {
            const key = String(row.id);
            if (eventIds.has(key)) errors.push(`events[${index}].id 重複`);
            eventIds.add(key);
            eventSourceIndexes.set(key, index);
        }
        if (row.paId !== undefined && !paSourceIndexes.has(String(row.paId))) {
            errors.push(`events[${index}].paId 找不到本次匯入的 pa.id`);
        }
    });
    rows.runner.forEach((row, index) => {
        if (isPlainObject(row) && row.eventId !== undefined && !eventSourceIndexes.has(String(row.eventId))) {
            errors.push(`runner[${index}].eventId 找不到本次匯入的 events.id`);
        }
    });

    validateUnique(rows.pa, 'pa', ['paSeq'], errors);
    validateUnique(rows.gameBatterBox, 'gameBatterBox', ['side', 'boxSeq'], errors);
    validateUnique(rows.gamePitcherBox, 'gamePitcherBox', ['side', 'boxSeq'], errors);
    validateUnique(rows.events, 'events', ['paId', 'eventSeq'], errors);
    validateUnique(rows.runner, 'runner', ['eventId', 'runnerSeq'], errors);
    return errors;
}

module.exports = { gameFields, tableFields, insertColumns, jsonColumnsByTable, validateImportBundle };
