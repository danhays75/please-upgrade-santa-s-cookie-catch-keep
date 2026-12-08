import type { Principal } from "@icp-sdk/core/principal";
export interface Some<T> {
    __kind__: "Some";
    value: T;
}
export interface None {
    __kind__: "None";
}
export type Option<T> = Some<T> | None;
export type AdminResult = {
    __kind__: "ok";
    ok: null;
} | {
    __kind__: "unauthorized";
    unauthorized: null;
} | {
    __kind__: "invalidSettings";
    invalidSettings: string;
};
export interface CatchEvent {
    atMs: bigint;
    kind: CatchKind;
    scheduleIndex?: bigint;
}
export interface Cell {
    value: Value;
    name: string;
}
export interface CoalHit {
    atMs: bigint;
}
export type Error_ = {
    __kind__: "FrontendOriginsNotConfigured";
    FrontendOriginsNotConfigured: null;
} | {
    __kind__: "MixedSsoSources";
    MixedSsoSources: {
        otherKeys: Array<string>;
        ssoKeys: Array<string>;
    };
} | {
    __kind__: "Stale";
    Stale: {
        ageNs: bigint;
    };
} | {
    __kind__: "MalformedCandid";
    MalformedCandid: null;
} | {
    __kind__: "AmbiguousAttribute";
    AmbiguousAttribute: {
        field: string;
        sources: Array<string>;
    };
} | {
    __kind__: "NoAttributes";
    NoAttributes: null;
} | {
    __kind__: "UnknownNonce";
    UnknownNonce: null;
} | {
    __kind__: "UntrustedSsoSource";
    UntrustedSsoSource: {
        domain: string;
    };
} | {
    __kind__: "MissingField";
    MissingField: string;
} | {
    __kind__: "FrontendOriginMismatch";
    FrontendOriginMismatch: {
        got: string;
        expected: Array<string>;
    };
};
export interface GameSession {
    id: string;
    startedAt: bigint;
    level: bigint;
}
export interface GameSettings {
    pointsPerSecondCap: bigint;
    maxScoreEntries: bigint;
    maxSubmissionsPerMinute: bigint;
    topScoresLimit: bigint;
    maxSessionsPerMinute: bigint;
}
export interface PowerUpEvent {
    atMs: bigint;
    kind: PowerUpKind;
}
export interface RefusalEntry {
    atMs: bigint;
    index?: bigint;
    catches: bigint;
    reason: string;
}
export interface Result {
    hasMore: boolean;
    rows: Array<Array<Cell>>;
}
export type Result__1 = {
    __kind__: "ok";
    ok: null;
} | {
    __kind__: "err";
    err: Error_;
};
export interface RoundSubmission {
    powerUps: Array<PowerUpEvent>;
    xSamples: Array<SantaSample>;
    name: string;
    coalHits: Array<CoalHit>;
    roundId: string;
    catches: Array<CatchEvent>;
}
export interface SantaSample {
    x: bigint;
    atMs: bigint;
}
export type SaveScoreResult = {
    __kind__: "ok";
    ok: {
        rank: bigint;
        entry: ScoreEntry;
    };
} | {
    __kind__: "rejected";
    rejected: RejectReason;
};
export interface ScoreBoardEntry {
    id: bigint;
    name: string;
    rank: bigint;
    level: bigint;
    score: bigint;
    timestamp: bigint;
}
export interface ScoreEntry {
    id: bigint;
    name: string;
    level: bigint;
    score: bigint;
    timestamp: bigint;
}
export interface StartRoundResult {
    startedAt: bigint;
    seed: bigint;
    level: bigint;
    roundId: string;
}
export type SubmitRoundResult = {
    __kind__: "ok";
    ok: {
        best: bigint;
        rank: bigint;
        entry: ScoreEntry;
        isPersonalBest: boolean;
    };
} | {
    __kind__: "rejected";
    rejected: RejectReason;
};
export type Value = {
    __kind__: "int";
    int: bigint;
} | {
    __kind__: "nat";
    nat: bigint;
} | {
    __kind__: "float";
    float: number;
} | {
    __kind__: "bool";
    bool: boolean;
} | {
    __kind__: "null";
    null: null;
} | {
    __kind__: "text";
    text: string;
};
export enum CatchKind {
    coal = "coal",
    sleighStar = "sleighStar",
    goldenCookie = "goldenCookie",
    milk = "milk",
    elfSack = "elfSack",
    cookie = "cookie",
    sleighPresent = "sleighPresent"
}
export enum PowerUpKind {
    cookieStorm = "cookieStorm",
    present = "present",
    sleighDash = "sleighDash",
    nose = "nose",
    globe = "globe"
}
export enum RejectReason {
    unknownRound = "unknownRound",
    pointsPerSecondCap = "pointsPerSecondCap",
    unknownSession = "unknownSession",
    sessionUsed = "sessionUsed",
    impossibleCatchPosition = "impossibleCatchPosition",
    duplicateCatch = "duplicateCatch",
    impossibleItem = "impossibleItem",
    impossibleRate = "impossibleRate",
    tooFast = "tooFast",
    impossibleTiming = "impossibleTiming",
    roundUsed = "roundUsed",
    invalidName = "invalidName",
    impossibleSpeed = "impossibleSpeed",
    rateLimited = "rateLimited",
    missingSamples = "missingSamples",
    impossibleCatchHeight = "impossibleCatchHeight",
    unknownScheduleItem = "unknownScheduleItem"
}
export enum UserRole {
    admin = "admin",
    user = "user",
    guest = "guest"
}
export interface backendInterface {
    assignCallerUserRole(user: Principal, role: UserRole): Promise<void>;
    clearScores(): Promise<AdminResult>;
    execute(qJson: string): Promise<Result>;
    getApiDoc(): Promise<string>;
    getCallerUserRole(): Promise<UserRole>;
    getGameSettings(): Promise<GameSettings>;
    getRecentRefusals(): Promise<Array<RefusalEntry>>;
    getTopScores(): Promise<Array<ScoreBoardEntry>>;
    isCallerAdmin(): Promise<boolean>;
    saveScore(sessionId: string, name: string, score: bigint, level: bigint): Promise<SaveScoreResult>;
    schema(): Promise<string>;
    setGameSettings(settings: GameSettings): Promise<AdminResult>;
    startGameSession(level: bigint): Promise<GameSession>;
    startRound(level: bigint): Promise<StartRoundResult>;
    submitRound(submission: RoundSubmission): Promise<SubmitRoundResult>;
}
