@IsTest
public class ApexLogController_Test {

    /**
     * Minimal mock for the Tooling API query callout used by listLogs().
     * Each test configures the status code / body it wants back so we can
     * exercise both the happy path and the graceful-degradation path
     * without a live org - same pattern as ApexDependencyController_Test.
     */
    private class ToolingQueryMock implements HttpCalloutMock {
        private final Integer statusCode;
        private final String body;

        public ToolingQueryMock(Integer statusCode, String body) {
            this.statusCode = statusCode;
            this.body = body;
        }

        public HttpResponse respond(HttpRequest req) {
            System.assert(
                req.getEndpoint().contains('/tooling/query?q='),
                'Expected a Tooling API query endpoint, got: ' + req.getEndpoint()
            );
            System.assertEquals(
                'Bearer ' + UserInfo.getSessionId(),
                req.getHeader('Authorization'),
                'Expected the callout to be authenticated with the running user session'
            );

            HttpResponse res = new HttpResponse();
            res.setStatusCode(statusCode);
            res.setBody(body);
            return res;
        }
    }

    /**
     * Mock for the ApexLog Body sub-resource callout used by getLogBody().
     * Unlike the query endpoint, this returns raw text, not JSON.
     */
    private class LogBodyMock implements HttpCalloutMock {
        private final Integer statusCode;
        private final String body;

        public LogBodyMock(Integer statusCode, String body) {
            this.statusCode = statusCode;
            this.body = body;
        }

        public HttpResponse respond(HttpRequest req) {
            System.assert(
                req.getEndpoint().contains('/tooling/sobjects/ApexLog/') && req.getEndpoint().endsWith('/Body'),
                'Expected an ApexLog Body sub-resource endpoint, got: ' + req.getEndpoint()
            );
            System.assertEquals(
                'Bearer ' + UserInfo.getSessionId(),
                req.getHeader('Authorization'),
                'Expected the callout to be authenticated with the running user session'
            );

            HttpResponse res = new HttpResponse();
            res.setStatusCode(statusCode);
            res.setBody(body);
            return res;
        }
    }

    @IsTest
    static void testNotFoundEndpoint() {
        RestRequest req = new RestRequest();
        req.resourcePath = '/apex-log-reader/invalid';
        req.requestUri = '/services/apexrest/apex-log-reader/invalid';
        req.httpMethod = 'GET';

        RestContext.request = req;
        RestContext.response = new RestResponse();

        ApexLogController.doGet();

        System.assertEquals(404, RestContext.response.statusCode);
    }

    @IsTest
    static void testListLogsReturnsSummariesOnSuccessfulToolingQuery() {
        String mockBody = JSON.serialize(
            new Map<String, Object>{
                'size' => 1,
                'totalSize' => 1,
                'done' => true,
                'records' => new List<Object>{
                    new Map<String, Object>{
                        'Id' => '07L000000000001',
                        'Operation' => 'MyTrigger',
                        'Status' => 'Success',
                        'LogUserId' => UserInfo.getUserId(),
                        'LogLength' => 2048,
                        'StartTime' => '2026-10-31T12:00:00.000Z',
                        'DurationMilliseconds' => 123
                    }
                }
            }
        );
        Test.setMock(HttpCalloutMock.class, new ToolingQueryMock(200, mockBody));

        RestRequest req = new RestRequest();
        req.resourcePath = '/apex-log-reader/logs';
        req.requestUri = '/services/apexrest/apex-log-reader/logs';
        req.httpMethod = 'GET';

        RestContext.request = req;
        RestContext.response = new RestResponse();

        Test.startTest();
        ApexLogController.doGet();
        Test.stopTest();

        System.assertEquals(200, RestContext.response.statusCode);
        Map<String, Object> body = (Map<String, Object>) JSON.deserializeUntyped(
            RestContext.response.responseBody.toString()
        );
        System.assertEquals(true, body.get('available'));
        List<Object> logs = (List<Object>) body.get('logs');
        System.assertEquals(1, logs.size());
        Map<String, Object> logSummary = (Map<String, Object>) logs[0];
        System.assertEquals('MyTrigger', logSummary.get('operation'));
        System.assertEquals('Success', logSummary.get('status'));
        System.assertEquals(123, Integer.valueOf(logSummary.get('durationMilliseconds')));
    }

    @IsTest
    static void testListLogsWithAllScopeOmitsUserFilter() {
        String mockBody = JSON.serialize(
            new Map<String, Object>{ 'size' => 0, 'totalSize' => 0, 'done' => true, 'records' => new List<Object>() }
        );
        Test.setMock(HttpCalloutMock.class, new ToolingQueryMock(200, mockBody));

        RestRequest req = new RestRequest();
        req.resourcePath = '/apex-log-reader/logs';
        req.requestUri = '/services/apexrest/apex-log-reader/logs?scope=all';
        req.params.put('scope', 'all');
        req.httpMethod = 'GET';

        RestContext.request = req;
        RestContext.response = new RestResponse();

        Test.startTest();
        ApexLogController.doGet();
        Test.stopTest();

        System.assertEquals(200, RestContext.response.statusCode);
        Map<String, Object> body = (Map<String, Object>) JSON.deserializeUntyped(
            RestContext.response.responseBody.toString()
        );
        System.assertEquals(true, body.get('available'));
    }

