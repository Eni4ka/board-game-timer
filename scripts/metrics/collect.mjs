// Еженедельный сбор метрик: BigQuery (Firebase Analytics), AdMob, Google Play Vitals.
// Запускается из .github/workflows/metrics.yml, печатает JSON-сводку в stdout.
// Каждый источник собирается независимо: ошибка одного не мешает остальным.
//
// Переменные окружения (GitHub Secrets):
//   METRICS_GCP_SA_KEY   — JSON-ключ служебного аккаунта metrics-agent
//   ADMOB_CLIENT_ID, ADMOB_CLIENT_SECRET, ADMOB_REFRESH_TOKEN — OAuth-доступ к AdMob (только чтение)
//   METRICS_END_DATE     — необязательно, последний день периода (YYYY-MM-DD), по умолчанию вчера (UTC)

import { createSign } from 'node:crypto';

const PROJECT = 'board-game-timer-6194f';
const PACKAGE = 'com.eni4ka.boardgametimer';
const env = process.env;

// ---------- даты ----------
const DAY = 864e5;
const iso = (d) => d.toISOString().slice(0, 10);
const addDays = (s, n) => iso(new Date(Date.parse(s) + n * DAY));
const ymd = (s) => s.replaceAll('-', '');
const parts = (s) => ({ year: +s.slice(0, 4), month: +s.slice(5, 7), day: +s.slice(8, 10) });

const end = env.METRICS_END_DATE || iso(new Date(Date.now() - DAY));
const period = { from: addDays(end, -6), to: end };

// ---------- HTTP и авторизация ----------
async function http(url, { method = 'GET', token, body, form } = {}) {
    const headers = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    let payload;
    if (form) { headers['Content-Type'] = 'application/x-www-form-urlencoded'; payload = new URLSearchParams(form).toString(); }
    else if (body) { headers['Content-Type'] = 'application/json'; payload = JSON.stringify(body); }
    const res = await fetch(url, { method, headers, body: payload });
    const text = await res.text();
    if (!res.ok) throw new Error(`${method} ${url.split('?')[0]} → ${res.status}: ${text.slice(0, 500)}`);
    return text ? JSON.parse(text) : {};
}

