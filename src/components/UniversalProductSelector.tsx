import React, { useState, useMemo, useRef, useEffect } from 'react';
import { Search, Calculator } from 'lucide-react';
import {
  type ErpProductMasterRecord,
  getValidProductUnits,
  calculateDualUnitQuantities,
  type DualUnitCalculationResult,
} from '../lib/erpEngine';

export interface SelectedProductSnapshot {
  Product_ID: number | string;
  productId: number;
  productCode: string;
  brand: string;
  description: string;
  baseUnit: string;
  secondaryUnit: string | null;
  conversionFactor: number;
  productGroup: string;
  barcode: string;
}

interface UniversalProductSelectorProps {
  products: ErpProductMasterRecord[];
  selectedProductId?: number | string | null;
  selectedProductCode?: string;
  selectedBrand?: string;
  onSelectProduct?: (snapshot: SelectedProductSnapshot, raw: ErpProductMasterRecord) => void;
  onSelect?: (snapshot: SelectedProductSnapshot, raw: ErpProductMasterRecord) => void;
  label?: string;
  placeholder?: string;
  showIdentityCards?: boolean;
  showSeparateFields?: boolean;
  required?: boolean;
}

export const UniversalProductSelector: React.FC<UniversalProductSelectorProps> = ({
  products,
  selectedProductId,
  selectedProductCode,
  selectedBrand,
  onSelectProduct,
  onSelect,
  label = 'Universal Product Lookup (By Code, Brand, Description, Barcode, or ID)',
  placeholder = 'Search Product Code, Brand, Description, Barcode, or ID...',
  showIdentityCards = true,
  showSeparateFields = false,
}) => {
  const [query, setQuery] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const activeProduct = useMemo(() => {
    if (selectedProductId !== undefined && selectedProductId !== null && String(selectedProductId) !== '') {
      const byId = products.find((p) => String(p.Product_ID) === String(selectedProductId));
      if (byId) return byId;
    }
    if (selectedProductCode && selectedBrand) {
      const byComposite = products.find(
        (p) =>
          String(p['Product Code'] || p.PRODUCT_CODE || '').toUpperCase() ===
            selectedProductCode.toUpperCase() &&
          String(p.Brand || p.suppl || '').toUpperCase() === selectedBrand.toUpperCase()
      );
      if (byComposite) return byComposite;
    }
    if (selectedProductCode) {
      return products.find(
        (p) =>
          String(p['Product Code'] || p.PRODUCT_CODE || '').toUpperCase() ===
          selectedProductCode.toUpperCase()
      );
    }
    return undefined;
  }, [products, selectedProductId, selectedProductCode, selectedBrand]);

  const filteredProducts = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return products.slice(0, 60);
    return products
      .filter((p) => {
        const code = String(p['Product Code'] || p.PRODUCT_CODE || '').toLowerCase();
        const brand = String(p.Brand || p.suppl || '').toLowerCase();
        const desc = String(p.Description || p.des || '').toLowerCase();
        const bc = String(p['BARCODE NUMBER'] || '').toLowerCase();
        const pid = String(p.Product_ID || '').toLowerCase();
        const grp = String(p.product_group || '').toLowerCase();
        return (
          code.includes(q) ||
          brand.includes(q) ||
          desc.includes(q) ||
          bc.includes(q) ||
          pid === q ||
          grp.includes(q)
        );
      })
      .slice(0, 60);
  }, [products, query]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const handleChoose = (p: ErpProductMasterRecord) => {
    const code = p['Product Code'] || p.PRODUCT_CODE || '';
    const brand = p.Brand || p.suppl || 'HOTPACK';
    const desc = p.Description || p.des || code;
    const baseUnit = p.unit || p.UNIT || 'PCS';
    const snapshot: SelectedProductSnapshot = {
      Product_ID: p.Product_ID,
      productId: Number(p.Product_ID) || 0,
      productCode: code,
      brand,
      description: desc,
      baseUnit,
      secondaryUnit: p.df_unit || null,
      conversionFactor: Number(p.deffr || 1),
      productGroup: p.product_group || 'GENERAL',
      barcode: String(p['BARCODE NUMBER'] || code || ''),
    };
    if (typeof onSelectProduct === 'function') {
      onSelectProduct(snapshot, p);
    }
    if (typeof onSelect === 'function') {
      onSelect(snapshot, p);
    }
    setQuery('');
    setIsOpen(false);
  };

  return (
    <div ref={containerRef} className="space-y-2.5">
      <div className="relative">
        <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-600 mb-1">
          {label}
        </label>
        <div className="relative flex items-center">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none" />
          <input
            type="text"
            value={query}
            onFocus={() => setIsOpen(true)}
            onChange={(e) => {
              setQuery(e.target.value);
              setIsOpen(true);
            }}
            placeholder={
              activeProduct
                ? `${activeProduct['Product Code'] || activeProduct.PRODUCT_CODE} (${activeProduct.Brand || activeProduct.suppl}) — ${activeProduct.Description || activeProduct.des}`
                : placeholder
            }
            className="w-full pl-9 pr-24 py-2 text-xs bg-white border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
          />
          <button
            type="button"
            onClick={() => setIsOpen((prev) => !prev)}
            className="absolute right-1.5 px-2 py-1 text-[11px] font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded border border-blue-200 cursor-pointer"
          >
            {isOpen ? 'Close' : `Browse (${products.length})`}
          </button>
        </div>

        {isOpen && (
          <div className="absolute z-40 mt-1 w-full bg-white border border-slate-300 rounded-lg shadow-xl max-h-72 overflow-y-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-slate-100 text-slate-700 sticky top-0 border-b border-slate-200 text-[10px] uppercase tracking-wider">
                <tr>
                  <th className="py-1.5 px-2.5 font-semibold">ID</th>
                  <th className="py-1.5 px-2.5 font-semibold">Product Code</th>
                  <th className="py-1.5 px-2.5 font-semibold">Brand</th>
                  <th className="py-1.5 px-2.5 font-semibold">Description</th>
                  <th className="py-1.5 px-2.5 font-semibold">Base Unit</th>
                  <th className="py-1.5 px-2.5 font-semibold">Sec. Unit</th>
                  <th className="py-1.5 px-2.5 font-semibold text-right">Factor</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredProducts.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-4 px-3 text-center text-slate-500">
                      No matching products in catalog.
                    </td>
                  </tr>
                ) : (
                  filteredProducts.map((p) => {
                    const pCode = p['Product Code'] || p.PRODUCT_CODE || '';
                    const pBrand = p.Brand || p.suppl || '';
                    const isSelected =
                      activeProduct &&
                      String(activeProduct.Product_ID) === String(p.Product_ID) &&
                      (activeProduct['Product Code'] || activeProduct.PRODUCT_CODE) === pCode &&
                      (activeProduct.Brand || activeProduct.suppl) === pBrand;
                    return (
                      <tr
                        key={`${p.Product_ID}-${pCode}-${pBrand}`}
                        onClick={() => handleChoose(p)}
                        className={`cursor-pointer transition-colors ${
                          isSelected ? 'bg-blue-50/90 font-medium' : 'hover:bg-slate-50'
                        }`}
                      >
                        <td className="py-1.5 px-2.5 font-mono text-[11px] text-slate-500">
                          #{p.Product_ID}
                        </td>
                        <td className="py-1.5 px-2.5 font-mono font-semibold text-slate-900">
                          {pCode}
                        </td>
                        <td className="py-1.5 px-2.5">
                          <span className="inline-flex px-1.5 py-0.5 rounded bg-slate-100 text-slate-800 font-semibold text-[10px] border border-slate-200">
                            {pBrand || '—'}
                          </span>
                        </td>
                        <td className="py-1.5 px-2.5 text-slate-700 truncate max-w-xs">
                          {p.Description || p.des}
                        </td>
                        <td className="py-1.5 px-2.5 font-mono font-semibold text-blue-700">
                          {p.unit || p.UNIT}
                        </td>
                        <td className="py-1.5 px-2.5 font-mono text-slate-600">
                          {p.df_unit && p.df_unit !== (p.unit || p.UNIT) && Number(p.deffr) > 1
                            ? p.df_unit
                            : '—'}
                        </td>
                        <td className="py-1.5 px-2.5 font-mono text-right text-slate-600">
                          {Number(p.deffr) > 1 ? `1:${p.deffr}` : '1'}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {(showIdentityCards || showSeparateFields) && activeProduct && (
        <div className="grid grid-cols-2 sm:grid-cols-6 gap-2 bg-slate-50 border border-slate-200 rounded-md p-2.5 text-xs">
          <div>
            <div className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold">
              Product ID
            </div>
            <div className="font-mono font-bold text-slate-900 mt-0.5">
              #{activeProduct.Product_ID}
            </div>
          </div>
          <div>
            <div className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold">
              Product Code
            </div>
            <div className="font-mono font-bold text-blue-700 mt-0.5 truncate">
              {activeProduct['Product Code'] || activeProduct.PRODUCT_CODE}
            </div>
          </div>
          <div>
            <div className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold">
              Brand
            </div>
            <div className="font-semibold text-slate-900 mt-0.5">
              {activeProduct.Brand || activeProduct.suppl}
            </div>
          </div>
          <div className="sm:col-span-2">
            <div className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold">
              Description
            </div>
            <div
              className="font-medium text-slate-800 mt-0.5 truncate"
              title={activeProduct.Description || activeProduct.des}
            >
              {activeProduct.Description || activeProduct.des}
            </div>
          </div>
          <div>
            <div className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold">
              Units & Factor
            </div>
            <div className="font-mono font-semibold text-slate-900 mt-0.5">
              {activeProduct.unit || activeProduct.UNIT}
              {activeProduct.df_unit &&
              activeProduct.df_unit !== (activeProduct.unit || activeProduct.UNIT) &&
              Number(activeProduct.deffr) > 1
                ? ` / ${activeProduct.df_unit} (1:${activeProduct.deffr})`
                : ' (Base Only)'}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

interface DualUnitQuantityInputProps {
  product?: ErpProductMasterRecord | null;
  selectedUnit: string;
  enteredQty?: number;
  value?: string | number;
  onUnitChange?: (unit: string, calc: DualUnitCalculationResult) => void;
  onQtyChange?: (qty: number, calc: DualUnitCalculationResult) => void;
  onChange?: (res: {
    entryQty: string;
    entryUnit: string;
    baseQty: number;
    secondaryQty: number | null;
    calc: DualUnitCalculationResult;
  }) => void;
  maxAvailableBaseQty?: number | null;
  label?: string;
  required?: boolean;
}

export const DualUnitQuantityInput: React.FC<DualUnitQuantityInputProps> = ({
  product,
  selectedUnit,
  enteredQty,
  value,
  onUnitChange,
  onQtyChange,
  onChange,
  maxAvailableBaseQty,
  label = 'Transaction Quantity & Dual-Unit Conversion',
}) => {
  const validUnits = useMemo(() => getValidProductUnits(product), [product]);
  const baseUnit = product?.unit || product?.UNIT || validUnits[0] || 'PCS';
  const secondaryUnit = product?.df_unit || null;
  const conversionFactor = Number(product?.deffr || 1);

  const numericQty = useMemo(() => {
    if (enteredQty !== undefined && enteredQty !== null) return Number(enteredQty) || 0;
    if (value !== undefined && value !== null) return Number(value) || 0;
    return 0;
  }, [enteredQty, value]);

  const effectiveUnit = validUnits.includes(String(selectedUnit || '').toUpperCase())
    ? String(selectedUnit).toUpperCase()
    : validUnits[0];

  const calc = useMemo(
    () =>
      calculateDualUnitQuantities({
        enteredQty: numericQty,
        selectedUnit: effectiveUnit,
        baseUnit,
        secondaryUnit,
        conversionFactor,
      }),
    [numericQty, effectiveUnit, baseUnit, secondaryUnit, conversionFactor]
  );

  const exceedsAvailable =
    maxAvailableBaseQty !== undefined &&
    maxAvailableBaseQty !== null &&
    calc.baseQty > maxAvailableBaseQty + 0.0001;

  return (
    <div className="bg-slate-50/90 border border-slate-200 rounded-md p-3 space-y-2.5">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
          <Calculator className="w-3.5 h-3.5 text-blue-600" />
          {label}
        </span>
        {calc.hasDualUnit && (
          <span className="text-[11px] font-mono font-semibold text-blue-700 bg-blue-50 border border-blue-200 px-2 py-0.5 rounded">
            1 {secondaryUnit} = {conversionFactor.toLocaleString()} {baseUnit}
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
        <div>
          <label className="block text-[10px] font-semibold uppercase text-slate-600 mb-1">
            Transaction Unit
          </label>
          <select
            value={effectiveUnit}
            onChange={(e) => {
              const nextUnit = e.target.value;
              const nextCalc = calculateDualUnitQuantities({
                enteredQty: numericQty,
                selectedUnit: nextUnit,
                baseUnit,
                secondaryUnit,
                conversionFactor,
              });
              if (typeof onUnitChange === 'function') {
                onUnitChange(nextUnit, nextCalc);
              }
              if (typeof onChange === 'function') {
                onChange({
                  entryQty: String(numericQty),
                  entryUnit: nextUnit,
                  baseQty: nextCalc.baseQty,
                  secondaryQty: nextCalc.secondaryQty,
                  calc: nextCalc,
                });
              }
            }}
            className="w-full px-2.5 py-1.5 text-xs font-semibold bg-white border border-slate-300 rounded text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
          >
            {validUnits.map((u) => (
              <option key={u} value={u}>
                {u} {u === baseUnit ? '(Base Unit)' : `(Secondary • x${conversionFactor})`}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[10px] font-semibold uppercase text-slate-600 mb-1">
            Entered Qty ({effectiveUnit}) — Editable
          </label>
          <input
            type="number"
            min={0}
            step="any"
            value={numericQty || ''}
            onChange={(e) => {
              const val = e.target.value === '' ? 0 : Number(e.target.value);
              const nextCalc = calculateDualUnitQuantities({
                enteredQty: val,
                selectedUnit: effectiveUnit,
                baseUnit,
                secondaryUnit,
                conversionFactor,
              });
              if (typeof onQtyChange === 'function') {
                onQtyChange(val, nextCalc);
              }
              if (typeof onChange === 'function') {
                onChange({
                  entryQty: e.target.value,
                  entryUnit: effectiveUnit,
                  baseQty: nextCalc.baseQty,
                  secondaryQty: nextCalc.secondaryQty,
                  calc: nextCalc,
                });
              }
            }}
            className={`w-full px-2.5 py-1.5 text-xs font-mono font-bold bg-white border rounded text-slate-900 focus:outline-none focus:ring-2 ${
              exceedsAvailable
                ? 'border-red-500 focus:ring-red-500'
                : 'border-slate-300 focus:ring-blue-600'
            }`}
            placeholder="0"
          />
        </div>

        <div>
          <label className="block text-[10px] font-semibold uppercase text-slate-500 mb-1">
            Base Accounting Qty ({baseUnit})
          </label>
          <div className="px-2.5 py-1.5 text-xs font-mono font-bold bg-slate-100 border border-slate-200 rounded text-slate-900">
            {calc.baseQty.toLocaleString()} {baseUnit}
          </div>
        </div>

        <div>
          <label className="block text-[10px] font-semibold uppercase text-slate-500 mb-1">
            Secondary Equivalent ({secondaryUnit || 'N/A'})
          </label>
          <div className="px-2.5 py-1.5 text-xs font-mono font-semibold bg-slate-100 border border-slate-200 rounded text-slate-700">
            {calc.hasDualUnit && calc.secondaryQty !== null
              ? `${calc.secondaryQty.toLocaleString()} ${secondaryUnit}`
              : 'Single Unit Only'}
          </div>
        </div>
      </div>

      {exceedsAvailable && (
        <div className="text-[11px] font-semibold text-red-600 bg-red-50 border border-red-200 px-2.5 py-1 rounded">
          Insufficient stock: Entered {calc.baseQty.toLocaleString()} {baseUnit} exceeds available balance (
          {Number(maxAvailableBaseQty).toLocaleString()} {baseUnit}).
        </div>
      )}
    </div>
  );
};
