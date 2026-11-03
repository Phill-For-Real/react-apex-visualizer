/**
 * REST endpoint that surfaces ApexLog (debug log) listing and retrieval for
 * the Phase 3 "runtime overlay" feature.
 *
 * Why this class makes a real HTTP callout (unlike ApexSourceBrowserController):
 * ApexLog is genuinely Tooling API-only - like MetadataComponentDependency in
 * Phase 2, it is NOT exposed to Apex's own database layer the way
 * ApexClass/ApexTrigger.Body is. Listing logs requires the external Tooling
 * API query endpoint (/services/data/v{ver}/tooling/query), and fetching a
 * given log's actual line-by-line body requires the Tooling API's ApexLog
 * Body sub-resource (/services/data/v{ver}/tooling/sobjects/ApexLog/{id}/Body).
 * Both are reached via the same same-org HTTP callout pattern as
 * ApexDependencyController, authenticated with the running user's own session
 * (UserInfo.getSessionId()) - no separate auth flow, no new privilege beyond
 * what the logged-in admin already has.
 *
 * Remote Site Setting / callout authorization note: same exemption as
 * ApexDependencyController - see that class's header comment and
 * docs/design.md section 9. This controller also builds its endpoint from
 * Url.getOrgDomainUrl(), so no RemoteSiteSetting metadata component is
 * needed here either.
 *
 * Scope decision: reading existing logs only, not provisioning new ones.
 * Capturing a *new* log would require creating/managing TraceFlag and
 * DebugLevel records (also Tooling-API-only, same callout pattern) with a
 * hard <24h ExpirationDate constraint. That is deliberately out of scope for
 * this phase - see docs/design.md section 10 for the full reasoning. This
 * controller only reads ApexLog records that already exist in the org from
 * normal usage (e.g. an admin with a personal trace flag already running, or
 * Apex Replay Debugger logs).
 *
 * Every failure path (callout error, non-200 Tooling API response,
 * malformed/empty JSON) degrades to a graceful HTTP 200 with
 * available=false, following ApexDependencyController's precedent, so the
 * client can show a non-blocking notice instead of crashing.
 *
 * Endpoint: /services/apexrest/apex-log-reader/*
 * GET /logs                 - list recent ApexLog records for the running
 *                              user (LogUserId = UserInfo.getUserId()),
 *                              newest first. Pass ?scope=all to list across
 *                              all users (requires the running user to have
 *                              visibility into other users' logs; still
 *                              degrades gracefully if the org denies it).
 * GET /logs/{id}/body        - fetch one log's raw line-by-line body text.
 */
