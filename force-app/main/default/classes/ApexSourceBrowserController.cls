/**
 * REST endpoint for browsing Apex classes and triggers in the org.
 *
 * ApexClass/ApexTrigger (including Body) aren't reachable from the client's
 * permitted API list (GraphQL/UI API) - that's a Tooling API-only surface.
 * But that restriction is on the external REST /query endpoint, not on Apex's
 * own database access: Apex code can query ApexClass/ApexTrigger directly via
 * plain SOQL with no callout involved. This proxy exposes that query result
 * to the client via sdk.fetch (permitted), per this project's data-access
 * convention of routing Tooling-API-only data through an Apex REST proxy.
 *
 * Endpoint: /services/apexrest/apex-source-browser/*
 * GET /classes       - list all ApexClass records (name only, for search/browse)
 * GET /classes/{id}  - fetch one ApexClass with Body
 * GET /triggers      - list all ApexTrigger records
 * GET /triggers/{id} - fetch one ApexTrigger with Body
 */
@RestResource(urlMapping='/apex-source-browser/*')
global class ApexSourceBrowserController {

    global class SourceRecord {
        public String id;
        public String name;
        public String type; // 'Class' or 'Trigger'
        public String body;
        // True when Body is the literal placeholder "(hidden)" Salesforce
        // returns for managed-package/certified components whose source the
        // running user isn't entitled to see - not a real Apex body, so the
        // client must not feed it into the Apex parser.
        public Boolean isHidden;

        public SourceRecord(String id, String name, String type, String body) {
            this.id = id;
            this.name = name;
            this.type = type;
            this.isHidden = body == '(hidden)';
            this.body = body;
        }
    }

    global class SourceListItem {
        public String id;
        public String name;
        public String type; // 'Class' or 'Trigger'

        public SourceListItem(String id, String name, String type) {
            this.id = id;
            this.name = name;
            this.type = type;
        }
    }

    @HttpGet
    global static void doGet() {
        RestRequest req = RestContext.request;
        RestResponse res = RestContext.response;

        // RestRequest.resourcePath holds the literal @RestResource urlMapping
        // pattern string (e.g. "/services/apexrest/apex-source-browser/*"),
        // NOT the resolved request path - requestUri is the actual resolved
        // path to match against. Confirmed empirically against a live org;
        // this is the opposite of what the class's original implementation
        // assumed, which made every route comparison below always fail.
        String path = stripQueryString(req.requestUri);

        if (path == '/apex-source-browser/classes') {
            listClasses(res);
        } else if (path.startsWith('/apex-source-browser/classes/')) {
            String classId = path.substring('/apex-source-browser/classes/'.length());
            getClass(classId, res);
        } else if (path == '/apex-source-browser/triggers') {
            listTriggers(res);
        } else if (path.startsWith('/apex-source-browser/triggers/')) {
            String triggerId = path.substring('/apex-source-browser/triggers/'.length());
            getTrigger(triggerId, res);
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

    private static void writeError(RestResponse res, Integer statusCode, String message) {
        writeJson(res, statusCode, new Map<String, String>{ 'error' => message });
    }

    private static void listClasses(RestResponse res) {
        try {
            List<SourceListItem> items = new List<SourceListItem>();
            // Namespaced classes belong to an installed package (managed or
            // unmanaged) and Salesforce always returns "(hidden)" for their
            // Body regardless of who's asking - there is never anything
            // parseable to show, so exclude them from the browse list
            // entirely rather than let the user click into a dead end.
            for (ApexClass cls : [SELECT Id, Name FROM ApexClass WHERE NamespacePrefix = null ORDER BY Name]) {
                items.add(new SourceListItem(cls.Id, cls.Name, 'Class'));
            }
            writeJson(res, 200, items);
        } catch (Exception e) {
            writeError(res, 500, e.getMessage());
        }
    }

    private static void getClass(String classId, RestResponse res) {
        try {
            List<ApexClass> matches = [SELECT Id, Name, Body FROM ApexClass WHERE Id = :classId LIMIT 1];
            if (matches.isEmpty()) {
                writeError(res, 404, 'ApexClass not found');
                return;
            }
            ApexClass cls = matches[0];
            writeJson(res, 200, new SourceRecord(cls.Id, cls.Name, 'Class', cls.Body));
        } catch (Exception e) {
            writeError(res, 500, e.getMessage());
        }
    }

    private static void listTriggers(RestResponse res) {
        try {
            List<SourceListItem> items = new List<SourceListItem>();
            // Same reasoning as listClasses(): namespaced triggers belong to
            // an installed package and their Body is never visible either.
            for (ApexTrigger trg : [SELECT Id, Name FROM ApexTrigger WHERE NamespacePrefix = null ORDER BY Name]) {
                items.add(new SourceListItem(trg.Id, trg.Name, 'Trigger'));
            }
            writeJson(res, 200, items);
        } catch (Exception e) {
            writeError(res, 500, e.getMessage());
        }
    }

    private static void getTrigger(String triggerId, RestResponse res) {
        try {
            List<ApexTrigger> matches = [SELECT Id, Name, Body FROM ApexTrigger WHERE Id = :triggerId LIMIT 1];
            if (matches.isEmpty()) {
                writeError(res, 404, 'ApexTrigger not found');
                return;
            }
            ApexTrigger trg = matches[0];
            writeJson(res, 200, new SourceRecord(trg.Id, trg.Name, 'Trigger', trg.Body));
        } catch (Exception e) {
            writeError(res, 500, e.getMessage());
        }
    }
}
