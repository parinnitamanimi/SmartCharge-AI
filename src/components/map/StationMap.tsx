import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import { ChargingStation } from '../../types';

interface StationMapProps {
  userLocation: { lat: number; lon: number };
  stations: ChargingStation[];
  selectedStation: ChargingStation | null;
  onSelectStation: (station: ChargingStation) => void;
  onBookStation: (station: ChargingStation) => void;
}

export const StationMap: React.FC<StationMapProps> = ({
  userLocation,
  stations,
  selectedStation,
  onSelectStation,
  onBookStation,
}) => {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (!mapContainerRef.current) return;

    // Destroy any existing map instance on re-render to avoid 'Map container is already initialized'
    if (mapInstanceRef.current) {
      mapInstanceRef.current.remove();
      mapInstanceRef.current = null;
    }

    // Initialize Leaflet map
    const map = L.map(mapContainerRef.current, {
      center: [userLocation.lat, userLocation.lon],
      zoom: 12,
      zoomControl: true,
    });
    mapInstanceRef.current = map;

    // OpenStreetMap dark-friendly tiles
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      maxZoom: 19,
    }).addTo(map);

    // Layer group for dynamic markers
    const markersLayer = L.layerGroup().addTo(map);
    markersLayerRef.current = markersLayer;

    // Cleanup on unmount
    return () => {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
    };
  }, []); // Run once on mount

  // Update map view and markers when userLocation or stations change
  useEffect(() => {
    const map = mapInstanceRef.current;
    const markersLayer = markersLayerRef.current;
    if (!map || !markersLayer) return;

    markersLayer.clearLayers();

    // 1. User Location Custom Marker (Cyan Pulsing Dot)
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
        <strong style="color: #38bdf8;">📍 Your Current Location</strong><br/>
        <span style="color: #94a3b8; font-size: 10px;">Lat: ${userLocation.lat.toFixed(4)}, Lon: ${userLocation.lon.toFixed(4)}</span>
      </div>
    `);
    markersLayer.addLayer(userMarker);

    // 2. Charging Station Markers
    stations.forEach((st) => {
      const isSelected = selectedStation?.stationId === st.stationId;
      const isAvailable = st.availableSlots > 0 && st.status === 'Available';
      const bgColor = isAvailable ? '#10b981' : '#f59e0b';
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

      const popupContent = document.createElement('div');
      popupContent.style.fontFamily = 'inherit';
      popupContent.style.fontSize = '12px';
      popupContent.style.color = '#ffffff';
      popupContent.innerHTML = `
        <div style="margin-bottom: 6px;">
          <strong style="font-size: 13px; color: #38bdf8;">${st.name}</strong><br/>
          <span style="color: #94a3b8; font-size: 11px;">${st.address}</span>
        </div>
        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 4px; font-size: 11px; margin-bottom: 8px;">
          <div>Slots: <b style="color: ${isAvailable ? '#34d399' : '#fbbf24'}">${st.availableSlots}/${st.totalSlots}</b></div>
          <div>Power: <b style="color: #38bdf8">${st.chargingPower} kW</b></div>
          <div>Price: <b style="color: #f1f5f9">₹${st.pricePerKwh}/kWh</b></div>
          <div>Distance: <b style="color: #a78bfa">${st.distanceKm ?? '--'} km</b></div>
        </div>
        <div style="display: flex; gap: 6px;">
          <button id="book-btn-${st.stationId}" style="
            background: #0284c7; 
            color: #ffffff; 
            border: none; 
            padding: 4px 8px; 
            border-radius: 6px; 
            cursor: pointer; 
            font-size: 11px; 
            font-weight: bold;
            flex: 1;
          ">Book Slot</button>
        </div>
      `;

      // Attach booking click listener inside leaflet popup
      marker.bindPopup(popupContent);
      marker.on('popupopen', () => {
        const bookBtn = document.getElementById(`book-btn-${st.stationId}`);
        if (bookBtn) {
          bookBtn.onclick = () => {
            onBookStation(st);
          };
        }
      });

      marker.on('click', () => {
        onSelectStation(st);
      });

      markersLayer.addLayer(marker);
    });

    // Recenter if selectedStation exists
    if (selectedStation) {
      map.setView([selectedStation.latitude, selectedStation.longitude], 14, { animate: true });
    }
  }, [userLocation, stations, selectedStation]);

  return (
    <div className="relative w-full h-[380px] sm:h-[460px] rounded-2xl overflow-hidden border border-slate-800 shadow-xl">
      <div ref={mapContainerRef} className="w-full h-full z-10" />

      {/* Map Legend Floating Tag */}
      <div className="absolute bottom-3 left-3 z-20 glass-card px-3 py-1.5 rounded-lg border border-slate-700/80 text-[10px] flex items-center gap-3 shadow-lg pointer-events-none">
        <div className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-cyan-400 inline-block"></span>
          <span className="text-slate-300">Your Location</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 inline-block"></span>
          <span className="text-slate-300">Ready Slots</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-amber-400 inline-block"></span>
          <span className="text-slate-300">Limited / Busy</span>
        </div>
      </div>
    </div>
  );
};
