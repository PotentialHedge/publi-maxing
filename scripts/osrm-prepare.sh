#!/usr/bin/env bash
# Builds a local OSRM bike router for Switzerland in ./osrm-data (dev machine only).
# Then start it with: docker compose -f docker-compose.dev.yml --profile routing up -d osrm
set -euo pipefail
cd "$(dirname "$0")/.."
IMG=ghcr.io/project-osrm/osrm-backend:v6.0.0
mkdir -p osrm-data
if [ ! -f osrm-data/switzerland.osm.pbf ]; then
  curl -fL --retry 3 -o osrm-data/switzerland.osm.pbf.part https://download.geofabrik.de/europe/switzerland-latest.osm.pbf
  mv osrm-data/switzerland.osm.pbf.part osrm-data/switzerland.osm.pbf
fi
docker run --rm -v "$PWD/osrm-data:/data" $IMG osrm-extract -p /opt/bicycle.lua /data/switzerland.osm.pbf
docker run --rm -v "$PWD/osrm-data:/data" $IMG osrm-partition /data/switzerland.osrm
docker run --rm -v "$PWD/osrm-data:/data" $IMG osrm-customize /data/switzerland.osrm
echo "OSRM data ready in osrm-data/"