    @IsTest
    static void testListLogsDegradesGracefullyOnToolingApiFailure() {
        Test.setMock(HttpCalloutMock.class, new ToolingQueryMock(500, '{"error":"boom"}'));

        RestRequest req = new RestRequest();
        req.resourcePath = '/apex-log-reader/logs';
        req.requestUri = '/services/apexrest/apex-log-reader/logs';
        req.httpMethod = 'GET';

        RestContext.request = req;
        RestContext.response = new RestResponse();

        Test.startTest();
        ApexLogController.doGet();
        Test.stopTest();

        System.assertEquals(200, RestContext.response.statusCode);
        Map<String, Object> body = (Map<String, Object>) JSON.deserializeUntyped(
            RestContext.response.responseBody.toString()
        );
        System.assertEquals(false, body.get('available'));
        System.assertNotEquals(null, body.get('message'));
    }

    @IsTest
    static void testListLogsDegradesGracefullyOnMalformedJsonResponse() {
        Test.setMock(HttpCalloutMock.class, new ToolingQueryMock(200, 'not json'));

        RestRequest req = new RestRequest();
        req.resourcePath = '/apex-log-reader/logs';
        req.requestUri = '/services/apexrest/apex-log-reader/logs';
        req.httpMethod = 'GET';

        RestContext.request = req;
        RestContext.response = new RestResponse();

        Test.startTest();
        ApexLogController.doGet();
        Test.stopTest();

        System.assertEquals(200, RestContext.response.statusCode);
        Map<String, Object> body = (Map<String, Object>) JSON.deserializeUntyped(
            RestContext.response.responseBody.toString()
        );
        System.assertEquals(false, body.get('available'));
    }

    @IsTest
    static void testGetLogBodyMissingIdReturnsGracefulEmptyResult() {
        RestRequest req = new RestRequest();
        req.resourcePath = '/apex-log-reader/logs//body';
        req.requestUri = '/services/apexrest/apex-log-reader/logs//body';
        req.httpMethod = 'GET';

        RestContext.request = req;
        RestContext.response = new RestResponse();

        ApexLogController.doGet();

        System.assertEquals(200, RestContext.response.statusCode);
        Map<String, Object> body = (Map<String, Object>) JSON.deserializeUntyped(
            RestContext.response.responseBody.toString()
        );
        System.assertEquals(false, body.get('available'));
    }

    @IsTest
    static void testGetLogBodyReturnsRawTextOnSuccess() {
        String rawLog =
            '12:00:00.0 (1000000)|CODE_UNIT_STARTED|[EXTERNAL]|01p000000000001|MyClass\n' +
            '12:00:00.0 (2000000)|SOQL_EXECUTE_BEGIN|[5]|Aggregations:0|SELECT Id FROM Account\n' +
            '12:00:00.0 (3000000)|SOQL_EXECUTE_END|[5]|Rows:3\n' +
            '12:00:00.0 (4000000)|CODE_UNIT_FINISHED|MyClass\n';
        Test.setMock(HttpCalloutMock.class, new LogBodyMock(200, rawLog));

        RestRequest req = new RestRequest();
        req.resourcePath = '/apex-log-reader/logs/07L000000000001/body';
        req.requestUri = '/services/apexrest/apex-log-reader/logs/07L000000000001/body';
        req.httpMethod = 'GET';

        RestContext.request = req;
        RestContext.response = new RestResponse();

        Test.startTest();
        ApexLogController.doGet();
        Test.stopTest();

        System.assertEquals(200, RestContext.response.statusCode);
        Map<String, Object> body = (Map<String, Object>) JSON.deserializeUntyped(
            RestContext.response.responseBody.toString()
        );
        System.assertEquals(true, body.get('available'));
        System.assertEquals('07L000000000001', body.get('id'));
        System.assert(((String) body.get('body')).contains('SOQL_EXECUTE_END'));
    }

    @IsTest
    static void testGetLogBodyDegradesGracefullyOnToolingApiFailure() {
        Test.setMock(HttpCalloutMock.class, new LogBodyMock(404, 'Not Found'));

        RestRequest req = new RestRequest();
        req.resourcePath = '/apex-log-reader/logs/07L000000000099/body';
        req.requestUri = '/services/apexrest/apex-log-reader/logs/07L000000000099/body';
        req.httpMethod = 'GET';

        RestContext.request = req;
        RestContext.response = new RestResponse();

        Test.startTest();
        ApexLogController.doGet();
        Test.stopTest();

        System.assertEquals(200, RestContext.response.statusCode);
        Map<String, Object> body = (Map<String, Object>) JSON.deserializeUntyped(
            RestContext.response.responseBody.toString()
        );
        System.assertEquals(false, body.get('available'));
        System.assertNotEquals(null, body.get('message'));
    }
}
