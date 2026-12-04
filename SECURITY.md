# Security

Report vulnerabilities privately through
[GitHub security advisories](https://github.com/Phill-For-Real/react-apex-visualizer/security/advisories/new).
Do not include Salesforce credentials, customer records, source code from a
private org, or debug logs in public issues or pull requests.

Authenticate your own Salesforce org using the Salesforce CLI. Keep `.sf/`,
`.sfdx/`, environment files, auth exports, and generated `schema.graphql` local.
Use `scripts/org-setup.local.config.json` for personal permission-set assignees;
copy the committed `scripts/org-setup.config.json` example to start.

The committed GraphQL types contain only the standard Account operations used
by the app. Org introspection can include custom business metadata, even when
it contains no credentials. Review explicit codegen output before committing.
Builds do not regenerate those types automatically.

CI runs Gitleaks over Git history, including rules for Salesforce sessions,
org URLs and IDs, local home paths, and custom metadata in the portable types.
To scan locally with Gitleaks 8.30.1:

```bash
gitleaks git . --log-opts=--all --redact=100
```

If a credential is committed, revoke it first and remove it from Git history
before making a release. Deleting it from the latest revision is insufficient.
