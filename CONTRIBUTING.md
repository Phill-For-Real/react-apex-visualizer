# Contributing

Use Node.js 22 or later. Run the UI checks from the UI Bundle folder:

```bash
cd force-app/main/default/uiBundles/visualbuilder
npm ci
npm run test:run
npm run lint
npm run build
```

These checks use the portable types and synthetic test fixtures; no Salesforce
org is required. For interactive development, authenticate your own org with
the Salesforce CLI and run `npm run dev` in the same folder.

Keep changes focused and describe how you checked them in your pull request.
Use synthetic Apex classes and logs in tests. Follow [SECURITY.md](SECURITY.md)
when working with credentials or generated org metadata.

Contributions are provided under the repository's [MIT license](LICENSE).
