import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import { VizagChargingStation } from '../../services/vizagStationDataset';

interface StationMapProps {
  userLocation: { lat: number; lon: number } | null;
  stations: VizagChargingStation[];
  selectedStation: VizagChargingStation | null;
  onSelectStation: (station: VizagChargingStation) => void;
}

const VIZAG_DEFAULT_CENTER: [number, number] = [17.75, 83.25];

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export const StationMap: React.FC<StationMapProps> = ({
  userLocation,
  stations,
  selectedStation,
  onSelectStation,
}) => {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const lastUserLocationRef = useRef<string | null>(null);

  useEffect(() => {
    if (!mapContainerRef.current) return;

    if (mapInstanceRef.current) {
      mapInstanceRef.current.remove();
      mapInstanceRef.current = null;
    }

    const map = L.map(mapContainerRef.current, {
      center: userLocation ? [userLocation.lat, userLocation.lon] : VIZAG_DEFAULT_CENTER,
      zoom: 11,
      zoomControl: true,
    });
    mapInstanceRef.current = map;

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      maxZoom: 19,
    }).addTo(map);

    const markersLayer = L.layerGroup().addTo(map);
    markersLayerRef.current = markersLayer;

    return () => {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
    };
  }, []);

  // Update markers and viewport when userLocation, stations, or selectedStation change
  useEffect(() => {
    const map = mapInstanceRef.current;
    const markersLayer = markersLayerRef.current;
    if (!map || !markersLayer) return;

    markersLayer.clearLayers();

    // 1. User GPS Location Marker (ONLY shown when actual browser GPS coordinates exist)
    if (userLocation) {
      const userIconHtml = `
        <div style="position: relative; display: flex; align-items: center; justify-content: center; width: 24px; height: 24px;">
          <div style="position: absolute; width: 24px; height: 24px; background: rgba(6, 182, 212, 0.4); border-radius: 50%; animation: ping 1.5s cubic-bezier(0, 0, 0.2, 1) infinite;"></div>
          <div style="position: absolute; width: 14px; height: 14px; background: #06b6d4; border: 2px solid #ffffff; border-radius: 50%; box-shadow: 0 0 10px #06b6d4;"></div>
        </div>
      `;

      const userIcon = L.divIcon({
        html: userIconHtml,
        className: 'user-marker-icon',
        iconSize: [24, 24],
        iconAnchor: [12, 12],
      });

      const userMarker = L.marker([userLocation.lat, userLocation.lon], { icon: userIcon });
      userMarker.bindPopup(`
        <div style="font-family: inherit; font-size: 12px; color: #ffffff;">
          <strong style="color: #38bdf8;">Your Detected GPS Location</strong><br/>
          <span style="color: #94a3b8; font-size: 10px;">Lat: ${userLocation.lat.toFixed(5)}, Lon: ${userLocation.lon.toFixed(5)}</span>
        </div>
      `);
      markersLayer.addLayer(userMarker);
    }

    // 2. Charging Station Markers from Visakhapatnam Excel Dataset
    stations.forEach((st) => {
      const isSelected = selectedStation?.stationId === st.stationId;
      const compatStatus = st.compatibility.status;
      const bgColor =
        compatStatus === 'compatible'
          ? '#10b981'
          : compatStatus === 'incompatible'
          ? '#64748b'
          : '#f59e0b';
      const borderColor = isSelected ? '#38bdf8' : '#ffffff';

      const stationIconHtml = `
        <div style="
          width: 30px;
          height: 30px;
          background: ${bgColor};
          border: 2px solid ${borderColor};
          border-radius: 50%;
          display: flex;
          align-items: center;
          justify-content: center;
          box-shadow: 0 4px 12px rgba(0,0,0,0.5);
          cursor: pointer;
          transform: ${isSelected ? 'scale(1.2)' : 'scale(1)'};
          transition: transform 0.2s;
        ">
          <span style="font-size: 14px; color: #ffffff; line-height: 1;">⚡</span>
        </div>
      `;

      const stIcon = L.divIcon({
        html: stationIconHtml,
        className: 'station-marker-icon',
        iconSize: [30, 30],
        iconAnchor: [15, 15],
      });

      const marker = L.marker([st.latitude, st.longitude], { icon: stIcon });

      const originParam = userLocation
        ? `&origin=${userLocation.lat},${userLocation.lon}`
        : '';
      const directionsUrl = `https://www.google.com/maps/dir/?api=1${originParam}&destination=${st.latitude},${st.longitude}`;

      const popupContent = document.createElement('div');
      popupContent.style.fontFamily = 'inherit';
      popupContent.style.fontSize = '12px';
      popupContent.style.color = '#ffffff';
      popupContent.style.minWidth = '210px';
      popupContent.innerHTML = `
        <div style="margin-bottom: 6px;">
          <strong style="font-size: 13px; color: #38bdf8;">${escapeHtml(st.name)}</strong><br/>
          <span style="color: #94a3b8; font-size: 11px;">${escapeHtml(st.address)}, ${escapeHtml(st.district)}</span><br/>
          <span style="color: #64748b; font-size: 10px; font-family: monospace;">${st.latitude.toFixed(5)}, ${st.longitude.toFixed(5)}</span>
        </div>
        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 4px; font-size: 11px; margin-bottom: 8px;">
          <div>Operator: <b style="color: #e2e8f0">${escapeHtml(st.operator)}</b></div>
          <div>Power: <b style="color: #38bdf8">${st.chargerRatingKw !== null ? `${st.chargerRatingKw} kW` : 'Not Available'}</b></div>
          <div>Connector: <b style="color: #f1f5f9">${escapeHtml(st.chargerType)}</b></div>
          <div>Distance: <b style="color: #a78bfa">${st.distanceKm !== null ? `${st.distanceKm} km` : 'Detect GPS'}</b></div>
          <div>Points: <b style="color: #e2e8f0">${st.connectorCount ?? 'Not Available'}</b></div>
          <div>Source: <b style="color: #94a3b8">${escapeHtml(st.source)}</b></div>
        </div>
        <div style="font-size: 10px; color: #94a3b8; margin-bottom: 8px;">
          Live Availability: <span style="color: #cbd5e1;">Not Available</span>
        </div>
        <div style="display: flex; gap: 6px;">
          <a href="${directionsUrl}" target="_blank" rel="noopener noreferrer" style="
            background: #0284c7;
            color: #ffffff;
            text-decoration: none;
            text-align: center;
            padding: 5px 10px;
            border-radius: 6px;
            font-size: 11px;
            font-weight: bold;
            flex: 1;
          ">Google Maps Directions</a>
        </div>
      `;

      marker.bindPopup(popupContent);
      marker.on('click', () => {
        onSelectStation(st);
      });

      markersLayer.addLayer(marker);
    });

    // Viewport centering logic
    const userLocKey = userLocation ? `${userLocation.lat.toFixed(5)},${userLocation.lon.toFixed(5)}` : null;
    if (selectedStation) {
      map.setView([selectedStation.latitude, selectedStation.longitude], 14, { animate: true });
    } else if (userLocation && userLocKey !== lastUserLocationRef.current) {
      lastUserLocationRef.current = userLocKey;
      map.setView([userLocation.lat, userLocation.lon], 12, { animate: true });
    } else if (!userLocation && stations.length > 0) {
      const bounds = L.latLngBounds(stations.map((s) => [s.latitude, s.longitude] as [number, number]));
      map.fitBounds(bounds, { padding: [30, 30], maxZoom: 12 });
    }
  }, [userLocation, stations, selectedStation, onSelectStation]);

  return (
    <div className="relative w-full h-[380px] sm:h-[480px] rounded-2xl overflow-hidden border border-slate-800 shadow-xl">
      <div ref={mapContainerRef} className="w-full h-full z-10" />

      {/* Map Legend Floating Tag */}
      <div className="absolute bottom-3 left-3 z-20 glass-card px-3 py-1.5 rounded-lg border border-slate-700/80 text-[10px] flex flex-wrap items-center gap-3 shadow-lg pointer-events-none">
        <div className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-cyan-400 inline-block"></span>
          <span className="text-slate-300">Your GPS</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 inline-block"></span>
          <span className="text-slate-300">Compatible</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-amber-400 inline-block"></span>
          <span className="text-slate-300">Partial / Unknown</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-slate-500 inline-block"></span>
          <span className="text-slate-300">Incompatible</span>
        </div>
      </div>
    </div>
  );
};

