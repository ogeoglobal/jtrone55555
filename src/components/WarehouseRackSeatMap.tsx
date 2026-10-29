import React, { useMemo, useState } from 'react';
import {
  MapPin,
  Plus,
  Search,
  ZoomIn,
  ZoomOut,
  CheckCircle2,
  Layers,
  Warehouse,
  Box,
  ArrowRight,
  X,
} from 'lucide-react';
import { useErpData } from '../lib/supabase';
import {
  classifyWarehouseBin,
  normalizeBinCode,
  aggregateQuantitiesByUnitFamily,
} from '../lib/erpEngine';

export interface WarehouseRackSeatMapProps {
  /** Optional callback when used as a picker inside Stock Receipt or Bin Transfer */
  onSelectBinForForm?: (binCode: string) => void;
  selectedBinOverride?: string;
  compactMode?: boolean;
}

interface SeatBinNode {
  binCode: string;
  rowLabel: string;
  seatLabel: string;
  seatOrder: number;
  isMainWarehouseG1: boolean;
  subZone: 'G1_RACK' | 'M_SERIES_AREA' | 'G_SERIES_AREA' | 'OUT_YARD_AREA' | 'WIP_STAGE_AREA';
  activeLots: Array<{
    wms_uid: string;
    productCode: string;
    brand: string;
    description: string;
    balanceQty: number;
    unit: string;
    batchNo: string;
    timestamp: string;
  }>;
  historicalCount: number;
}

// Standard G1 Main Warehouse Rack rows (G1AA through G1AO) so the Main Warehouse Rack Bay
// renders a complete cinema-style rack bay while highlighting every live database bin.
const STANDARD_G1_RACK_BAYS: Array<{ row: string; defaultSlots: string[] }> = [
  { row: 'G1AA', defaultSlots: ['1001', '1002', '1003', '1004', '2001', '2002', '2300', '3001', '3002', '4001', '4002', '4003', '4004'] },
  { row: 'G1AB', defaultSlots: ['1001', '1002', '1003', '1004', '2001', '2002', '2003', '3001', '3002', '4001', '4002', '4003', '4004'] },
  { row: 'G1AC', defaultSlots: ['1001', '1002', '1003', '1004', '2001', '2002', '2003', '3001', '3002', '4001', '4002', '4003', '4004'] },
  { row: 'G1AD', defaultSlots: ['1001', '1002', '1003', '1004', '2001', '2002', '2003', '3001', '3002', '4001', '4002', '4003', '4004'] },
  { row: 'G1AE', defaultSlots: ['1001', '1002', '1003', '1004', '2001', '2002', '2003', '3001', '3002', '4001', '4002', '4003', '4004'] },
  { row: 'G1AF', defaultSlots: ['1001', '1002', '1003', '1004', '2001', '2002', '2003', '3001', '3002', '4001', '4002', '4003', '4004'] },
  { row: 'G1AO', defaultSlots: ['1002', '1404', '4004', '4104', '4204', '4304', '4404', '4504', '4604', '4704', '4804', '4904', '5004'] },
];

