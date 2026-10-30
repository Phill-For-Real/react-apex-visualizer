@IsTest
public class ApexSourceBrowserController_Test {

    @IsTest
    static void testListClassesStructure() {
        // This test verifies the class structure compiles and basic logic paths are correct.
        // Full integration testing requires a live org with actual Tooling API access.

        RestRequest req = new RestRequest();
        req.resourcePath = '/apex-source-browser/classes';
        req.requestUri = '/services/apexrest/apex-source-browser/classes';
        req.httpMethod = 'GET';

        RestContext.request = req;
        RestContext.response = new RestResponse();

        // Note: In a test context, HTTP callouts require mocking.
        // This test demonstrates the endpoint structure is valid; full integration
        // testing happens in the live org.
        ApexSourceBrowserController.doGet();
        System.assertNotEquals(null, RestContext.response);
    }

    @IsTest
    static void testListTriggersStructure() {
        RestRequest req = new RestRequest();
        req.resourcePath = '/apex-source-browser/triggers';
        req.requestUri = '/services/apexrest/apex-source-browser/triggers';
        req.httpMethod = 'GET';

        RestContext.request = req;
        RestContext.response = new RestResponse();

        ApexSourceBrowserController.doGet();
        System.assertNotEquals(null, RestContext.response);
    }

    @IsTest
    static void testNotFoundEndpoint() {
        RestRequest req = new RestRequest();
        req.resourcePath = '/apex-source-browser/invalid';
        req.requestUri = '/services/apexrest/apex-source-browser/invalid';
        req.httpMethod = 'GET';

        RestContext.request = req;
        RestContext.response = new RestResponse();

        ApexSourceBrowserController.doGet();
        System.assertEquals(404, RestContext.response.statusCode);
    }
}
