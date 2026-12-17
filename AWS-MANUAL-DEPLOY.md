# FogWatch hackathon demo: manual AWS deployment

This is a student demo architecture, not a production alerting service. Use one AWS region for every resource. The national view has one forecast point near each of 28 state and 8 union territory capitals/administrative centres. Telangana has its separate 33-district view. Forecast data is model output, not road sensors.

## Architecture

`Browser → S3 static website → API Gateway HTTP API → API Lambda → DynamoDB/Open-Meteo`

`EventBridge (15 min) → refresh Lambda → DynamoDB India + Telangana reports → SNS email alert`

IAM roles grant each Lambda access only to its needed table/topic and CloudWatch logs. API reads the cached report; the refresh function updates it. If no cached report exists yet, the API fetches a report on demand.

National endpoint: `GET /api/india/weather`. It returns `districts` as a shared response shape, where each entry represents a state/UT capital forecast point. Telangana endpoint remains `GET /api/telangana/weather`.

## 1. Create supporting resources

In your chosen region:

1. **DynamoDB:** create an on-demand table named `fogwatch-weather`, partition key `reportId` (String). No sort key required.
2. **SNS:** create a Standard topic named `fogwatch-low-visibility`. Create an email subscription to your address and confirm the email link.
3. **IAM:** create an execution role for Lambda with `AWSLambdaBasicExecutionRole`. Add inline permissions for `dynamodb:GetItem` and `dynamodb:PutItem` on the table ARN; add `sns:Publish` on the topic ARN. The API function only needs DynamoDB read/write and logs; the refresh function additionally needs SNS publish. For a quick student demo, separate roles are preferable.

## 2. Package Lambda code

On a computer with Node.js 20+ and npm, from the project root:

```powershell
npm install
npm run build
New-Item -ItemType Directory -Force work\lambda\server, work\lambda\src\data | Out-Null
Copy-Item server\* work\lambda\server -Recurse -Force
Copy-Item src\data\demo.json work\lambda\src\data\demo.json
Copy-Item package.json work\lambda\package.json -Force
Set-Location work\lambda
npm install --omit=dev serverless-http express axios dotenv @aws-sdk/client-dynamodb @aws-sdk/lib-dynamodb @aws-sdk/client-sns
Compress-Archive -Path * -DestinationPath ..\fogwatch-lambda.zip -Force
Set-Location ..\..
```

Create two Node.js 20 Lambda functions using this zip. API function handler: `server/lambda.handler`. Refresh function handler: `server/refresh.handler`. Set both functions' timeout to 60 seconds and memory to 512 MB. Add environment variables to both:

| Name | Value |
|---|---|
| WEATHER_TABLE | fogwatch-weather |
| ALERT_VISIBILITY_METERS | 1000 |

Add `SNS_TOPIC_ARN` to the refresh function with the topic ARN. Attach the corresponding IAM roles. The table name and threshold are configuration, not secrets.

## 3. Expose the API

1. Create an **API Gateway HTTP API**, add a Lambda integration to the API function, and grant invoke permission when prompted.
2. Add route `ANY /api/{proxy+}` and route `GET /api` to the same integration. Use the `$default` stage with auto-deploy.
3. In API CORS, allow the S3 website origin (set it after creating the bucket), methods `GET, POST, OPTIONS`, and header `content-type`. Do not use `*` for the origin in the demo once you know the website endpoint.
4. Copy the API invoke URL. Test `GET <invoke-url>/api/health` and `GET <invoke-url>/api/telangana/weather`.

## 4. Schedule refreshes and verify SNS

1. In EventBridge Scheduler, create a recurring schedule `rate(15 minutes)` targeting the refresh Lambda. Let the wizard create its invoke role.
2. Invoke the refresh Lambda once with `{}`. Check its result for 33 updated districts and inspect the DynamoDB item with key `reportId = telangana-latest`.
3. To demonstrate SNS without waiting for real low visibility, temporarily set `ALERT_VISIBILITY_METERS` to `10000`, invoke refresh, and show the email. Restore `1000` afterward. Explain this as a controlled demo trigger, not a real emergency warning.
4. Check both Lambda log groups in CloudWatch. Set 14-day log retention and optionally add an Errors alarm.

## 5. Publish the frontend on S3

1. Create a unique S3 bucket in the same region. For a temporary hackathon site, disable Block Public Access for this bucket only, enable static website hosting, and add a bucket policy allowing `s3:GetObject` to `Principal: *` for this bucket's objects. The bucket contains only public frontend files; never upload credentials or private data.
2. Build with the API URL (no trailing slash), then upload the **contents** of `dist` to the bucket:

```powershell
$env:VITE_API_BASE_URL = 'https://YOUR_API_ID.execute-api.YOUR_REGION.amazonaws.com'
npm run build
aws s3 sync dist/ s3://YOUR_BUCKET_NAME/
```

3. Copy the S3 static website endpoint and add that exact origin in API Gateway CORS. Reload the website and click Refresh. The national overview should show 36 capital-area forecasts; Telangana shows its 33 district forecasts.

S3 website hosting uses HTTP and is for a temporary demo only. CloudFront account verification is not part of this deployment. Clean up by disabling the EventBridge schedule, deleting API/Lambdas, emptying and deleting the bucket, then deleting the table, topic/subscription, and custom IAM roles.

## Three-minute demo flow

**0:00–0:25 — Problem:** “Fog can change across Telangana. A single city reading misses district-level variation.”

**0:25–1:10 — Product:** Open the statewide map, refresh, click a few district markers, and point out visibility, humidity, wind, temperature, and estimated risk. State clearly that forecasts are model estimates at district headquarters.

**1:10–1:50 — AWS design:** Trace S3 → API Gateway → Lambda → DynamoDB. Explain that EventBridge refreshes the report every 15 minutes so visitors share a cached report instead of triggering 33 weather lookups each.

**1:50–2:30 — Alert:** Show EventBridge schedule, DynamoDB item timestamp, and the SNS email from the controlled threshold test. Mention the restored 1,000 m threshold.

**2:30–3:00 — Impact and limits:** “This is an early-warning planning aid, not an official road-safety warning. It gives a statewide picture and can be extended with official sensor feeds.” Finish on CloudWatch logs showing a successful refresh.
