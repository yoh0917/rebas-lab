
CREATE TABLE "game" (
    "id"                BIGSERIAL PRIMARY KEY,
    "seasonId"          VARCHAR(64) NOT NULL,          -- 賽事 ID，例 CPBL-2023-sk
    "season"            VARCHAR(100) NOT NULL,         -- 賽事名稱，例 中職2023年
    "seq"               INT NOT NULL,                  -- 比賽編號
    "date"              TIMESTAMP NOT NULL,            -- 比賽日期（建議用 DATE 方便日期範圍查詢）
    "stadium"           VARCHAR(100) NOT NULL,                -- 比賽場地

    "awayTeamId"        VARCHAR(64) NOT NULL,          -- 客場球隊 ID
    "awayTeam"          VARCHAR(100) NOT NULL,         -- 客場球隊名稱
    "awayScores"        JSONB NOT NULL DEFAULT '[]'::jsonb, -- 各局客場得分，例 ["0","0",...]
    -- "awayBatterBox"     JSONB NOT NULL DEFAULT '[]'::jsonb, -- 客場打者成績
    -- "awayPitcherBox"    JSONB NOT NULL DEFAULT '[]'::jsonb, -- 客場投手成績

    "homeTeamId"        VARCHAR(64) NOT NULL,          -- 主場球隊 ID
    "homeTeam"          VARCHAR(100) NOT NULL,         -- 主場球隊名稱
    "homeScores"        JSONB NOT NULL DEFAULT '[]'::jsonb, -- 各局主場得分
    -- "homeBatterBox"     JSONB NOT NULL DEFAULT '[]'::jsonb, -- 主場打者成績
    -- "homePitcherBox"    JSONB NOT NULL DEFAULT '[]'::jsonb, -- 主場投手成績

    "createdAt"         TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    -- 同一賽事下比賽編號通常唯一（若跨季 seq 會重號，建議加上 seasonId）
    CONSTRAINT "uqSeasonGameSeq" UNIQUE ("seasonId", "seq")
);

CREATE TABLE "pa" (
    -- 系統識別與關聯鍵（匯入時從上層 JSON 帶入）
    "id" BIGSERIAL PRIMARY KEY,
    "gameId" VARCHAR(50) NOT NULL, -- 關聯至 games 表
	"side"  VARCHAR(8) NOT NULL CHECK ("side" IN ('AWAY', 'HOME')),
    "paSeq" SMALLINT NOT NULL, -- 該場比賽打席流水號（維持順序用）
    -- 完全對應原始 pas 欄位
    "inning" SMALLINT NOT NULL, -- 局數
    "scored" BOOLEAN DEFAULT FALSE, -- 有得分
    "batterName" VARCHAR(50) NOT NULL, -- 打者名稱
    "batterHand" CHAR(1) CHECK ("batterHand" IN ('R', 'L', 'S')), -- 打者用手 (R / L / 左右開弓 S)
    "pitcherName" VARCHAR(50) NOT NULL, -- 投手名稱
    "pitcherHand" CHAR(1), --CHECK ("pitcherHand" IN ('R', 'L')), -- 投手用手 (R / L)
    "catcherName" VARCHAR(50), -- 捕手名稱
    "fielderNames" JSONB, -- 打席開始時的守備陣容（可能為 null）
    "paRound" SMALLINT, -- 進攻輪次
    "paOrder" SMALLINT, -- 打序
    "isPH" BOOLEAN DEFAULT FALSE, -- 是代打
    "awayScores" SMALLINT NOT NULL, -- 結束打席前客場分
    "homeScores" SMALLINT NOT NULL, -- 結束打席前主場分
    "strikes" SMALLINT NOT NULL, -- 結束打席前好球數
    "balls" SMALLINT NOT NULL, -- 結束打席前壞球數
    "outs" SMALLINT NOT NULL, -- 結束打席前出局數
    "bases" SMALLINT NOT NULL, -- 結束打席前壘包狀況
    "homeWE" NUMERIC(6, 4), -- 結束打席前主場勝率
    "RE" NUMERIC(6, 4), -- 結束打席前得分期望值
    "pitchCodes" JSONB CHECK (
        jsonb_typeof("pitchCodes") = 'array' AND 
        "pitchCodes" <@ '["S", "SW", "B", "F", "FT", "FOUL_BUNT", "TRY_BUNT", "BUNT", "H"]'::jsonb
    ), -- 投球結果列表

    -- 打席內事件
    "results" VARCHAR(20),
    --  CHECK (
    --     "results" IN (
    --         '1B', '2B', '3B', 'HR', 'IHR', 'SO', 'uBB', 'IBB', 'HBP', 
    --         'GO', 'FO', 'FC', 'E', 'SH', 'SF', 'GIDP', 'DP', 'TP', 
    --         'IH', 'IR', 'ID', 'IGNORE'
    --     )
    -- ), -- 打席結果
    "RBI" SMALLINT DEFAULT 0, -- 打點
    "locationCode" VARCHAR(20), -- 擊球落點
    "trajectory" VARCHAR(20) CHECK ("trajectory" IN ('G', 'L', 'F', 'P')), -- 滾地、平飛、高飛、內野高飛
    "hardness" VARCHAR(20) CHECK ("hardness" IN ('S', 'M', 'H')), -- 弱、中、強（非全部擊球結果都有）
    "endAwayScores" SMALLINT NOT NULL, -- 打席結束後客場分
    "endHomeScores" SMALLINT NOT NULL, -- 打席結束後主場分
    "endOuts" SMALLINT NOT NULL, -- 打席結束後出局數
    "endBases" SMALLINT NOT NULL, -- 打席結束後壘包狀況
    "WPA" NUMERIC(7, 4), -- 勝率增加
    "RE24" NUMERIC(7, 4), -- 得分期望值增加

    CONSTRAINT "uqGameIdpaSeq" UNIQUE ("gameId", "paSeq", "side")
);


