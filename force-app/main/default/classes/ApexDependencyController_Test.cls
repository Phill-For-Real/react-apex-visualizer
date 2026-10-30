@IsTest
public class ApexDependencyController_Test {

    /**
     * Minimal mock for the Tooling API query callout. Each test configures
     * the status code / body it wants back so we can exercise both the
     * happy path and the graceful-degradation path without a live org.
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

    @IsTest
    static void testMissingComponentIdReturnsGracefulEmptyResult() {
        RestRequest req = new RestRequest();
        req.resourcePath = '/apex-dependency-graph/dependencies';
        req.requestUri = '/services/apexrest/apex-dependency-graph/dependencies';
        req.httpMethod = 'GET';

        RestContext.request = req;
        RestContext.response = new RestResponse();

        ApexDependencyController.doGet();

        System.assertEquals(200, RestContext.response.statusCode);
        Map<String, Object> body = (Map<String, Object>) JSON.deserializeUntyped(
            RestContext.response.responseBody.toString()
        );
        System.assertEquals(false, body.get('available'));
    }

    @IsTest
    static void testNotFoundEndpoint() {
        RestRequest req = new RestRequest();
        req.resourcePath = '/apex-dependency-graph/invalid';
        req.requestUri = '/services/apexrest/apex-dependency-graph/invalid';
        req.httpMethod = 'GET';

        RestContext.request = req;
        RestContext.response = new RestResponse();

        ApexDependencyController.doGet();

        System.assertEquals(404, RestContext.response.statusCode);
    }

    @IsTest
    static void testReturnsDependencyEdgesOnSuccessfulToolingQuery() {
        String mockBody = JSON.serialize(
            new Map<String, Object>{
                'size' => 1,
                'totalSize' => 1,
                'done' => true,
                'records' => new List<Object>{
                    new Map<String, Object>{
                        'MetadataComponentId' => '01p000000000001',
                        'MetadataComponentName' => 'AccountTrigger',
                        'MetadataComponentType' => 'ApexTrigger',
                        'RefMetadataComponentId' => '01p000000000002',
                        'RefMetadataComponentName' => 'AccountHandler',
                        'RefMetadataComponentType' => 'ApexClass'
                    }
                }
            }
        );
        Test.setMock(HttpCalloutMock.class, new ToolingQueryMock(200, mockBody));

        RestRequest req = new RestRequest();
        req.resourcePath = '/apex-dependency-graph/dependencies';
        req.requestUri = '/services/apexrest/apex-dependency-graph/dependencies?componentId=01p000000000001';
        req.params.put('componentId', '01p000000000001');
        req.httpMethod = 'GET';

        RestContext.request = req;
        RestContext.response = new RestResponse();

        Test.startTest();
        ApexDependencyController.doGet();
        Test.stopTest();

        System.assertEquals(200, RestContext.response.statusCode);
        Map<String, Object> body = (Map<String, Object>) JSON.deserializeUntyped(
            RestContext.response.responseBody.toString()
        );
        System.assertEquals(true, body.get('available'));
        List<Object> edges = (List<Object>) body.get('edges');
        System.assertEquals(1, edges.size());
        Map<String, Object> edge = (Map<String, Object>) edges[0];
        System.assertEquals('AccountTrigger', edge.get('sourceName'));
        System.assertEquals('AccountHandler', edge.get('targetName'));
        System.assertEquals('ApexClass', edge.get('targetType'));
    }

    @IsTest
    static void testDegradesGracefullyOnToolingApiFailure() {
        // Simulates the Beta API being unavailable in this org/release -
        // the controller must not throw/500, it must return available=false.
        Test.setMock(HttpCalloutMock.class, new ToolingQueryMock(500, '{"error":"boom"}'));

        RestRequest req = new RestRequest();
        req.resourcePath = '/apex-dependency-graph/dependencies';
        req.requestUri = '/services/apexrest/apex-dependency-graph/dependencies?componentId=01p000000000001';
        req.params.put('componentId', '01p000000000001');
        req.httpMethod = 'GET';

        RestContext.request = req;
        RestContext.response = new RestResponse();

        Test.startTest();
        ApexDependencyController.doGet();
        Test.stopTest();

        System.assertEquals(200, RestContext.response.statusCode);
        Map<String, Object> body = (Map<String, Object>) JSON.deserializeUntyped(
            RestContext.response.responseBody.toString()
        );
        System.assertEquals(false, body.get('available'));
        System.assertNotEquals(null, body.get('message'));
    }

    @IsTest
    static void testDegradesGracefullyOnMalformedJsonResponse() {
        Test.setMock(HttpCalloutMock.class, new ToolingQueryMock(200, 'not json'));

        RestRequest req = new RestRequest();
        req.resourcePath = '/apex-dependency-graph/dependencies';
        req.requestUri = '/services/apexrest/apex-dependency-graph/dependencies?componentId=01p000000000001';
        req.params.put('componentId', '01p000000000001');
        req.httpMethod = 'GET';

        RestContext.request = req;
        RestContext.response = new RestResponse();

        Test.startTest();
        ApexDependencyController.doGet();
        Test.stopTest();

        System.assertEquals(200, RestContext.response.statusCode);
        Map<String, Object> body = (Map<String, Object>) JSON.deserializeUntyped(
            RestContext.response.responseBody.toString()
        );
        System.assertEquals(false, body.get('available'));
    }
}
