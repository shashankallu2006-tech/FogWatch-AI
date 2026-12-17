# FogWatch AI — build and deployment phases

## Product target

A traveler enters an origin and destination. FogWatch compares the fastest available route with the route having the lowest estimated fog exposure, explains the comparison, and shows where and when weather data was sampled.

## Phase 0 — Project foundation

**Status:** Source scaffold and local run instructions are in place. Dependencies could not be installed in this environment because registry DNS/network access was unavailable.

- Install Node.js 20+ and npm in the development environment and run `npm install`.
- Start the API and React dev server locally using the README commands.
- Prepare the AWS account and EC2 key/Systems Manager access.
- Keep AWS credentials out of source control.

**Checkpoint:** The app and API run locally, and EC2 access is ready.

## Phase 1 — Route and weather data slice

**Status:** Express route, weather, comparison, demo, and health endpoints are implemented. OSRM alternatives use decoded polyline6 geometry, weather is batched at five-kilometer route samples, and every checkpoint receives a transparent weighted risk score.

- Geocode city names with Open-Meteo.
- Request up to three route alternatives and polyline6 geometry from OSRM.
- Decode the route geometry and sample locations at five-kilometer intervals.
- Batch forecast visibility, humidity, temperature, wind, cloud cover, and weather code from Open-Meteo.
- Return distance, duration, sampled conditions, route summaries, risk factors, danger segments, recommendation, sources, and timestamps.
- Validate inputs, handle provider timeouts/errors, and return API errors.

**Needs local verification:** Provider response shape, route alternatives availability, and runtime compatibility after `npm install`.

**Checkpoint:** One API request returns comparable route and weather data from live providers.

## Phase 2 — Results experience

**Status:** Responsive React dashboard, Leaflet alternatives map, route selection, weather timeline and checkpoint cards, live/demo switch, risk recommendation, and error/loading states implemented.

- Verify route drawing and comparison behavior with the live providers.
- Refine mobile layout and visual details after the first run.

**Checkpoint:** A user can complete the trip flow and understand why routes differ.

## Phase 3 — First AWS deployment

**Status:** `deploy/setup-ec2.sh` added; deployment not yet run.

- Create one Linux EC2 instance for the MVP and attach an EBS volume.
- Build the React app and serve its static output with Nginx.
- Run the Node.js API as a managed service on the instance; have Nginx proxy `/api` to it.
- Configure a security group for web access on ports 80/443; keep SSH restricted to the team's IP, or use Systems Manager Session Manager.
- Add an EC2 IAM role for AWS permissions instead of storing long-lived access keys on the server.
- Send application and instance logs to CloudWatch.
- Add HTTPS with a domain and certificate when available.

**Checkpoint:** A public AWS-hosted demo works end to end.

## Phase 4 — Demo reliability and polish

- Add a clearly labeled saved-data demo fallback if a provider is unavailable.
- Show last-updated time, source attribution, and estimate limitations.
- Test mobile layout and accessibility of the key route comparison.
- Confirm provider usage terms, request limits, and AWS costs for the demo.

**Checkpoint:** The demo remains understandable during a provider outage and is ready to present.

## Phase 5 — Optional extensions

Only take these on after the deployed MVP is stable:

- Place search/geocoding and arbitrary trips.
- Saved trips using DynamoDB.
- Scheduled alerts using EventBridge and SNS.
- AI-generated wording for the rule-based result explanation.
- Emergency services and rest-stop locations from OpenStreetMap data.

## Data and safety notes

- OSRM route options are alternatives, not necessarily routes with different weather conditions.
- Weather is forecast/grid data sampled along a road geometry, not a road-level sensor reading.
- Describe results as estimated exposure; do not claim a route is safe or guarantee a visibility improvement.
- Keep OpenStreetMap and Open-Meteo attribution visible and follow their usage terms.