-- 建立常用查詢索引
-- CREATE INDEX "idx_pas_gameId" ON pas("gameId");
-- CREATE INDEX "idx_pas_batterName" ON pas("batterName");
-- CREATE INDEX "idx_pas_pitcherName" ON pas("pitcherName");
-- CREATE INDEX "idx_pas_results" ON pas("results");

-- 單場打者成績表
CREATE TABLE "gameBatterBox" (
    "id"                BIGSERIAL PRIMARY KEY,
    "gameId"            BIGINT NOT NULL REFERENCES "game"("id") ON DELETE CASCADE,
    "side"              VARCHAR(8) NOT NULL CHECK ("side" IN ('AWAY', 'HOME')),
    "order"             SMALLINT NOT NULL,             -- 打序

    "playerName"        VARCHAR(100) NOT NULL,
    "pa"                SMALLINT NOT NULL DEFAULT 0,   -- 打席
    "ab"                SMALLINT NOT NULL DEFAULT 0,   -- 打數
    "r"                 SMALLINT NOT NULL DEFAULT 0,   -- 得分
    "h"                 SMALLINT NOT NULL DEFAULT 0,   -- 安打
    "rbi"               SMALLINT NOT NULL DEFAULT 0,   -- 打點
    "bb"                SMALLINT NOT NULL DEFAULT 0,   -- 四壞
    "so"                SMALLINT NOT NULL DEFAULT 0,   -- 三振
    "hr"                SMALLINT NOT NULL DEFAULT 0,   -- 全壘打
    "sb"                SMALLINT NOT NULL DEFAULT 0,   -- 盜壘
    "extraStats"        JSONB NOT NULL DEFAULT '{}'::jsonb -- 其他細項欄位備用

    --CONSTRAINT "uqGameSideBatterSeq" UNIQUE ("gameId","side")
);

-- 單場投手成績表
CREATE TABLE "gamePitcherBox" (
    "id"                BIGSERIAL PRIMARY KEY,
    "gameId"            BIGINT NOT NULL REFERENCES "game"("id") ON DELETE CASCADE,
    "side"              VARCHAR(8) NOT NULL CHECK ("side" IN ('AWAY', 'HOME')),
    "order"             SMALLINT NOT NULL,             -- 登板順序

    "playerName"        VARCHAR(100) NOT NULL,
    "outs"              SMALLINT NOT NULL DEFAULT 0,   -- 投球出局數（建議存總出局數，比存 5.1 局好加總）
    "np"                SMALLINT NOT NULL DEFAULT 0,   -- 用球數
    "h"                 SMALLINT NOT NULL DEFAULT 0,   -- 被安打
    "hr"                SMALLINT NOT NULL DEFAULT 0,   -- 被全壘打
    "bb"                SMALLINT NOT NULL DEFAULT 0,   -- 四壞
    "so"                SMALLINT NOT NULL DEFAULT 0,   -- 奪三振
    "r"                 SMALLINT NOT NULL DEFAULT 0,   -- 失分
    "er"                SMALLINT NOT NULL DEFAULT 0,   -- 自責分
    "decision"          VARCHAR(8),                    -- W / L / HLD / SV / BS
    "extraStats"        JSONB NOT NULL DEFAULT '{}'::jsonb, -- 其他細項欄位備用
	
	CONSTRAINT "uqGameSidePitcherSeq" UNIQUE ("gameId","side","order")
);

-- CREATE INDEX "idxBatterBoxGameId" ON "gameBatterBoxes" ("gameId");
-- CREATE INDEX "idxBatterBoxPlayer" ON "gameBatterBoxes" ("playerName");
-- CREATE INDEX "idxPitcherBoxGameId" ON "gamePitcherBoxes" ("gameId");
-- CREATE INDEX "idxPitcherBoxPlayer" ON "gamePitcherBoxes" ("playerName");