@RestResource(urlMapping='/apex-log-reader/*')
global class ApexLogController {

    global class LogSummary {
        public String id;
        public String operation;
        public String status;
        public String logUserId;
        public Integer logLength;
        public String startTime;
        public Integer durationMilliseconds;

        public LogSummary(
            String id,
            String operation,
            String status,
            String logUserId,
            Integer logLength,
            String startTime,
            Integer durationMilliseconds
        ) {
            this.id = id;
            this.operation = operation;
            this.status = status;
            this.logUserId = logUserId;
            this.logLength = logLength;
            this.startTime = startTime;
            this.durationMilliseconds = durationMilliseconds;
        }
    }

    global class LogListResult {
        public List<LogSummary> logs = new List<LogSummary>();
        // True only when the Tooling API call itself succeeded (HTTP 200 with
        // parseable JSON) - mirrors ApexDependencyController.DependencyResult.
        public Boolean available = false;
        public String message;
    }

    global class LogBodyResult {
        public String id;
        public String body;
        public Boolean available = false;
        public String message;
    }

    private static final String API_VERSION = '62.0';
    private static final Integer MAX_LOGS = 50;

    @HttpGet
    global static void doGet() {
        RestRequest req = RestContext.request;
        RestResponse res = RestContext.response;

        // RestRequest.resourcePath holds the literal @RestResource urlMapping
        // pattern string, NOT the resolved request path - requestUri is the
        // actual resolved path to match against. Confirmed empirically
        // against a live org (see ApexSourceBrowserController's header
        // comment for the full story).
        String path = stripQueryString(req.requestUri);

        if (path == '/apex-log-reader/logs') {
            listLogs(req.params.get('scope'), res);
        } else if (path.startsWith('/apex-log-reader/logs/') && path.endsWith('/body')) {
            String logId = path.substring(
                '/apex-log-reader/logs/'.length(),
                path.length() - '/body'.length()
            );
            getLogBody(logId, res);
        } else {
            res.statusCode = 404;
            res.responseBody = Blob.valueOf(
                JSON.serialize(new Map<String, String>{ 'error' => 'Not found', 'requestUri' => req.requestUri })
            );
        }
    }

    private static String stripQueryString(String uri) {
        Integer questionMarkIndex = uri.indexOf('?');
        return questionMarkIndex >= 0 ? uri.substring(0, questionMarkIndex) : uri;
    }

    private static void writeJson(RestResponse res, Integer statusCode, Object payload) {
        res.statusCode = statusCode;
        res.responseBody = Blob.valueOf(JSON.serialize(payload));
    }

    @TestVisible
    private static void listLogs(String scope, RestResponse res) {
        LogListResult result = new LogListResult();

        try {
            String whereClause = (scope == 'all')
                ? ''
                : 'WHERE LogUserId = \'' + String.escapeSingleQuotes(UserInfo.getUserId()) + '\' ';
            String query =
                'SELECT Id, Operation, Status, LogUserId, LogLength, StartTime, DurationMilliseconds ' +
                'FROM ApexLog ' +
                whereClause +
                'ORDER BY StartTime DESC LIMIT ' +
                MAX_LOGS;

            List<Map<String, Object>> records = toolingQuery(query);

            for (Map<String, Object> record : records) {
                result.logs.add(
                    new LogSummary(
                        (String) record.get('Id'),
                        (String) record.get('Operation'),
                        (String) record.get('Status'),
                        (String) record.get('LogUserId'),
                        record.get('LogLength') != null ? Integer.valueOf(record.get('LogLength')) : null,
                        (String) record.get('StartTime'),
                        record.get('DurationMilliseconds') != null
                            ? Integer.valueOf(record.get('DurationMilliseconds'))
                            : null
                    )
                );
            }
            result.available = true;
        } catch (Exception e) {
            // ApexLog availability can vary (no trace flag active, no
            // permission to see others' logs with scope=all, callout
            // failure) - degrade to an empty, non-erroring result rather
            // than surfacing a 500 that would crash the client UI.
            result.available = false;
            result.message = 'Log list unavailable: ' + e.getMessage();
        }

        writeJson(res, 200, result);
    }

    @TestVisible
    private static void getLogBody(String logId, RestResponse res) {
        LogBodyResult result = new LogBodyResult();
        result.id = logId;

        if (String.isBlank(logId)) {
            result.message = 'logId path segment is required';
            writeJson(res, 200, result);
            return;
        }

        try {
            result.body = fetchLogBody(logId);
            result.available = true;
        } catch (Exception e) {
            result.available = false;
            result.message = 'Log body unavailable: ' + e.getMessage();
        }

        writeJson(res, 200, result);
    }

    /**
     * Issues a same-org callout to the Tooling API's ApexLog Body
     * sub-resource, which returns the raw log text directly (not wrapped in
     * JSON) - unlike the query endpoint used by toolingQuery().
     */
    @TestVisible
    private static String fetchLogBody(String logId) {
        String endpoint =
            Url.getOrgDomainUrl().toExternalForm() +
            '/services/data/v' +
            API_VERSION +
            '/tooling/sobjects/ApexLog/' +
            EncodingUtil.urlEncode(logId, 'UTF-8') +
            '/Body';

        HttpRequest httpReq = new HttpRequest();
        httpReq.setEndpoint(endpoint);
        httpReq.setMethod('GET');
        httpReq.setHeader('Authorization', 'Bearer ' + UserInfo.getSessionId());
        httpReq.setTimeout(20000);

        Http http = new Http();
        HttpResponse httpRes = http.send(httpReq);

        if (httpRes.getStatusCode() != 200) {
            throw new LogQueryException(
                'Tooling API log body fetch returned HTTP ' + httpRes.getStatusCode() + ': ' + httpRes.getBody()
            );
        }

        return httpRes.getBody();
    }

    /**
     * Issues a same-org Tooling API query callout, authenticated with the
     * running user's own session. Endpoint built from Url.getOrgDomainUrl()
     * for the same documented RemoteSiteSetting exemption as
     * ApexDependencyController.toolingQuery() - see that method's comment.
     */
    @TestVisible
    private static List<Map<String, Object>> toolingQuery(String soql) {
        String endpoint =
            Url.getOrgDomainUrl().toExternalForm() +
            '/services/data/v' +
            API_VERSION +
            '/tooling/query?q=' +
            EncodingUtil.urlEncode(soql, 'UTF-8');

        HttpRequest httpReq = new HttpRequest();
        httpReq.setEndpoint(endpoint);
        httpReq.setMethod('GET');
        httpReq.setHeader('Authorization', 'Bearer ' + UserInfo.getSessionId());
        httpReq.setHeader('Content-Type', 'application/json');
        httpReq.setTimeout(20000);

        Http http = new Http();
        HttpResponse httpRes = http.send(httpReq);

        if (httpRes.getStatusCode() != 200) {
            throw new LogQueryException(
                'Tooling API query returned HTTP ' + httpRes.getStatusCode() + ': ' + httpRes.getBody()
            );
        }

        Map<String, Object> parsed = (Map<String, Object>) JSON.deserializeUntyped(httpRes.getBody());
        List<Object> rawRecords = (List<Object>) parsed.get('records');
        List<Map<String, Object>> records = new List<Map<String, Object>>();
        if (rawRecords != null) {
            for (Object rawRecord : rawRecords) {
                records.add((Map<String, Object>) rawRecord);
            }
        }
        return records;
    }

    public class LogQueryException extends Exception {}
}
