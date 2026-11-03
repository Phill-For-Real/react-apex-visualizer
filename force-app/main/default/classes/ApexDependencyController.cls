/**
 * REST endpoint that surfaces cross-component dependency data for a single
 * Apex class or trigger, for the Phase 2 "cross-component graph" feature.
 *
 * Why this class makes a real HTTP callout (unlike ApexSourceBrowserController):
 * MetadataComponentDependency is genuinely Tooling API-only - it is NOT exposed
 * to Apex's own database layer the way ApexClass/ApexTrigger.Body is. The only
 * way to query it is the external Tooling API query endpoint
 * (/services/data/v{ver}/tooling/query), so this controller performs a same-org
 * HTTP callout to that endpoint, authenticated with the running user's own
 * session (UserInfo.getSessionId()) - no separate auth flow, no new privilege
 * beyond what the logged-in admin already has.
 *
 * Remote Site Setting / callout authorization note:
 * Ordinarily any Apex HTTP callout requires a Remote Site Setting (or Named
 * Credential) registered for the target domain, and Salesforce does NOT
 * exempt same-org/self callouts from that rule in general. However, this
 * controller builds its endpoint from Url.getOrgDomainUrl(), and Salesforce's
 * own Apex reference documentation for that method states explicitly:
 * "You don't need a RemoteSiteSetting for your org to interact with the
 * Salesforce APIs using domain URLs retrieved with this method."
 * That is the documented exemption this class relies on - see getOrgDomainUrl()
 * usage below. No RemoteSiteSetting metadata component is deployed for this
 * feature; see docs/design.md section 9 for the full writeup of this decision.
 *
 * SymbolTable note: ApexClass.SymbolTable is a Tooling API-documented complex
 * type (see Tooling API's ApexClass/ApexClassMember reference) with no plain-
 * SOQL path from Apex - unlike Body, it is not available via Apex's own
 * database access. It would require this same callout pattern to reach. This
 * first version of the controller does not query it (MetadataComponentDependency
 * alone is enough to demonstrate the required trigger->class and class->class
 * edges); the callout helper here is structured so a future SymbolTable query
 * can reuse it.
 *
 * Beta risk (accepted, not re-litigated here): MetadataComponentDependency is
 * officially Beta ("for evaluation purposes only, not for production use").
 * Availability and shape can vary by org/release. Every path through this
 * class that can fail (callout error, non-200 response, empty/malformed
 * results) returns a 200 with an empty edge list rather than a 500, so the
 * client can degrade gracefully instead of crashing.
 *
 * Endpoint: /services/apexrest/apex-dependency-graph/*
 * GET /dependencies?componentId={id}  - edges where componentId is the source
 *                                        OR the target of a dependency
 */
@RestResource(urlMapping='/apex-dependency-graph/*')
global class ApexDependencyController {

    global class DependencyEdge {
        public String sourceId;
        public String sourceName;
        public String sourceType;
        public String targetId;
        public String targetName;
        public String targetType;

        public DependencyEdge(
            String sourceId,
            String sourceName,
            String sourceType,
            String targetId,
            String targetName,
            String targetType
        ) {
            this.sourceId = sourceId;
            this.sourceName = sourceName;
            this.sourceType = sourceType;
            this.targetId = targetId;
            this.targetName = targetName;
            this.targetType = targetType;
        }
    }

    global class DependencyResult {
        public List<DependencyEdge> edges = new List<DependencyEdge>();
        // True only when the Tooling API call itself succeeded (HTTP 200 with
        // parseable JSON). False covers both "no dependencies" and "the Beta
        // API failed/was unavailable" - the client treats both as a graceful
        // empty state, but this flag lets it show a distinct notice for the
        // latter if desired.
        public Boolean available = false;
        public String message;
    }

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

        if (path == '/apex-dependency-graph/dependencies') {
            String componentId = req.params.get('componentId');
            getDependencies(componentId, res);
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
    private static void getDependencies(String componentId, RestResponse res) {
        DependencyResult result = new DependencyResult();

        if (String.isBlank(componentId)) {
            result.message = 'componentId query parameter is required';
            writeJson(res, 200, result);
            return;
        }

        try {
            String escapedId = String.escapeSingleQuotes(componentId);
            String query =
                'SELECT MetadataComponentId, MetadataComponentName, MetadataComponentType, ' +
                'RefMetadataComponentId, RefMetadataComponentName, RefMetadataComponentType ' +
                'FROM MetadataComponentDependency ' +
                'WHERE MetadataComponentId = \'' + escapedId + '\' ' +
                'OR RefMetadataComponentId = \'' + escapedId + '\'';

            List<Map<String, Object>> records = toolingQuery(query);

            for (Map<String, Object> record : records) {
                result.edges.add(
                    new DependencyEdge(
                        (String) record.get('MetadataComponentId'),
                        (String) record.get('MetadataComponentName'),
                        (String) record.get('MetadataComponentType'),
                        (String) record.get('RefMetadataComponentId'),
                        (String) record.get('RefMetadataComponentName'),
                        (String) record.get('RefMetadataComponentType')
                    )
                );
            }
            result.available = true;
        } catch (Exception e) {
            // MetadataComponentDependency is Beta: availability varies by org
            // and release, and the callout itself can fail for reasons outside
            // our control. Degrade to an empty, non-erroring result rather
            // than surfacing a 500 that would crash the client UI.
            result.available = false;
            result.message = 'Dependency data unavailable: ' + e.getMessage();
        }

        writeJson(res, 200, result);
    }

    /**
     * Issues a same-org Tooling API query callout, authenticated with the
     * running user's own session. The endpoint is built from
     * Url.getOrgDomainUrl() specifically because Salesforce's Apex
     * documentation states no RemoteSiteSetting is required for callouts
     * built from that method's return value - see class header comment.
     */
    @TestVisible
    private static List<Map<String, Object>> toolingQuery(String soql) {
        String endpoint =
            Url.getOrgDomainUrl().toExternalForm() +
            '/services/data/v' + API_VERSION + '/tooling/query?q=' +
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
            throw new DependencyQueryException(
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

    private static final String API_VERSION = '62.0';

    public class DependencyQueryException extends Exception {}
}