CREATE TABLE "event" (
    "id"                BIGSERIAL PRIMARY KEY,
	"side"              VARCHAR(8) NOT NULL CHECK ("side" IN ('AWAY', 'HOME')),
    "paId"              BIGINT NOT NULL REFERENCES "pa"("id") ON DELETE CASCADE,
    "eventSeq"          SMALLINT NOT NULL ,             -- 該打席內第幾個事件（1-based）

    -- 事件屬性與好壞球判定
    "type"              VARCHAR(32) NOT NULL CHECK ("type" IN ('PITCH', 'BASE', 'NO_PITCH', 'SUB')),          -- 事件型態，例 PITCH
    "inPlay"            BOOLEAN NOT NULL DEFAULT FALSE,
    "isStrike"          BOOLEAN NOT NULL DEFAULT FALSE,
    "isBall"            BOOLEAN NOT NULL DEFAULT FALSE,

    -- 當下投捕打人員
    "pitcherName"       VARCHAR(100) NOT NULL,
    "catcherName"       VARCHAR(100),
    "batterName"        VARCHAR(100) NOT NULL,

    -- 投球與落點細節
    "pitchCode"         VARCHAR(16) CHECK ("pitchCode" IN ('S', 'SW', 'B', 'F', 'FT',
                                'FOUL_BUNT', 'TRY_BUNT', 'BUNT', 'H')),                   -- 投球結果，例 B
    "pitchType"         VARCHAR(16), --CHECK ("pitchType" IN ('FF', 'SI', 'FC', 'KN', 'SL',
                                --'CU', 'CH', 'FO', 'FS')),                   -- 球種，例 FF
    "velocity"          VARCHAR(20),                 -- 球速（非所有事件都有，可為 NULL）
    "coordX"            VARCHAR(20),                 -- X 座標（非所有事件都有，可為 NULL）
    "coordY"            VARCHAR(20),                 -- Y 座標（非所有事件都有，可為 NULL）

    -- 守備異動與跑者狀態
    "fielderNames"      JSONB,                         -- 僅在與打席陣容不同時才有值

    "createdAt"         TIMESTAMPTZ NOT NULL DEFAULT NOW()

    --CONSTRAINT "uqPaEventSeq" UNIQUE ("paId","eventSeq")
);

-- CREATE INDEX "idxPaEventsPaId" ON "plateAppearanceEvents" ("paId");
-- CREATE INDEX "idxPaEventsPitcher" ON "plateAppearanceEvents" ("pitcherName");
-- CREATE INDEX "idxPaEventsPitchType" ON "plateAppearanceEvents" ("pitchType");
-- CREATE INDEX "idxPaEventsRunnersGin" ON "plateAppearanceEvents" USING GIN ("runners");

CREATE TABLE "runner" (
    "id"                BIGSERIAL PRIMARY KEY,
	"side"              VARCHAR(8) NOT NULL CHECK ("side" IN ('AWAY', 'HOME')),
	"paId"              BIGINT NOT NULL REFERENCES "pa"("id") ON DELETE CASCADE,
    "eventId"           BIGINT NOT NULL REFERENCES "event"("id") ON DELETE CASCADE,
    "runnerSeq"         SMALLINT NOT NULL,             -- 該事件 runners 陣列內序號（1-based）

    -- 跑壘型態與人員
    "type"              VARCHAR(16) NOT NULL CHECK (
                            "type" IN ('PA', 'ADVANCE', 'SB', 'CS', 'CS_E', 'PO')
                        ),
    "runnerName"        VARCHAR(100) NOT NULL,

    -- 進出壘、得分、打點與責失狀態
    "isOut"             BOOLEAN NOT NULL DEFAULT FALSE,
    "scored"            BOOLEAN NOT NULL DEFAULT FALSE,
    "isRBI"             BOOLEAN NOT NULL DEFAULT FALSE,
    "isER"              BOOLEAN NOT NULL DEFAULT FALSE,
    "erPitcherName"     VARCHAR(100),                -- 非責失時為 NULL

    "createdAt"         TIMESTAMPTZ NOT NULL DEFAULT NOW()

    --CONSTRAINT "uqEventRunnerSeq" UNIQUE ("eventId", "runnerSeq")
);

-- CREATE INDEX "idxEventRunnersEventId" ON "eventRunners" ("eventId");
-- CREATE INDEX "idxEventRunnersRunnerName" ON "eventRunners" ("runnerName");
-- CREATE INDEX "idxEventRunnersErPitcher" ON "eventRunners" ("erPitcherName");
-- CREATE INDEX "idxEventRunnersType" ON "eventRunners" ("type");


SELECT * FROM "game";
SELECT * FROM "gameBatterBox";
SELECT * FROM "gamePitcherBox";
SELECT * FROM "pa";
SELECT * FROM "event"
SELECT * FROM "runner"


TRUNCATE TABLE 
    "game", 
    "gameBatterBox", 
    "gamePitcherBox", 
    "pa",
    "event", 
    "runner" 
RESTART IDENTITY CASCADE;