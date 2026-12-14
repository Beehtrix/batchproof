# Security policy

BatchProof accepts security fixes against the latest main branch. The public site serves static files. The optional Node gateway binds to loopback and is intended for trusted local use. It accepts machine inputs without user authentication. Keep the gateway off public networks.

## Report a vulnerability

Use [GitHub private vulnerability reporting](https://github.com/SurajSanap/batchproof/security/advisories/new). Include the commit or version, affected component, impact, minimal steps using synthetic data and any suggested fix. Omit credentials, private machine readings and customer information.

Keep exploit details in the private report while the maintainer assesses impact and coordinates a fix. The maintainer can request additional details there and publish a security advisory when appropriate.

## Local data

The browser stores named scenarios on the device. Exports include customer names. The local server writes recent machine data to .batchproof-feed.json. Keep these files, raw sensor uploads and environment files out of commits. Code and assets under docs/ are public on deployment.

Use the [bug form](https://github.com/SurajSanap/batchproof/issues/new?template=bug.yml) for ordinary scheduling or interface defects.
