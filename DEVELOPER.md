# Mokra Developer portal

Open /developer. The portal reuses Mokra's website session and checks the database role on every API request. The owner grants and revokes access using an existing username. No APKs are stored in GitHub or Neon.

## Database
Apply database/migrations/004_developer_portal.sql to the existing Mokra database. Assign the owner using a verified existing account's immutable UUID in mokra_developers, not a display name. Never seed an owner based on a public display name.

## Private storage
Use a private AWS S3 bucket with Block Public Access enabled and bucket-owner-enforced ownership. Give the server credentials least-privilege GetObject, PutObject and DeleteObject access to the staging/ and releases/ prefixes. Configure the following server-only environment variables in Vercel: MOKRA_APK_BUCKET, AWS_REGION, AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY (and AWS_SESSION_TOKEN if using temporary credentials). Never add secrets to source control.

Configure bucket CORS to allow POST from the exact production origin https://mokra-vr.vercel.app (and any explicitly approved preview origins). AllowedHeaders can be ["*"]. Add a lifecycle expiration rule for staging/ objects after one day, not releases/.

Uploads go directly to S3 with a one-hour signed POST limited to the declared size and a 1,000,000,000-byte maximum. The server verifies object length, type and ZIP signature before publishing, and copies it to a separate private release key so the upload ticket cannot overwrite a published build. This is not a complete APK signature or malware verification; only publish trusted builds. Downloads are authorized on the server and use a 60-second signed bearer URL. A copied URL may work until it expires. Previously downloaded files cannot be revoked.

## Verify
Run npm install, npm test, npm run build. Sign in as a regular player and confirm the page and every API action deny access. Sign in as owner, grant a test developer, publish a trusted APK, download it, revoke the developer, and confirm new requests fail. Test the 1 GB size limit and expired upload tickets. Storage and transfer costs depend on AWS usage.
