import React, { useMemo, useState } from 'react';
import { MapPin, Shield } from 'lucide-react';
import { CAMPUS_LOCATIONS } from '../data/campusLocations';
import type { FoundItem, LostItem } from '../types/trace';

interface CampusMapViewProps {
  lostItems: LostItem[];
  foundItems: FoundItem[];
}

export function CampusMapView({ lostItems, foundItems }: CampusMapViewProps) {
  const [selectedLocId, setSelectedLocId] = useState<string>(CAMPUS_LOCATIONS[0].id);

  const selectedLoc = useMemo(
    () => CAMPUS_LOCATIONS.find((l) => l.id === selectedLocId) || CAMPUS_LOCATIONS[0],
    [selectedLocId]
  );

  const locationStats = useMemo(() => {
    const map: Record<string, { lost: LostItem[]; found: FoundItem[] }> = {};
    for (const loc of CAMPUS_LOCATIONS) {
      map[loc.id] = { lost: [], found: [] };
    }
    for (const item of lostItems) {
      const match = CAMPUS_LOCATIONS.find(
        (l) =>
          item.location.toLowerCase().includes(l.name.toLowerCase()) ||
          l.name.toLowerCase().includes(item.location.toLowerCase())
      );
      if (match) map[match.id].lost.push(item);
    }
    for (const item of foundItems) {
      const match = CAMPUS_LOCATIONS.find(
        (l) =>
          item.location.toLowerCase().includes(l.name.toLowerCase()) ||
          l.name.toLowerCase().includes(item.location.toLowerCase())
      );
      if (match) map[match.id].found.push(item);
    }
    return map;
  }, [lostItems, foundItems]);

  const activeData = locationStats[selectedLoc.id] || { lost: [], found: [] };

  return (
    <div className="space-y-8 pb-16">
      <div className="border-b border-slate-800 pb-6">
        <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
          Campus Location Intelligence Explorer
        </h1>
        <p className="text-sm text-slate-400 mt-1">
          Interactive proximity graph used by the Location Agent to correlate lost and found activity across campus buildings.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Interactive SVG Campus Map */}
        <div className="lg:col-span-7 p-6 rounded-xl bg-[#0C1428] border border-slate-800/90 space-y-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Select a campus node to inspect nearby links &amp; active reports</span>
            <span className="font-mono text-cyan-400">7 Active Zones</span>
          </div>

          <div className="relative w-full aspect-[16/10] bg-[#060B18] border border-slate-800 rounded-xl overflow-hidden">
            <svg viewBox="0 0 100 100" className="w-full h-full" role="img" aria-label="Campus zone proximity network">
              {/* Grid lines */}
              <defs>
                <pattern id="campus-grid" width="10" height="10" patternUnits="userSpaceOnUse">
                  <path d="M 10 0 L 0 0 0 10" fill="none" stroke="#1E293B" strokeWidth="0.25" opacity="0.6" />
                </pattern>
              </defs>
              <rect width="100" height="100" fill="url(#campus-grid)" />

              {/* Proximity Graph Edges */}
              {CAMPUS_LOCATIONS.map((loc) =>
                loc.nearbyIds.map((nid) => {
                  const target = CAMPUS_LOCATIONS.find((l) => l.id === nid);
                  if (!target || loc.id > target.id) return null;
                  const highlighted =
                    loc.id === selectedLoc.id || target.id === selectedLoc.id;
                  return (
                    <line
                      key={`${loc.id}-${target.id}`}
                      x1={loc.x}
                      y1={loc.y}
                      x2={target.x}
                      y2={target.y}
                      stroke={highlighted ? '#22D3EE' : '#334155'}
                      strokeWidth={highlighted ? 0.65 : 0.35}
                      strokeDasharray={highlighted ? 'none' : '1.5 1.5'}
                      opacity={highlighted ? 0.9 : 0.6}
                    />
                  );
                })
              )}

              {/* Campus Nodes */}
              {CAMPUS_LOCATIONS.map((loc) => {
                const stats = locationStats[loc.id];
                const total = (stats?.lost.length || 0) + (stats?.found.length || 0);
                const isSelected = loc.id === selectedLoc.id;
                const isNearby = selectedLoc.nearbyIds.includes(loc.id);
                return (
                  <g
                    key={loc.id}
                    onClick={() => setSelectedLocId(loc.id)}
                    className="cursor-pointer"
                    role="button"
                    tabIndex={0}
                    aria-label={`${loc.name}: ${total} reports`}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedLocId(loc.id);
                      }
                    }}
                  >
                    <circle
                      cx={loc.x}
                      cy={loc.y}
                      r={isSelected ? 4.8 : 3.6}
                      fill={isSelected ? '#06B6D4' : isNearby ? '#4F46E5' : '#0F172A'}
                      stroke={isSelected ? '#CFFAFE' : '#22D3EE'}
                      strokeWidth={isSelected ? 0.7 : 0.45}
                    />
                    <text
                      x={loc.x}
                      y={loc.y - 5.8}
                      textAnchor="middle"
                      fill={isSelected ? '#FFFFFF' : '#CBD5E1'}
                      fontSize="2.7"
                      fontWeight={isSelected ? '700' : '500'}
                    >
                      {loc.name}
                    </text>
                    <text
                      x={loc.x}
                      y={loc.y + 0.9}
                      textAnchor="middle"
                      fill={isSelected ? '#060B18' : '#E2E8F0'}
                      fontSize="2.3"
                      fontFamily="monospace"
                      fontWeight="700"
                    >
                      {total}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </div>

        {/* Location Details Panel */}
        <div className="lg:col-span-5 p-6 rounded-xl bg-[#0C1428] border border-slate-800/90 space-y-5 flex flex-col justify-between">
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-mono text-cyan-400">{selectedLoc.zone}</p>
                <h2 className="text-xl font-bold text-white mt-0.5">{selectedLoc.name}</h2>
              </div>
              <MapPin className="w-5 h-5 text-cyan-400 shrink-0" />
            </div>

            <div className="p-3.5 rounded-lg bg-[#060B18] border border-slate-800 flex items-center gap-3 text-xs">
              <Shield className="w-4 h-4 text-indigo-400 shrink-0" />
              <div>
                <p className="text-slate-400">Designated Recovery Desk</p>
                <p className="text-slate-100 font-medium mt-0.5">{selectedLoc.securityDesk}</p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="p-3 rounded-lg bg-[#060B18] border border-slate-800">
                <p className="text-xs text-slate-400">Lost Reports</p>
                <p className="text-xl font-bold font-mono tabular-nums text-white mt-0.5">
                  {activeData.lost.length}
                </p>
              </div>
              <div className="p-3 rounded-lg bg-[#060B18] border border-slate-800">
                <p className="text-xs text-slate-400">Found Submissions</p>
                <p className="text-xl font-bold font-mono tabular-nums text-cyan-400 mt-0.5">
                  {activeData.found.length}
                </p>
              </div>
            </div>

            <div className="space-y-2">
              <h3 className="text-xs font-semibold text-slate-300">Activity at {selectedLoc.name}</h3>
              {activeData.lost.length === 0 && activeData.found.length === 0 ? (
                <p className="text-xs text-slate-500">No items currently logged at this location.</p>
              ) : (
                <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
                  {activeData.lost.map((item) => (
                    <div
                      key={item.id}
                      className="p-3 rounded-lg bg-[#060B18] border border-slate-800 text-xs flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="font-medium text-white truncate">{item.itemName}</p>
                        <p className="text-slate-400">
                          Lost · {item.lostDate} {item.lostTime}
                        </p>
                      </div>
                      <span className="font-mono text-amber-400 capitalize shrink-0">
                        {item.status}
                      </span>
                    </div>
                  ))}
                  {activeData.found.map((item) => (
                    <div
                      key={item.id}
                      className="p-3 rounded-lg bg-[#060B18] border border-slate-800 text-xs flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="font-medium text-white truncate">{item.itemName}</p>
                        <p className="text-slate-400">
                          Found · {item.foundDate} {item.foundTime}
                        </p>
                      </div>
                      <span className="font-mono text-cyan-400 capitalize shrink-0">
                        {item.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="pt-3 border-t border-slate-800/80">
            <p className="text-xs text-slate-400">
              Adjacent campus corridors:{' '}
              <span className="text-slate-200">
                {selectedLoc.nearbyIds
                  .map((id) => CAMPUS_LOCATIONS.find((l) => l.id === id)?.name)
                  .filter(Boolean)
                  .join(', ')}
              </span>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
