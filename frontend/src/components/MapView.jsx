
import { useEffect, useMemo, useState } from 'react'
import {
  MapContainer,
  TileLayer,
  CircleMarker,
  Circle,
  Polyline,
  Tooltip,
  useMap,
} from 'react-leaflet'

import 'leaflet/dist/leaflet.css'
import { riskColor } from '../utils/collisionPrediction'

const TILE_URL = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png'

const TILE_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'

// Validate GPS coordinates
function isValidLocation(latitude, longitude) {
  return (
    Number.isFinite(latitude) &&
    Number.isFinite(longitude) &&
    latitude >= -90 &&
    latitude <= 90 &&
    longitude >= -180 &&
    longitude <= 180
  )
}

// Automatically follow the current vehicle location
function MapUpdater({ center }) {
  const map = useMap()

  useEffect(() => {
    if (center) {
      map.setView(center, map.getZoom(), {
        animate: true,
        duration: 0.5,
      })
    }
  }, [center, map])

  return null
}

// Main Map Component
export default function MapView({
  self,
  nearby = [],
  predictions = {},
  onSelectVehicle,
  radiusMeters = 500,
}) {
  const [gpsLocation, setGpsLocation] = useState(null)
  const [gpsError, setGpsError] = useState('')
  const [gpsLoading, setGpsLoading] = useState(true)

  // 1. Obtain the actual device GPS location
  useEffect(() => {
    if (!navigator.geolocation) {
      setGpsError('Geolocation is not supported by this browser.')
      setGpsLoading(false)
      return
    }

    const watchId = navigator.geolocation.watchPosition(
      (position) => {
        const location = {
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          accuracy: position.coords.accuracy,
        }

        setGpsLocation(location)
        setGpsError('')
        setGpsLoading(false)
      },
      (error) => {
        let message = 'Unable to retrieve your current location.'

        switch (error.code) {
          case error.PERMISSION_DENIED:
            message =
              'Location permission denied. Please allow location access in your browser settings.'
            break

          case error.POSITION_UNAVAILABLE:
            message =
              'Your current GPS location is unavailable. Please check your device location settings.'
            break

          case error.TIMEOUT:
            message =
              'Location request timed out. Waiting for a GPS update.'
            break

          default:
            break
        }

        setGpsError(message)
        setGpsLoading(false)
      },
      {
        enableHighAccuracy: true,
        maximumAge: 1000,
        timeout: 15000,
      }
    )

    return () => {
      navigator.geolocation.clearWatch(watchId)
    }
  }, [])

  // 2. Prefer the live vehicle location from the WebSocket.
  // Otherwise, use the browser's GPS location.
  const currentLocation = useMemo(() => {
    if (
      self &&
      isValidLocation(self.latitude, self.longitude)
    ) {
      return {
        latitude: self.latitude,
        longitude: self.longitude,
        vehicleId: self.vehicleId,
      }
    }

    if (gpsLocation) {
      return {
        latitude: gpsLocation.latitude,
        longitude: gpsLocation.longitude,
        vehicleId: 'Current Device',
      }
    }

    return null
  }, [self, gpsLocation])

  const center = currentLocation
    ? [currentLocation.latitude, currentLocation.longitude]
    : null

  // 3. Do not display a map at an artificial location.
  if (!center) {
    return (
      <div className="w-full h-full flex items-center justify-center bg-[#0a0e18] p-6">
        <div className="max-w-md text-center">

          <div className="text-4xl mb-4">📍</div>

          <h2 className="text-white text-lg font-semibold mb-2">
            Detecting Your Current Location
          </h2>

          <p className="text-slate-400 text-sm mb-4">
            Allow location access to display your actual position
            on the live C-ITS vehicle monitoring map.
          </p>

          {gpsLoading && (
            <div className="text-cyan-400 text-sm">
              Waiting for GPS coordinates...
            </div>
          )}

          {gpsError && (
            <div className="text-red-400 text-sm mt-3">
              {gpsError}
            </div>
          )}

          <p className="text-slate-500 text-xs mt-4">
            Location access requires HTTPS or localhost.
          </p>

        </div>
      </div>
    )
  }

  return (
    <MapContainer
      center={center}
      zoom={17}
      style={{
        width: '100%',
        height: '100%',
        background: '#0a0e18',
      }}
      zoomControl={true}
      scrollWheelZoom={true}
    >
      {/* Automatically update map center */}
      <MapUpdater center={center} />

      {/* OpenStreetMap tiles */}
      <TileLayer
        url={TILE_URL}
        attribution={TILE_ATTRIBUTION}
        maxZoom={19}
      />

      {/* Current Vehicle */}
      <CircleMarker
        center={center}
        radius={10}
        pathOptions={{
          color: '#ffffff',
          weight: 2,
          fillColor: '#3b82f6',
          fillOpacity: 1,
        }}
      >
        <Tooltip direction="top" offset={[0, -8]}>
          You: {currentLocation.vehicleId || 'Current Vehicle'}
        </Tooltip>
      </CircleMarker>

      {/* Communication Radius */}
      <Circle
        center={center}
        radius={radiusMeters}
        pathOptions={{
          color: '#22d3ee',
          weight: 1,
          opacity: 0.5,
          fillColor: '#22d3ee',
          fillOpacity: 0.04,
        }}
      />

      {/* Nearby Vehicles */}
      {nearby
        .filter((vehicle) =>
          isValidLocation(vehicle.latitude, vehicle.longitude)
        )
        .map((vehicle) => {

          const pred = predictions?.[vehicle.vehicleId]

          const color =
            vehicle.vehicleType === 'Emergency'
              ? '#3b82f6'
              : pred
                ? riskColor(pred.riskLevel)
                : '#22c55e'

          const ghost =
            pred?.projections?.[
              pred.projections.length - 1
            ]?.otherFuture

          return (
            <div key={vehicle.vehicleId}>

              {/* Actual Vehicle */}
              <CircleMarker
                center={[
                  vehicle.latitude,
                  vehicle.longitude,
                ]}
                radius={8}
                pathOptions={{
                  color: '#ffffff',
                  weight: 1,
                  fillColor: color,
                  fillOpacity: 1,
                }}
                eventHandlers={{
                  click: () => onSelectVehicle?.(vehicle),
                }}
              >
                <Tooltip direction="top">
                  {vehicle.vehicleId}
                  {' · '}
                  {vehicle.vehicleType}
                  {pred ? ` · ${pred.riskLevel}` : ''}
                </Tooltip>
              </CircleMarker>

              {/* Predicted Future Position */}
              {ghost &&
                isValidLocation(
                  ghost.latitude,
                  ghost.longitude
                ) && (
                  <CircleMarker
                    center={[
                      ghost.latitude,
                      ghost.longitude,
                    ]}
                    radius={5}
                    pathOptions={{
                      color,
                      weight: 0,
                      fillColor: color,
                      fillOpacity: 0.35,
                    }}
                  >
                    <Tooltip>
                      Predicted Future Position
                    </Tooltip>
                  </CircleMarker>
                )}

              {/* Collision Risk Line */}
              {pred &&
                pred.riskLevel !== 'Safe' && (
                  <Polyline
                    positions={[
                      center,
                      [
                        vehicle.latitude,
                        vehicle.longitude,
                      ],
                    ]}
                    pathOptions={{
                      color,
                      weight: 3,
                      opacity: 0.85,
                    }}
                  />
                )}

            </div>
          )
        })}
    </MapContainer>
  )
}
