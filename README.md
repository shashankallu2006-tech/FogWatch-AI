# FogWatch AI


FogWatch helps travelers compare route conditions and estimated fog exposure.

See [PROJECT_PLAN.md](./PROJECT_PLAN.md) for the development and AWS deployment phases.

For the manual S3 + API Gateway + Lambda + DynamoDB + EventBridge + SNS hackathon deployment and three-minute demo plan, see [AWS-MANUAL-DEPLOY.md](./AWS-MANUAL-DEPLOY.md).

## Run locally

Requirements: Node.js 20 or newer and npm.

```bash
npm install
```

Start the API and frontend in two terminals from the project root:

```bash
npm run start:api
```

```bash
npm run dev
```

Open the Vite URL printed in the frontend terminal. The UI calls `POST /api/compare`; Vite proxies that request to the local API on port 3000.

To build and run the production app locally:

```bash
npm run build
npm start
```

The API health endpoint is `http://127.0.0.1:3000/api/health`.

## AWS deployment plan

The MVP will run on one **Amazon EC2** Linux instance:

- **Nginx** reverse-proxies web traffic to the app process on localhost.
- **Node.js/Express** serves the built React files and handles `/api` requests.
- A small **Node.js API** on the same instance calls OSRM and Open-Meteo.
- **Amazon EBS** stores the application files; **CloudWatch** can collect logs and basic instance metrics.
- An EC2 **IAM instance role** is used for AWS access if needed; do not put AWS credentials in the app.
- The EC2 security group exposes web traffic on ports 80/443; administrative access is restricted to the team or managed through Systems Manager.

The app runs on AWS, while its road and weather data comes from open-data services.

## MVP data flow

1. Resolve the origin and destination to coordinates.
2. Request route options from OSRM using OpenStreetMap road data.
3. The Node.js API samples points along each route and requests forecast visibility, humidity, temperature, and wind from Open-Meteo.
4. Compare average visibility-based sample risk and display route geometry, source, and timestamp.

## Deploy to EC2

1. Launch an Ubuntu EC2 instance and attach a security group with inbound TCP 80 from the intended audience. Restrict SSH (TCP 22) to your current IP, or use Systems Manager Session Manager. Do not expose port 3000. The instance needs outbound HTTPS for package installation and the public data services.
2. From PowerShell in the project root, create a clean deployment archive:

```powershell
.\deploy\package.ps1
```

3. Copy it to the instance (replace the key path and public IP):

```powershell
scp -i "C:\path\to\your-key.pem" .\work\fogwatch-ec2.zip ubuntu@EC2_PUBLIC_IP:/home/ubuntu/
```

4. Connect to the instance, unpack the archive, and run the setup script as the normal `ubuntu` user:

```bash
ssh -i /path/to/your-key.pem ubuntu@EC2_PUBLIC_IP
sudo apt-get update && sudo apt-get install -y unzip
mkdir -p ~/fogwatch-ai
unzip -o ~/fogwatch-ec2.zip -d ~/fogwatch-ai
cd ~/fogwatch-ai
chmod +x deploy/setup-ec2.sh
./deploy/setup-ec2.sh
```

The setup script installs Node.js 22 if needed, installs Nginx and npm dependencies, builds React, creates and starts the `fogwatch` systemd service, and configures Nginx on port 80. Open `http://EC2_PUBLIC_IP` after it finishes.

Check service logs with:

```bash
sudo systemctl status fogwatch nginx
sudo journalctl -u fogwatch -f
```

The setup script provides HTTP for the initial demo; add a domain and configure HTTPS before collecting sensitive user data or presenting the site as a production service.

## Data notes

OSRM's public routing server and Open-Meteo's free API are shared public services, not production SLAs. The app batches forecast coordinates (up to `WEATHER_BATCH_SIZE` at a time) and caches route/weather responses in process memory. For a larger audience, use provider-approved plans or operate your own routing and weather services. OpenStreetMap tile usage is also subject to its tile usage policy; keep attribution visible.

Fog exposure is an estimate from forecast grid data, not a road-level observation or a guarantee of safe conditions. Keep visible attribution for OpenStreetMap and Open-Meteo, and follow each provider's usage terms.

## Dashboard and API

The dashboard includes live/demo switching, multiple route overlays, current location, clustered weather checkpoints, risk-based map shading, weather metric timelines, comparison cards, and a responsive dark theme. Failed live comparisons load the clearly labeled Hyderabad → Warangal fixture from `src/data/demo.json`.

| Method and path | Purpose |
|---|---|
| `POST /api/routes` | Geocode a trip and return up to three OSRM alternatives with decoded GeoJSON geometry. |
| `POST /api/weather` | Return batched Open-Meteo values and risk analysis for supplied coordinates. |
| `POST /api/compare` | Sample all alternatives at 5 km intervals, evaluate risk, and return route summaries and a recommendation. |
| `GET /api/demo` | Load the saved Hyderabad → Warangal comparison. |
| `GET /api/health` | Check service status and in-memory cache usage. |

The same endpoints are available without the `/api` prefix. Compare requests batch forecast coordinates into requests of up to `WEATHER_BATCH_SIZE` and cache provider results in process memory. Structured request and error logs include a request ID. Cache contents are ephemeral and clear when the Node process restarts.

Copy `.env.example` to `.env` to configure endpoints, timeouts, sample interval, alternatives, and cache TTLs. The risk engine is deterministic and explainable; it is a hackathon heuristic, not an official driving-safety standard.

The frontend is organized under `src/components`, `src/hooks`, `src/lib`, `src/data`, and `src/design-system`. API calls are centralized in `src/lib/api.js`; API response normalization is in `src/lib/formatComparison.js`.