export const WarehouseRackSeatMap: React.FC<WarehouseRackSeatMapProps> = ({
  onSelectBinForForm,
  selectedBinOverride,
  compactMode = false,
}) => {
  const {
    rackMaster,
    wms,
    productMaster,
    insertStockReceipt,
    insertDynamicTableRow,
    getPermissionsForSide,
  } = useErpData();
  const perms = getPermissionsForSide('WMS');

  const [zoneView, setZoneView] = useState<
    'G1_MAIN_RACK' | 'M_SERIES_AREA' | 'OUT_YARD_AREA' | 'G_WIP_AREA' | 'ALL'
  >('G1_MAIN_RACK');
  const [selectedBinCode, setSelectedBinCode] = useState<string>(
    selectedBinOverride || 'G1AO4104'
  );
  const [searchText, setSearchText] = useState<string>('');
  const [zoomScale, setZoomScale] = useState<'normal' | 'large'>('normal');

  // Quick Add Item to Selected Bin form state
  const [isQuickAddOpen, setIsQuickAddOpen] = useState<boolean>(false);
  const [quickProductCode, setQuickProductCode] = useState<string>(
    productMaster[0]?.['Product Code'] || '01PN3333LOSTBD'
  );
  const [quickBatchNo, setQuickBatchNo] = useState<string>(
    `LOT-${new Date().toISOString().slice(5, 10).replace('-', '')}`
  );
  const [quickQty, setQuickQty] = useState<string>('250');
  const [quickRemarks, setQuickRemarks] = useState<string>('');
  const [actionToast, setActionToast] = useState<string | null>(null);

  // Quick Create New Bin / Area state
  const [isNewBinOpen, setIsNewBinOpen] = useState<boolean>(false);
  const [newBinCodeInput, setNewBinCodeInput] = useState<string>('');
  const [newBinAreaInput, setNewBinAreaInput] = useState<string>('MAIN WAREHOUSE G1');

  // Build complete bin map combining racm_master + wms + standard G1 rack slots
  const allSeatNodes = useMemo(() => {
    const map = new Map<string, SeatBinNode>();

    const ensureBin = (rawCode: string) => {
      const code = normalizeBinCode(rawCode);
      if (!code) return null;
      let existing = map.get(code);
      if (!existing) {
        const cls = classifyWarehouseBin(code);
        existing = {
          binCode: code,
          rowLabel: cls.rowLabel,
          seatLabel: cls.seatLabel,
          seatOrder: cls.seatOrder,
          isMainWarehouseG1: cls.isMainWarehouseG1,
          subZone: cls.subZone,
          activeLots: [],
          historicalCount: 0,
        };
        map.set(code, existing);
      }
      return existing;
    };

    // 1. Seed standard G1 Main Warehouse Rack slots so the G1 Rack Bay shows a full cinema grid
    for (const bay of STANDARD_G1_RACK_BAYS) {
      for (const slot of bay.defaultSlots) {
        ensureBin(`${bay.row}${slot}`);
      }
    }

    // 2. Seed all 230+ bins from racm_master
    for (const r of rackMaster) {
      ensureBin(r['RACK ID'] || r.BIN || r.RACK_ID);
    }

    // 3. Populate live WMS stock items into their respective bins (supporting multiple items per bin!)
    for (const w of wms) {
      const node = ensureBin(w.BIN);
      if (!node) continue;
      const bal = Number(w.Balance_QTY ?? 0);
      if (bal > 0) {
        node.activeLots.push({
          wms_uid: String(w.wms_uid || ''),
          productCode: String(w.PRODUCT_CODE || ''),
          brand: String(w.Brand || 'HOTPACK'),
          description: String(w.Description || w.PRODUCT_CODE || ''),
          balanceQty: bal,
          unit: String(w.UNIT || 'PCS'),
          batchNo: String(w.Batch_No || 'N/A'),
          timestamp: String(w.Timestamp || ''),
        });
      } else {
        node.historicalCount += 1;
      }
    }

    return Array.from(map.values());
  }, [rackMaster, wms]);

  // Summary counts by zone
  const zoneCounts = useMemo(() => {
    const g1 = allSeatNodes.filter((n) => n.isMainWarehouseG1);
    const other = allSeatNodes.filter((n) => !n.isMainWarehouseG1);
    const occupied = allSeatNodes.filter((n) => n.activeLots.length > 0);
    const multiItem = allSeatNodes.filter((n) => n.activeLots.length >= 2 || (!n.isMainWarehouseG1 && n.activeLots.length > 0));
    return {
      g1Total: g1.length,
      g1Occupied: g1.filter((n) => n.activeLots.length > 0).length,
      otherTotal: other.length,
      otherOccupied: other.filter((n) => n.activeLots.length > 0).length,
      totalOccupied: occupied.length,
      multiItemCount: multiItem.length,
    };
  }, [allSeatNodes]);

  // Filter rows for the active Cinema Screen view
  const groupedRows = useMemo(() => {
    const q = searchText.trim().toUpperCase();
    const filtered = allSeatNodes.filter((node) => {
      if (zoneView === 'G1_MAIN_RACK' && !node.isMainWarehouseG1) return false;
      if (zoneView === 'M_SERIES_AREA' && node.subZone !== 'M_SERIES_AREA') return false;
      if (zoneView === 'OUT_YARD_AREA' && node.subZone !== 'OUT_YARD_AREA') return false;
      if (
        zoneView === 'G_WIP_AREA' &&
        node.subZone !== 'G_SERIES_AREA' &&
        node.subZone !== 'WIP_STAGE_AREA'
      ) {
        return false;
      }
      if (q) {
        const matchBin = node.binCode.includes(q) || node.rowLabel.includes(q);
        const matchItem = node.activeLots.some(
          (l) =>
            l.productCode.toUpperCase().includes(q) ||
            l.brand.toUpperCase().includes(q) ||
            l.description.toUpperCase().includes(q) ||
            l.batchNo.toUpperCase().includes(q)
        );
        return matchBin || matchItem;
      }
      return true;
    });

    const rowMap = new Map<string, SeatBinNode[]>();
    for (const node of filtered) {
      const list = rowMap.get(node.rowLabel) || [];
      list.push(node);
      rowMap.set(node.rowLabel, list);
    }

    return Array.from(rowMap.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([rowLabel, seats]) => ({
        rowLabel,
        seats: seats.sort((a, b) => a.seatOrder - b.seatOrder || a.binCode.localeCompare(b.binCode)),
      }));
  }, [allSeatNodes, zoneView, searchText]);

  const activeBinNode = useMemo(
    () =>
      allSeatNodes.find((n) => n.binCode === normalizeBinCode(selectedBinCode)) ||
      allSeatNodes[0],
    [allSeatNodes, selectedBinCode]
  );

  const selectedProductObj = useMemo(
    () =>
      productMaster.find(
        (p) =>
          p['Product Code'] === quickProductCode || p.PRODUCT_CODE === quickProductCode
      ),
    [productMaster, quickProductCode]
  );

  const handleSeatClick = (binCode: string) => {
    setSelectedBinCode(binCode);
    if (onSelectBinForForm) {
      onSelectBinForForm(binCode);
    }
  };

  const handleQuickAddItemToBin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeBinNode) return;
    const qtyNum = Number(quickQty) || 0;
    if (qtyNum <= 0) return;

    await insertStockReceipt({
      Receipt_Type: 'PURCHASE',
      PO_No: 'DIRECT-BIN-PUTAWAY',
      PRODUCT_CODE: quickProductCode,
      Description: selectedProductObj?.des || quickProductCode,
      UNIT: selectedProductObj?.unit || 'PCS',
      Brand: selectedProductObj?.suppl || 'HOTPACK',
      Batch_No: quickBatchNo.trim() || `LOT-${Date.now().toString().slice(-4)}`,
      BIN: activeBinNode.binCode,
      QTY_IN_STOCK: qtyNum,
      Remarks:
        quickRemarks ||
        (activeBinNode.isMainWarehouseG1
          ? 'Main Warehouse G1 Rack Putaway'
          : 'Multi-Item Bin Area Putaway'),
    } as any);

    setActionToast(
      `Added ${qtyNum} ${selectedProductObj?.unit || 'PCS'} of ${quickProductCode} into ${activeBinNode.binCode}`
    );
    setIsQuickAddOpen(false);
    setTimeout(() => setActionToast(null), 3500);
  };

  const handleCreateNewBin = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanBin = normalizeBinCode(newBinCodeInput);
    if (!cleanBin) return;

    await insertDynamicTableRow('RACK_MASTER', {
      'RACK ID': cleanBin,
      RACK_ID: cleanBin,
      BIN: cleanBin,
      Area: newBinAreaInput || (cleanBin.startsWith('G1') ? 'MAIN WAREHOUSE G1' : 'BIN AREA'),
    });

    setSelectedBinCode(cleanBin);
    setNewBinCodeInput('');
    setIsNewBinOpen(false);
    setActionToast(`Created new ${cleanBin.startsWith('G1') ? 'G1 Main Warehouse Rack' : 'Multi-Item Bin Area'}: ${cleanBin}`);
    setTimeout(() => setActionToast(null), 3500);
  };

  const activeBinUnitTotals = useMemo(
    () =>
      aggregateQuantitiesByUnitFamily(
        activeBinNode?.activeLots || [],
        (l) => l.balanceQty,
        (l) => l.unit
      ),
    [activeBinNode]
  );

  return (
    <div
      data-testid="cinema-warehouse-bin-map"
      className="grid grid-cols-1 xl:grid-cols-12 gap-4"
    >
      {/* Left 8 Columns: Cinema-Seat-Style Interactive Rack Matrix */}
      <div className="xl:col-span-8 bg-slate-950 text-white rounded-2xl border border-slate-800 shadow-xl overflow-hidden flex flex-col">
        {/* Top Cinema Header & Zone Selector */}
        <div className="px-5 py-4 border-b border-slate-800/80 flex flex-wrap items-center justify-between gap-3 bg-slate-900/70">
          <div>
            <div className="flex items-center gap-2">
              <Warehouse className="w-4 h-4 text-amber-400" />
              <span className="text-[11px] font-mono uppercase tracking-widest text-amber-400 font-bold">
                JTRONE6 INTERACTIVE SLOT & BIN MATRIX
              </span>
            </div>
            <h2 className="text-base font-bold text-white mt-0.5">
              {zoneView === 'G1_MAIN_RACK'
                ? 'Main Warehouse Rack Bay (G1 Series)'
                : zoneView === 'M_SERIES_AREA'
                  ? 'Created Multi-Item Bin Areas (MA01 – MN10)'
                  : zoneView === 'OUT_YARD_AREA'
                    ? 'Outbound Yard Multi-Item Areas (OUT AA – OUT AN)'
                    : zoneView === 'G_WIP_AREA'
                      ? 'Floor & WIP Multi-Item Bin Areas (GA–GD / WIP / WH)'
                      : 'Complete Facility Rack & Bin Area Matrix'}
            </h2>
            <p className="text-[11px] text-slate-400 mt-0.5">
              <span className="text-emerald-400 font-semibold">G1*</span> = Main Warehouse Rack Bins •{' '}
              <span className="text-blue-400 font-semibold">All Other Codes</span> = Created Multi-Item Bin Areas (store & add multiple items per bin)
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setIsNewBinOpen(true)}
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 text-amber-400" />
              New Bin / Area
            </button>
            <button
              type="button"
              onClick={() =>
                setZoomScale((prev) => (prev === 'normal' ? 'large' : 'normal'))
              }
              title="Toggle Seat Zoom"
              className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 cursor-pointer"
            >
              {zoomScale === 'normal' ? (
                <ZoomIn className="w-4 h-4" />
              ) : (
                <ZoomOut className="w-4 h-4" />
              )}
            </button>
          </div>
        </div>

        {/* Zone Switcher Bar + Search */}
        <div className="px-5 py-2.5 bg-slate-900/40 border-b border-slate-800/80 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              {
                id: 'G1_MAIN_RACK',
                label: `G1 Main Warehouse Racks (${zoneCounts.g1Total})`,
                badge: 'MAIN RACK',
              },
              {
                id: 'M_SERIES_AREA',
                label: 'M-Series Bin Areas (MA–MN)',
                badge: 'MULTI-ITEM',
              },
              {
                id: 'OUT_YARD_AREA',
                label: 'OUT Yard Areas (AA–AN)',
                badge: 'MULTI-ITEM',
              },
              {
                id: 'G_WIP_AREA',
                label: 'GA–GD & WIP Bin Areas',
                badge: 'MULTI-ITEM',
              },
              {
                id: 'ALL',
                label: `All Bins (${allSeatNodes.length})`,
                badge: 'ALL',
              },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                data-testid={`seat-zone-tab-${tab.id}`}
                onClick={() => setZoneView(tab.id as any)}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5 ${
                  zoneView === tab.id
                    ? 'bg-amber-500 text-slate-950 shadow-sm font-bold'
                    : 'bg-slate-900 text-slate-300 hover:bg-slate-800 border border-slate-800'
                }`}
              >
                <span>{tab.label}</span>
              </button>
            ))}
          </div>

          <div className="relative min-w-[200px]">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="Search bin or item inside..."
              className="w-full pl-8 pr-3 py-1 text-xs bg-slate-900 border border-slate-700 rounded-lg text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
            />
          </div>
        </div>

        {/* Cinema Screen Trapezoid Banner (Exactly like Screenshot) */}
        <div className="pt-5 pb-2 px-8 flex flex-col items-center">
          <div
            className="w-full max-w-xl h-8 bg-gradient-to-b from-slate-700/90 to-slate-800/40 border-t-2 border-amber-400/70 flex items-center justify-center text-xs font-bold tracking-widest uppercase text-slate-200 shadow-lg"
            style={{
              clipPath: 'polygon(6% 0%, 94% 0%, 100% 100%, 0% 100%)',
            }}
          >
            {zoneView === 'G1_MAIN_RACK'
              ? 'MAIN WAREHOUSE RACK AISLE — G1 SERIES'
              : 'MULTI-ITEM FLOOR BIN AREAS — LOADING & STAGING SIDE'}
          </div>
        </div>

        {/* Cinema Seat Matrix Rows */}
        <div
          data-testid="warehouse-bin-map-grid"
          className={`px-6 py-4 overflow-auto ${
            compactMode ? 'max-h-[360px]' : 'max-h-[470px]'
          } space-y-2.5`}
        >
          {groupedRows.map(({ rowLabel, seats }) => (
            <div
              key={rowLabel}
              className="flex items-center gap-3 min-w-max"
            >
              {/* Left Row Identifier (Like A, B, C, D in Cinema Map) */}
              <div className="w-16 shrink-0 text-right pr-2">
                <span className="font-mono text-xs font-bold text-slate-300">
                  {rowLabel}
                </span>
              </div>

              {/* Numbered Rounded-Square Seats */}
              <div className="flex items-center gap-2 flex-wrap">
                {seats.map((seat, idx) => {
                  const isSelected =
                    seat.binCode === normalizeBinCode(selectedBinCode);
                  const itemCount = seat.activeLots.length;
                  const isMultiItem =
                    itemCount >= 2 || (!seat.isMainWarehouseG1 && itemCount === 1);
                  const isOccupiedSingle =
                    seat.isMainWarehouseG1 && itemCount === 1;
                  const hadHistory = itemCount === 0 && seat.historicalCount > 0;

                  // Exact 4-state color coding matching the Cinema Seat screenshot:
                  // Amber = Selected
                  // Royal Blue = Multi-Item Bin Area / Multiple Active Lots
                  // Dark Slate = Occupied / Reserved (Single Lot or Historical Depleted)
                  // Emerald Green = Available
                  let seatColorClass =
                    'bg-emerald-500/90 hover:bg-emerald-400 text-slate-950 border-emerald-400';
                  if (isSelected) {
                    seatColorClass =
                      'bg-amber-400 text-slate-950 border-amber-200 ring-2 ring-amber-400/60 scale-105';
                  } else if (isMultiItem) {
                    seatColorClass =
                      'bg-blue-600 hover:bg-blue-500 text-white border-blue-400 shadow-sm';
                  } else if (isOccupiedSingle) {
                    seatColorClass =
                      'bg-slate-700 hover:bg-slate-600 text-white border-slate-500';
                  } else if (hadHistory) {
                    seatColorClass =
                      'bg-emerald-600/75 hover:bg-emerald-500 text-white border-emerald-400/60';
                  }

                  // Add subtle aisle gap every 4 seats for visual clarity like Cinema aisles
                  const addAisleGap = idx > 0 && idx % 5 === 0;

                  return (
                    <button
                      key={seat.binCode}
                      type="button"
                      data-testid={`bin-tile-${seat.binCode}`}
                      onClick={() => handleSeatClick(seat.binCode)}
                      title={`${seat.binCode} (${
                        seat.isMainWarehouseG1
                          ? 'Main Warehouse G1 Rack'
                          : 'Multi-Item Bin Area'
                      }) — ${itemCount} active item(s)`}
                      className={`relative ${
                        zoomScale === 'large'
                          ? 'min-w-[46px] h-11 px-2 text-xs'
                          : 'min-w-[36px] h-8 px-1.5 text-[11px]'
                      } ${
                        addAisleGap ? 'ml-2.5' : ''
                      } rounded-lg border font-mono font-bold flex flex-col items-center justify-center transition-all cursor-pointer select-none ${seatColorClass}`}
                    >
                      <span className="leading-none">{seat.seatLabel}</span>
                      {itemCount > 0 && (
                        <span className="text-[9px] font-extrabold leading-none mt-0.5 opacity-95">
                          {itemCount}x
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        {/* Bottom Cinema Seat Legend + Action Bar (Matching Screenshot) */}
        <div className="px-6 py-4 bg-slate-900 border-t border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex flex-wrap items-center justify-center gap-5 text-xs font-medium text-slate-300">
            <div className="flex items-center gap-2">
              <span className="w-4 h-4 rounded bg-amber-400 inline-block border border-amber-200" />
              <span>Selected</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-4 h-4 rounded bg-emerald-500 inline-block border border-emerald-400" />
              <span>Available</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-4 h-4 rounded bg-slate-700 inline-block border border-slate-500" />
              <span>Occupied (G1 Rack)</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-4 h-4 rounded bg-blue-600 inline-block border border-blue-400" />
              <span>Multi-Item Area / 2+ Items</span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setIsQuickAddOpen(true)}
              className="px-5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs uppercase tracking-wider transition-colors cursor-pointer flex items-center gap-1.5 shadow-md"
            >
              <Plus className="w-4 h-4" />
              <span>Add Item to {activeBinNode?.binCode}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Right 4 Columns: Selected Seat / Multi-Item Bin Area Inspector & Quick Putaway */}
      <div className="xl:col-span-4 bg-white rounded-2xl border border-slate-200 shadow-xs p-4 flex flex-col justify-between space-y-4">
        <div className="space-y-3">
          <div className="flex items-start justify-between border-b border-slate-100 pb-3">
            <div>
              <div className="flex items-center gap-1.5">
                <MapPin className="w-4 h-4 text-blue-600" />
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  {activeBinNode?.isMainWarehouseG1
                    ? 'MAIN WAREHOUSE RACK BIN (G1 SERIES)'
                    : 'CREATED MULTI-ITEM BIN AREA'}
                </span>
              </div>
              <div className="flex items-center gap-2 mt-1">
                <h3 className="text-lg font-mono font-extrabold text-slate-900">
                  {activeBinNode?.binCode}
                </h3>
                <span
                  className={`text-[10px] font-semibold px-2 py-0.5 rounded ${
                    activeBinNode?.isMainWarehouseG1
                      ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                      : 'bg-blue-50 text-blue-800 border border-blue-200'
                  }`}
                >
                  {activeBinNode?.isMainWarehouseG1
                    ? 'G1 Main Warehouse'
                    : 'Multi-Item Area'}
                </span>
              </div>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Row <span className="font-mono font-semibold">{activeBinNode?.rowLabel}</span> • Slot{' '}
                <span className="font-mono font-semibold">{activeBinNode?.seatLabel}</span> •{' '}
                <span className="font-semibold text-slate-700">
                  {activeBinNode?.activeLots.length || 0} active item batch(es)
                </span>
              </p>
            </div>

            <button
              type="button"
              onClick={() => setIsQuickAddOpen((prev) => !prev)}
              className="px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs flex items-center gap-1 cursor-pointer shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Item</span>
            </button>
          </div>

          {actionToast && (
            <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-medium flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{actionToast}</span>
            </div>
          )}

          {/* Quick Multi-Item Putaway Form */}
          {isQuickAddOpen && (
            <form
              onSubmit={handleQuickAddItemToBin}
              className="p-3.5 rounded-xl bg-blue-50/70 border border-blue-200 space-y-2.5 text-xs"
            >
              <div className="flex items-center justify-between">
                <span className="font-bold text-blue-950 uppercase tracking-wider text-[11px]">
                  Add Item to {activeBinNode?.binCode}
                </span>
                <button
                  type="button"
                  onClick={() => setIsQuickAddOpen(false)}
                  className="text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <div>
                <label className="block text-[10px] font-semibold uppercase text-slate-600 mb-0.5">
                  Product
                </label>
                <select
                  value={quickProductCode}
                  onChange={(e) => setQuickProductCode(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-mono text-xs"
                >
                  {productMaster.map((p) => (
                    <option
                      key={`${p.Product_ID}-${p['Product Code']}`}
                      value={p['Product Code']}
                    >
                      {p['Product Code']} | {p.suppl} — {p.des}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] font-semibold uppercase text-slate-600 mb-0.5">
                    Batch / Lot No
                  </label>
                  <input
                    type="text"
                    value={quickBatchNo}
                    onChange={(e) => setQuickBatchNo(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-mono text-xs"
                    required
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-semibold uppercase text-slate-600 mb-0.5">
                    Qty ({selectedProductObj?.unit || 'PCS'})
                  </label>
                  <input
                    type="number"
                    step="any"
                    value={quickQty}
                    onChange={(e) => setQuickQty(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-mono font-bold text-xs"
                    required
                  />
                </div>
              </div>
              <input
                type="text"
                value={quickRemarks}
                onChange={(e) => setQuickRemarks(e.target.value)}
                placeholder="Optional note (e.g. Pallet #2, Floor Zone)"
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
              />
              <button
                type="submit"
                disabled={!perms.canEdit}
                className="w-full py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs cursor-pointer"
              >
                Save Item into {activeBinNode?.binCode}
              </button>
            </form>
          )}

          {/* Create New G1 Rack Slot or Multi-Item Bin Area Form */}
          {isNewBinOpen && (
            <form
              onSubmit={handleCreateNewBin}
              className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 space-y-2.5 text-xs"
            >
              <div className="flex items-center justify-between">
                <span className="font-bold text-amber-950 uppercase tracking-wider text-[11px]">
                  Create New Rack Bin or Multi-Item Bin Area
                </span>
                <button
                  type="button"
                  onClick={() => setIsNewBinOpen(false)}
                  className="text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <div>
                <label className="block text-[10px] font-semibold uppercase text-slate-600 mb-0.5">
                  Bin Code (Start with G1 for Main Warehouse, or any code for Bin Area)
                </label>
                <input
                  type="text"
                  value={newBinCodeInput}
                  onChange={(e) => setNewBinCodeInput(e.target.value.toUpperCase())}
                  placeholder="e.g. G1AA1005 or MZ01"
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-mono text-xs"
                  required
                />
              </div>
              <div>
                <label className="block text-[10px] font-semibold uppercase text-slate-600 mb-0.5">
                  Zone Description
                </label>
                <input
                  type="text"
                  value={newBinAreaInput}
                  onChange={(e) => setNewBinAreaInput(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                />
              </div>
              <button
                type="submit"
                className="w-full py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs cursor-pointer"
              >
                Register Bin in racm_master
              </button>
            </form>
          )}

          {/* Unit-Safe Totals Inside This Bin */}
          {activeBinUnitTotals.length > 0 && (
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                Unit-Safe Totals in {activeBinNode?.binCode}
              </span>
              <div className="flex flex-wrap gap-2">
                {activeBinUnitTotals.map((t) => (
                  <span
                    key={t.family}
                    className="font-mono font-bold text-xs text-slate-900 bg-white px-2.5 py-1 rounded border border-slate-200"
                  >
                    {t.totalQuantity.toLocaleString()} {t.unitLabel}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* List of All Items Currently Stored in Selected Bin / Area */}
          <div className="space-y-2 max-h-[320px] overflow-y-auto pr-1">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center justify-between">
              <span>Items Stored in {activeBinNode?.binCode}</span>
              <span className="font-mono text-slate-700">
                {activeBinNode?.activeLots.length || 0} item(s)
              </span>
            </div>

            {!activeBinNode || activeBinNode.activeLots.length === 0 ? (
              <div className="p-6 rounded-xl border border-dashed border-slate-200 text-center space-y-2">
                <Box className="w-6 h-6 text-emerald-500 mx-auto" />
                <div className="text-xs font-semibold text-slate-700">
                  {activeBinNode?.binCode} is Available (Empty)
                </div>
                <p className="text-[11px] text-slate-500">
                  {activeBinNode?.isMainWarehouseG1
                    ? 'Main Warehouse G1 Rack slot ready for pallet putaway.'
                    : 'Created Multi-Item Bin Area — you can store multiple items and batches here.'}
                </p>
                <button
                  type="button"
                  onClick={() => setIsQuickAddOpen(true)}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add First Item Here</span>
                </button>
              </div>
            ) : (
              activeBinNode.activeLots.map((lot, idx) => (
                <div
                  key={`${lot.wms_uid}-${idx}`}
                  className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 hover:bg-white transition-colors space-y-1"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-bold text-xs text-slate-900">
                      {lot.productCode}
                    </span>
                    <span className="font-mono font-extrabold text-xs text-blue-700">
                      {lot.balanceQty.toLocaleString()} {lot.unit}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-600 truncate">
                    {lot.description}
                  </div>
                  <div className="flex items-center justify-between text-[10px] text-slate-400 pt-1 border-t border-slate-200/60">
                    <span>Brand: {lot.brand}</span>
                    <span className="font-mono">Batch: {lot.batchNo}</span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Warehouse Rule Summary Footer */}
        <div className="p-3 rounded-xl bg-slate-900 text-slate-200 text-[11px] space-y-1">
          <div className="font-bold text-white flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5 text-amber-400" />
            <span>Warehouse Bin Architecture</span>
          </div>
          <p className="text-slate-400 leading-relaxed">
            • <strong className="text-emerald-400">G1* Bins</strong>: Main Warehouse Racks ({zoneCounts.g1Occupied}/{zoneCounts.g1Total} active).
            <br />• <strong className="text-blue-400">Other Bins (MA–MN, GA–GD, OUT, WIP)</strong>: Created Multi-Item Bin Areas ({zoneCounts.otherOccupied}/{zoneCounts.otherTotal} active) supporting unlimited multi-item storage.
          </p>
        </div>
      </div>
    </div>
  );
};