async function serviceAccountToken(scope, keyJson = env.METRICS_GCP_SA_KEY, keyName = 'METRICS_GCP_SA_KEY') {
    if (!keyJson) throw new Error(`${keyName} не задан`);
    const key = JSON.parse(keyJson);
    const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
    const now = Math.floor(Date.now() / 1000);
    const unsigned = `${b64({ alg: 'RS256', typ: 'JWT' })}.${b64({
        iss: key.client_email, scope, aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600,
    })}`;
    const sig = createSign('RSA-SHA256').update(unsigned).sign(key.private_key, 'base64url');
    const r = await http('https://oauth2.googleapis.com/token', {
        method: 'POST', form: { grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${unsigned}.${sig}` },
    });
    return r.access_token;
}

async function admobToken() {
    for (const k of ['ADMOB_CLIENT_ID', 'ADMOB_CLIENT_SECRET', 'ADMOB_REFRESH_TOKEN']) if (!env[k]) throw new Error(`${k} не задан`);
    const r = await http('https://oauth2.googleapis.com/token', {
        method: 'POST',
        form: { grant_type: 'refresh_token', client_id: env.ADMOB_CLIENT_ID, client_secret: env.ADMOB_CLIENT_SECRET, refresh_token: env.ADMOB_REFRESH_TOKEN },
    });
    return r.access_token;
}

const round = (x, n = 4) => (x == null || !Number.isFinite(+x) ? null : Math.round(+x * 10 ** n) / 10 ** n);

// ---------- BigQuery ----------
async function bqQuery(token, sql) {
    const base = `https://bigquery.googleapis.com/bigquery/v2/projects/${PROJECT}`;
    let r = await http(`${base}/queries`, { method: 'POST', token, body: { query: sql, useLegacySql: false, timeoutMs: 60000 } });
    while (!r.jobComplete) {
        await new Promise((ok) => setTimeout(ok, 3000));
        r = await http(`${base}/queries/${r.jobReference.jobId}?location=${r.jobReference.location}&timeoutMs=60000`, { token });
    }
    const fields = r.schema?.fields ?? [];
    const conv = (f, v) => {
        if (v == null) return null;
        if (f.mode === 'REPEATED') return v.map((x) => conv({ ...f, mode: 'NULLABLE' }, x.v));
        if (['INTEGER', 'INT64', 'FLOAT', 'FLOAT64', 'NUMERIC'].includes(f.type)) return round(v);
        return v;
    };
    return (r.rows ?? []).map((row) => Object.fromEntries(fields.map((f, i) => [f.name, conv(f, row.f[i].v)])));
}

const EVENTS_CTE = (ds, from, to) => `
ev AS (
  SELECT
    PARSE_DATE('%Y%m%d', event_date) AS d,
    user_pseudo_id AS u,
    event_name AS n,
    COALESCE(
      (SELECT value.string_value FROM UNNEST(event_params) WHERE key = 'build_env'),
      (SELECT value.string_value FROM UNNEST(user_properties) WHERE key = 'build_env'),
      'unknown') AS env,
    COALESCE(
      (SELECT value.string_value FROM UNNEST(event_params) WHERE key = 'app_version'),
      (SELECT value.string_value FROM UNNEST(user_properties) WHERE key = 'app_version'),
      app_info.version) AS ver,
    COALESCE((SELECT value.string_value FROM UNNEST(user_properties) WHERE key = 'ui_kit'), 'unknown') AS kit,
    (SELECT value.string_value FROM UNNEST(event_params) WHERE key = 'game_id') AS game_id,
    (SELECT COALESCE(value.int_value, CAST(value.double_value AS INT64)) FROM UNNEST(event_params) WHERE key = 'play_seconds') AS play_seconds,
    (SELECT COALESCE(value.int_value, CAST(value.double_value AS INT64)) FROM UNNEST(event_params) WHERE key = 'turns') AS turns,
    (SELECT COALESCE(value.int_value, CAST(value.double_value AS INT64)) FROM UNNEST(event_params) WHERE key = 'seconds_since_launch') AS ssl,
    (SELECT value.string_value FROM UNNEST(event_params) WHERE key = 'method') AS method,
    (SELECT value.string_value FROM UNNEST(event_params) WHERE key = 'mode') AS mode,
    (SELECT COALESCE(value.int_value, CAST(value.double_value AS INT64)) FROM UNNEST(event_params) WHERE key = 'players') AS players,
    (SELECT COALESCE(value.double_value, CAST(value.int_value AS FLOAT64)) FROM UNNEST(event_params) WHERE key = 'value') AS ad_value,
    event_timestamp AS ts
  FROM \`${PROJECT}.${ds}.events_*\`
  WHERE _TABLE_SUFFIX BETWEEN '${ymd(from)}' AND '${ymd(to)}'
)`;

function summarySql(ds) {
    const { from, to } = period;
    const from28 = addDays(to, -27);
    return `
WITH ${EVENTS_CTE(ds, from28, to)},
w AS (SELECT * FROM ev WHERE d BETWEEN '${from}' AND '${to}'),
envs AS (SELECT DISTINCT env FROM w),
daily AS (SELECT env, d, COUNT(DISTINCT u) AS dau FROM w GROUP BY env, d),
games AS (
  SELECT env, game_id, SUM(play_seconds) AS secs, SUM(turns) AS turns
  FROM w WHERE n = 'game_summary' AND game_id IS NOT NULL GROUP BY env, game_id),
newu AS (SELECT env, u, MIN(d) AS fd FROM w WHERE n = 'first_open' GROUP BY env, u),
first_game AS (
  SELECT nu.env, nu.u, ARRAY_AGG(STRUCT(g.ssl, g.game_id, g.d) ORDER BY g.ts LIMIT 1)[OFFSET(0)] AS fg
  FROM newu nu JOIN w g ON g.u = nu.u AND g.n = 'game_start' AND g.d BETWEEN nu.fd AND DATE_ADD(nu.fd, INTERVAL 1 DAY)
  GROUP BY nu.env, nu.u),
first_game_len AS (
  SELECT fg.env, fg.u, SUM(w.play_seconds) AS secs, SUM(w.turns) AS turns
  FROM first_game fg JOIN w ON w.n = 'game_summary' AND w.game_id = fg.fg.game_id
  GROUP BY fg.env, fg.u)
SELECT
  e.env,
  (SELECT COUNT(DISTINCT u) FROM w WHERE w.env = e.env) AS wau,
  (SELECT COUNT(DISTINCT u) FROM ev WHERE ev.env = e.env) AS mau_28d,
  (SELECT AVG(dau) FROM daily WHERE daily.env = e.env) AS dau_avg,
  (SELECT SUM(dau) FROM daily WHERE daily.env = e.env) AS user_days,
  (SELECT COUNT(DISTINCT d) FROM daily WHERE daily.env = e.env) AS days_with_data,
  (SELECT COUNT(*) FROM newu WHERE newu.env = e.env) AS new_users,
  (SELECT COUNTIF(n = 'game_start') FROM w WHERE w.env = e.env) AS games_started,
  (SELECT COUNTIF(n = 'game_restored') FROM w WHERE w.env = e.env) AS games_restored,
  (SELECT AVG(secs) / 60 FROM games WHERE games.env = e.env) AS avg_game_minutes,
  (SELECT AVG(turns) FROM games WHERE games.env = e.env) AS avg_turns_per_game,
  (SELECT COUNT(*) FROM first_game WHERE first_game.env = e.env) AS new_users_with_game,
  (SELECT APPROX_QUANTILES(fg.ssl, 2)[OFFSET(1)] FROM first_game WHERE first_game.env = e.env) AS median_seconds_to_first_game,
  (SELECT COUNTIF(secs >= 300 OR turns >= 10) FROM first_game_len WHERE first_game_len.env = e.env) AS first_games_real,
  (SELECT COUNTIF(n = 'turn_pass' AND method = 'tap') FROM w WHERE w.env = e.env) AS turns_tap,
  (SELECT COUNTIF(n = 'turn_pass' AND method = 'button') FROM w WHERE w.env = e.env) AS turns_button,
  (SELECT COUNTIF(n = 'turn_pass' AND method = 'auto') FROM w WHERE w.env = e.env) AS turns_auto,
  (SELECT COUNTIF(n = 'pause') FROM w WHERE w.env = e.env) AS pauses,
  (SELECT COUNTIF(n = 'time_up') FROM w WHERE w.env = e.env) AS time_ups,
  (SELECT COUNTIF(n = 'ad_impression') FROM w WHERE w.env = e.env) AS ad_impressions,
  (SELECT SUM(ad_value) FROM w WHERE w.env = e.env AND n = 'ad_impression') AS ad_revenue
FROM envs e
ORDER BY env`;
}

function retentionSql(ds) {
    const { to } = period;
    const from = addDays(to, -64);
    return `
WITH ${EVENTS_CTE(ds, from, to)},
coh AS (SELECT env, u, MIN(d) AS fd FROM ev WHERE n = 'first_open' GROUP BY env, u),
act AS (SELECT DISTINCT u, d FROM ev),
x AS (
  SELECT c.env, c.u, c.fd,
    LOGICAL_OR(DATE_DIFF(a.d, c.fd, DAY) = 1) AS d1,
    LOGICAL_OR(DATE_DIFF(a.d, c.fd, DAY) = 7) AS d7,
    LOGICAL_OR(DATE_DIFF(a.d, c.fd, DAY) = 30) AS d30,
    LOGICAL_OR(DATE_DIFF(a.d, c.fd, DAY) BETWEEN 7 AND 13) AS w1,
    LOGICAL_OR(DATE_DIFF(a.d, c.fd, DAY) BETWEEN 28 AND 34) AS w4
  FROM coh c LEFT JOIN act a ON a.u = c.u
  GROUP BY c.env, c.u, c.fd)
SELECT env,
  COUNTIF(fd <= DATE_SUB('${to}', INTERVAL 1 DAY)) AS d1_cohort, COUNTIF(d1 AND fd <= DATE_SUB('${to}', INTERVAL 1 DAY)) AS d1_returned,
  COUNTIF(fd <= DATE_SUB('${to}', INTERVAL 7 DAY)) AS d7_cohort, COUNTIF(d7 AND fd <= DATE_SUB('${to}', INTERVAL 7 DAY)) AS d7_returned,
  COUNTIF(fd <= DATE_SUB('${to}', INTERVAL 30 DAY)) AS d30_cohort, COUNTIF(d30 AND fd <= DATE_SUB('${to}', INTERVAL 30 DAY)) AS d30_returned,
  COUNTIF(fd <= DATE_SUB('${to}', INTERVAL 13 DAY)) AS w1_cohort, COUNTIF(w1 AND fd <= DATE_SUB('${to}', INTERVAL 13 DAY)) AS w1_returned,
  COUNTIF(fd <= DATE_SUB('${to}', INTERVAL 34 DAY)) AS w4_cohort, COUNTIF(w4 AND fd <= DATE_SUB('${to}', INTERVAL 34 DAY)) AS w4_returned
FROM x GROUP BY env ORDER BY env`;
}

function byVersionSql(ds) {
    const { to } = period;
    return `
WITH ${EVENTS_CTE(ds, addDays(to, -27), to)},
games AS (SELECT env, ver, game_id, SUM(play_seconds) AS secs, SUM(turns) AS turns
          FROM ev WHERE n = 'game_summary' AND game_id IS NOT NULL GROUP BY env, ver, game_id)
SELECT e.env, e.ver,
  COUNT(DISTINCT e.u) AS users,
  COUNT(DISTINCT CONCAT(e.u, CAST(e.d AS STRING))) AS user_days,
  COUNTIF(e.n = 'game_start') AS games_started,
  ANY_VALUE((SELECT AVG(secs) / 60 FROM games g WHERE g.env = e.env AND g.ver = e.ver)) AS avg_game_minutes,
  ANY_VALUE((SELECT AVG(turns) FROM games g WHERE g.env = e.env AND g.ver = e.ver)) AS avg_turns_per_game,
  COUNTIF(e.n = 'ad_impression') AS ad_impressions,
  SUM(IF(e.n = 'ad_impression', e.ad_value, 0)) AS ad_revenue
FROM ev e GROUP BY e.env, e.ver ORDER BY e.env, e.ver`;
}

function byKitSql(ds) {
    const { from, to } = period;
    return `
WITH ${EVENTS_CTE(ds, from, to)},
games AS (SELECT env, kit, game_id, SUM(play_seconds) AS secs, SUM(turns) AS turns
          FROM ev WHERE n = 'game_summary' AND game_id IS NOT NULL GROUP BY env, kit, game_id),
starts AS (SELECT env, kit, game_id, ANY_VALUE(mode) AS mode, ANY_VALUE(players) AS players
           FROM ev WHERE n = 'game_start' GROUP BY env, kit, game_id)
SELECT e.env, e.kit,
  COUNT(DISTINCT e.u) AS users,
  COUNTIF(e.n = 'game_start') AS games_started,
  ANY_VALUE((SELECT AVG(secs) / 60 FROM games g WHERE g.env = e.env AND g.kit = e.kit)) AS avg_game_minutes,
  ANY_VALUE((SELECT AVG(players) FROM starts s WHERE s.env = e.env AND s.kit = e.kit)) AS avg_players,
  ANY_VALUE((SELECT COUNTIF(mode = 'timer') / NULLIF(COUNT(*), 0) FROM starts s WHERE s.env = e.env AND s.kit = e.kit)) AS timer_mode_share
FROM ev e GROUP BY e.env, e.kit ORDER BY e.env, users DESC`;
}

async function collectBigQuery() {
    const token = await serviceAccountToken('https://www.googleapis.com/auth/cloud-platform');
    const list = await http(`https://bigquery.googleapis.com/bigquery/v2/projects/${PROJECT}/datasets`, { token });
    const ds = (list.datasets ?? []).map((d) => d.datasetReference.datasetId).find((id) => id.startsWith('analytics_'));
    if (!ds) return { status: 'no_data', note: 'Датасет analytics_* ещё не создан: выгрузка появляется через сутки после первых событий' };

    const summary = await bqQuery(token, summarySql(ds));
    for (const s of summary) {
        s.games_per_wau = s.wau ? round(s.games_started / s.wau) : null;
        s.activation_rate = s.new_users ? round(s.new_users_with_game / s.new_users) : null;
        s.first_game_real_rate = s.new_users_with_game ? round(s.first_games_real / s.new_users_with_game) : null;
        s.wau_mau = s.mau_28d ? round(s.wau / s.mau_28d) : null;
        s.ad_impressions_per_dau = s.user_days ? round(s.ad_impressions / s.user_days) : null;
        s.arpdau = s.user_days && s.ad_revenue != null ? round(s.ad_revenue / s.user_days, 6) : null;
    }
    const retention = await bqQuery(token, retentionSql(ds));
    for (const r of retention) for (const k of ['d1', 'd7', 'd30', 'w1', 'w4']) r[`${k}_rate`] = r[`${k}_cohort`] ? round(r[`${k}_returned`] / r[`${k}_cohort`]) : null;
    const by_version = await bqQuery(token, byVersionSql(ds));
    const by_kit = await bqQuery(token, byKitSql(ds));
    return { status: 'ok', dataset: ds, summary, retention, by_version_28d: by_version, by_kit_7d: by_kit };
}

// ---------- AdMob ----------
async function collectAdMob() {
    const token = await admobToken();
    const accounts = await http('https://admob.googleapis.com/v1/accounts', { token });
    const account = accounts.account?.[0]?.name;
    if (!account) throw new Error('Аккаунт AdMob не найден');
    const report = async (dimensions, from, to) => {
        const rows = await http(`https://admob.googleapis.com/v1/${account}/networkReport:generate`, {
            method: 'POST', token,
            body: { reportSpec: {
                dateRange: { startDate: parts(from), endDate: parts(to) },
                dimensions,
                metrics: ['AD_REQUESTS', 'MATCHED_REQUESTS', 'IMPRESSIONS', 'CLICKS', 'ESTIMATED_EARNINGS'],
                localizationSettings: { currencyCode: 'USD' },
            } },
        });
        return (Array.isArray(rows) ? rows : []).filter((x) => x.row).map(({ row }) => {
            const o = {};
            for (const [k, v] of Object.entries(row.dimensionValues ?? {})) o[k.toLowerCase()] = v.value;
            for (const [k, v] of Object.entries(row.metricValues ?? {})) {
                o[k.toLowerCase()] = v.microsValue != null ? +v.microsValue / 1e6 : v.integerValue != null ? +v.integerValue : v.doubleValue;
            }
            return o;
        });
    };
    const derive = (o) => ({
        ...o,
        match_rate: o.ad_requests ? round(o.matched_requests / o.ad_requests) : null,
        ctr: o.impressions ? round(o.clicks / o.impressions) : null,
        ecpm_usd: o.impressions ? round((o.estimated_earnings / o.impressions) * 1000) : null,
    });
    const daily = await report(['DATE'], period.from, period.to);
    const total = daily.reduce((a, r) => {
        for (const k of ['ad_requests', 'matched_requests', 'impressions', 'clicks', 'estimated_earnings']) a[k] = (a[k] ?? 0) + (r[k] ?? 0);
        return a;
    }, {});
    const byCountry = (await report(['COUNTRY'], period.from, period.to))
        .sort((a, b) => (b.estimated_earnings ?? 0) - (a.estimated_earnings ?? 0)).slice(0, 10).map(derive);
    return { status: 'ok', currency: 'USD', total: derive(total), daily: daily.map(derive), top_countries: byCountry };
}

// ---------- Google Play Vitals ----------
async function collectVitals() {
    const token = await serviceAccountToken('https://www.googleapis.com/auth/playdeveloperreporting');
    const base = `https://playdeveloperreporting.googleapis.com/v1beta1/apps/${PACKAGE}`;
    const one = async (set, rateMetric) => {
        const meta = await http(`${base}/${set}`, { token });
        const fresh = meta.freshnessInfo?.freshnesses?.find((f) => f.aggregationPeriod === 'DAILY')?.latestEndTime;
        if (!fresh) return { status: 'no_data' };
        const endD = `${fresh.year}-${String(fresh.month).padStart(2, '0')}-${String(fresh.day).padStart(2, '0')}`;
        const startD = addDays(endD, -28);
        const r = await http(`${base}/${set}:query`, {
            method: 'POST', token,
            body: {
                timelineSpec: {
                    aggregationPeriod: 'DAILY',
                    startTime: { ...parts(startD), timeZone: fresh.timeZone },
                    endTime: { ...parts(endD), timeZone: fresh.timeZone },
                },
                metrics: [rateMetric, 'distinctUsers'],
            },
        });
        let users = 0, weighted = 0;
        for (const row of r.rows ?? []) {
            const m = Object.fromEntries((row.metrics ?? []).map((x) => [x.metric, +(x.decimalValue?.value ?? 0)]));
            users += m.distinctUsers ?? 0;
            weighted += (m[rateMetric] ?? 0) * (m.distinctUsers ?? 0);
        }
        return { status: 'ok', period: { from: startD, to: endD }, [rateMetric]: users ? round(weighted / users, 6) : null, user_days: users };
    };
    return {
        crash: await one('crashRateMetricSet', 'userPerceivedCrashRate'),
        anr: await one('anrRateMetricSet', 'userPerceivedAnrRate'),
    };
}

// ---------- Отзывы Google Play ----------
// API отдаёт отзывы, созданные или изменённые за последнюю неделю — как раз период сводки.
async function collectReviews() {
    const token = await serviceAccountToken('https://www.googleapis.com/auth/androidpublisher', env.PLAY_SERVICE_ACCOUNT_JSON, 'PLAY_SERVICE_ACCOUNT_JSON');
    const reviews = [];
    let next = '';
    do {
        const r = await http(`https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${PACKAGE}/reviews?maxResults=100${next ? `&token=${next}` : ''}`, { token });
        for (const rv of r.reviews ?? []) {
            const user = rv.comments?.find((c) => c.userComment)?.userComment;
            const dev = rv.comments?.find((c) => c.developerComment)?.developerComment;
            if (!user) continue;
            // Имя автора не сохраняем: в сводке только то, что нужно для работы
            reviews.push({
                review_id: rv.reviewId,
                rating: user.starRating,
                language: user.reviewerLanguage,
                text: user.text?.trim(),
                app_version: user.appVersionName ? `${user.appVersionName} (${user.appVersionCode})` : null,
                device: user.deviceMetadata?.productName ?? user.device ?? null,
                android: user.androidOsVersion ?? null,
                updated: user.lastModified?.seconds ? new Date(+user.lastModified.seconds * 1000).toISOString() : null,
                replied: !!dev,
            });
        }
        next = r.tokenPagination?.nextPageToken ?? '';
    } while (next);
    const avg = reviews.length ? round(reviews.reduce((a, r) => a + (r.rating ?? 0), 0) / reviews.length, 2) : null;
    return { status: 'ok', count: reviews.length, avg_rating: avg, unanswered: reviews.filter((r) => !r.replied).length, reviews };
}

// ---------- запуск ----------
async function safe(fn) {
    try { return await fn(); } catch (e) { return { status: 'error', error: String(e.message ?? e) }; }
}

const snapshot = {
    generated_at: new Date().toISOString(),
    period,
    sources: {
        bigquery: await safe(collectBigQuery),
        admob: await safe(collectAdMob),
        play_vitals: await safe(collectVitals),
        play_reviews: await safe(collectReviews),
        play_store: { status: 'not_configured', note: 'Установки и конверсия страницы: нужен ID бакета массовых отчётов Play Console' },
    },
};
process.stdout.write(JSON.stringify(snapshot, null, 2) + '\n');
