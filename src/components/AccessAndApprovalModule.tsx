import React, { useState } from 'react';
import {
  ShieldCheck,
  UserPlus,
  Trash2,
  CheckCircle2,
  XCircle,
  Check,
  Edit3,
} from 'lucide-react';
import { useErpData } from '../lib/supabase';
import { getDefaultGranularPermissions } from '../lib/appStudioSchema';
import {
  DepartmentSide,
  GranularPermissions,
  ModuleActionPermissions,
  UserAccessRow,
  UserRole,
} from '../types/database';

const ALL_SIDES: DepartmentSide[] = ['WMS', 'INVENTORY', 'PRODUCTION', 'QC'];
const MAIN_ROLES: UserRole[] = ['SUPERADMIN', 'ADMIN', 'APPROVER', 'USER'];

/**
 * 1. ROLE & ACCESS MODULE
 * Progressive flow:
 *  Step 1: Select Role + Username + Email
 *  Step 2: Check which Access (WMS / INVENTORY / PRODUCTION / QC) is required
 *  Step 3: When an Access is checked, reveal checkboxes for View / Edit / Delete / Print for that Access
 */
export const RoleAccessModule: React.FC = () => {
  const {
    userAccess,
    currentUserEmail,
    setCurrentUserEmail,
    upsertUserAccess,
    deleteUserAccess,
  } = useErpData();

  const [editingUid, setEditingUid] = useState<string | null>(null);
  const [username, setUsername] = useState<string>('');
  const [usermail, setUsermail] = useState<string>('');
  const [role, setRole] = useState<UserRole>('USER');
  const [permissions, setPermissions] = useState<GranularPermissions>(() =>
    getDefaultGranularPermissions('USER')
  );
  const [savedBanner, setSavedBanner] = useState<string | null>(null);

  const handleRoleSelect = (nextRole: UserRole) => {
    setRole(nextRole);
    setPermissions(getDefaultGranularPermissions(nextRole));
  };

  const handleEditUser = (u: UserAccessRow) => {
    setEditingUid(u.uid);
    setUsername(u.username);
    setUsermail(u.usermail);
    setRole(u.role);
    setPermissions(u.permissions || getDefaultGranularPermissions(u.role));
  };

  const handleResetForm = () => {
    setEditingUid(null);
    setUsername('');
    setUsermail('');
    setRole('USER');
    setPermissions(getDefaultGranularPermissions('USER'));
  };

  const toggleSideAccess = (side: DepartmentSide) => {
    setPermissions((prev) => {
      const isChecked = prev.allowedSides.includes(side);
      const nextSides = isChecked
        ? prev.allowedSides.filter((s) => s !== side)
        : [...prev.allowedSides, side];

      const nextModPerms = { ...(prev.modulePermissions || {}) };
      if (!isChecked && !nextModPerms[side]) {
        nextModPerms[side] = {
          canView: true,
          canEdit: role !== 'VIEW_ONLY',
          canDelete: role === 'SUPERADMIN' || role === 'ADMIN',
          canPrint: true,
        };
      }
      return {
        ...prev,
        allowedSides: nextSides,
        modulePermissions: nextModPerms,
      };
    });
  };

  const toggleModuleAction = (
    side: DepartmentSide,
    actionKey: keyof ModuleActionPermissions
  ) => {
    setPermissions((prev) => {
      const currentSidePerm: ModuleActionPermissions = prev.modulePermissions?.[side] || {
        canView: true,
        canEdit: true,
        canDelete: false,
        canPrint: true,
      };
      const updatedSidePerm: ModuleActionPermissions = {
        ...currentSidePerm,
        [actionKey]: !currentSidePerm[actionKey],
      };
      const nextModPerms = {
        ...(prev.modulePermissions || {}),
        [side]: updatedSidePerm,
      };

      // Sync aggregate flags from checked modules
      const activePerms = prev.allowedSides.map(
        (s) => nextModPerms[s] || { canView: true, canEdit: false, canDelete: false, canPrint: false }
      );
      return {
        ...prev,
        canView: activePerms.some((p) => p.canView),
        canEdit: activePerms.some((p) => p.canEdit),
        canDelete: activePerms.some((p) => p.canDelete),
        canPrint: activePerms.some((p) => p.canPrint),
        modulePermissions: nextModPerms,
      };
    });
  };

  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !usermail.trim()) return;

    const uid = editingUid || `USR-${Date.now().toString(36).toUpperCase()}`;
    await upsertUserAccess({
      uid,
      company: 'HOTPACK GLOBAL',
      branch: '15 DXB DIP',
      username: username.trim(),
      usermail: usermail.trim().toLowerCase(),
      pin: '1234',
      role,
      access: permissions.allowedSides,
      permissions,
    });

    setSavedBanner(`Saved access for ${username.trim()}.`);
    setTimeout(() => setSavedBanner(null), 2500);
    handleResetForm();
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 h-[calc(100vh-84px)] overflow-hidden">
      {/* Left: Progressive Role & Access Setup */}
      <div className="lg:col-span-5 h-full min-h-0 flex flex-col">
        <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs overflow-hidden flex flex-col h-full min-h-0">
          <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between shrink-0 bg-white">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">
              {editingUid ? 'Edit Role & Access' : 'Setup Role & Access'}
            </h3>
            {editingUid && (
              <button
                type="button"
                onClick={handleResetForm}
                className="text-xs font-semibold text-blue-600 hover:underline cursor-pointer"
              >
                New User
              </button>
            )}
          </div>

          <form onSubmit={handleSaveUser} className="p-5 space-y-4 flex-1 min-h-0 overflow-y-auto">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-600 mb-1">
                  Username *
                </label>
                <input
                  type="text"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Sayooj"
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-600 mb-1">
                  Email *
                </label>
                <input
                  type="email"
                  required
                  value={usermail}
                  onChange={(e) => setUsermail(e.target.value)}
                  placeholder="user@hotpackglobal.com"
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg font-mono"
                />
              </div>
            </div>

            {/* Step 1: Select Role */}
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-600 mb-1.5">
                1. Select Role
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {MAIN_ROLES.map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => handleRoleSelect(r)}
                    className={`py-2 px-2.5 rounded-lg text-xs font-bold border transition-all cursor-pointer ${
                      role === r
                        ? 'bg-blue-600 text-white border-blue-600'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {r}
                  </button>
                ))}
              </div>
            </div>

            {/* Step 2 & 3: Check Access Required -> Reveal View / Edit / Delete / Print */}
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-600 mb-1.5">
                2. Select Required Access & Permissions
              </label>
              <div className="space-y-2.5">
                {ALL_SIDES.map((side) => {
                  const isChecked = permissions.allowedSides.includes(side);
                  const sidePerm: ModuleActionPermissions =
                    permissions.modulePermissions?.[side] || {
                      canView: true,
                      canEdit: true,
                      canDelete: false,
                      canPrint: true,
                    };

                  return (
                    <div
                      key={side}
                      className={`rounded-xl border transition-all ${
                        isChecked
                          ? 'border-blue-300 bg-blue-50/30'
                          : 'border-slate-200 bg-slate-50/60'
                      }`}
                    >
                      {/* Access Checkbox Header */}
                      <label className="flex items-center justify-between px-3.5 py-2.5 cursor-pointer select-none">
                        <div className="flex items-center gap-2.5">
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => toggleSideAccess(side)}
                            className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                          />
                          <span className="text-xs font-bold text-slate-900">
                            {side}
                          </span>
                        </div>
                        <span className="text-[11px] text-slate-400">
                          {isChecked ? 'Access Enabled' : 'No Access'}
                        </span>
                      </label>

                      {/* Dynamically Revealed View / Edit / Delete / Print Checkboxes when Checked */}
                      {isChecked && (
                        <div className="px-3.5 pb-3 pt-1.5 border-t border-blue-200/60 grid grid-cols-4 gap-2">
                          {(
                            [
                              { key: 'canView', label: 'View' },
                              { key: 'canEdit', label: 'Edit' },
                              { key: 'canDelete', label: 'Delete' },
                              { key: 'canPrint', label: 'Print' },
                            ] as const
                          ).map((act) => (
                            <label
                              key={act.key}
                              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
                                sidePerm[act.key]
                                  ? 'bg-white border-blue-500 text-blue-700 shadow-2xs'
                                  : 'bg-white/60 border-slate-200 text-slate-500'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={sidePerm[act.key]}
                                onChange={() => toggleModuleAction(side, act.key)}
                                className="w-3.5 h-3.5 rounded text-blue-600"
                              />
                              <span>{act.label}</span>
                            </label>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {savedBanner && (
              <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 font-medium flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                <span>{savedBanner}</span>
              </div>
            )}

            <button
              type="submit"
              className="w-full py-2.5 px-4 bg-blue-600 hover:bg-blue-700 text-white font-semibold text-sm rounded-lg shadow-xs flex items-center justify-center gap-2 cursor-pointer"
            >
              <UserPlus className="w-4 h-4" />
              {editingUid ? 'Update Access' : 'Save Access'}
            </button>
          </form>
        </div>
      </div>

      {/* Right: Clean User Directory */}
      <div className="lg:col-span-7 h-full min-h-0 flex flex-col">
        <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs overflow-hidden flex flex-col h-full min-h-0">
          <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between shrink-0 bg-white">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">
              Accounts ({userAccess.length})
            </h3>
          </div>

          <div className="flex-1 min-h-0 overflow-auto">
            <table className="w-full text-left border-collapse">
              <thead className="sticky top-0 z-10 bg-slate-50 shadow-[0_1px_0_0_#e2e8f0]">
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="py-2.5 px-4 bg-slate-50">Username</th>
                  <th className="py-2.5 px-4 bg-slate-50">Role</th>
                  <th className="py-2.5 px-4 bg-slate-50">Access & Actions</th>
                  <th className="py-2.5 px-4 text-right bg-slate-50">Manage</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {userAccess.map((u) => {
                  const p = u.permissions || getDefaultGranularPermissions(u.role);
                  const isCurrent =
                    u.usermail.toLowerCase() === currentUserEmail.toLowerCase();
                  return (
                    <tr
                      key={u.uid}
                      className={
                        isCurrent ? 'bg-blue-50/40' : 'hover:bg-slate-50/80'
                      }
                    >
                      <td className="py-3 px-4">
                        <div className="font-bold text-slate-900">{u.username}</div>
                        <div className="text-[11px] font-mono text-slate-400">
                          {u.usermail}
                        </div>
                      </td>
                      <td className="py-3 px-4 font-semibold text-slate-700">
                        {u.role}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex flex-wrap gap-1.5">
                          {p.allowedSides.map((s) => {
                            const mp = p.modulePermissions?.[s] || {
                              canView: p.canView,
                              canEdit: p.canEdit,
                              canDelete: p.canDelete,
                              canPrint: p.canPrint,
                            };
                            const flags = [
                              mp.canView && 'V',
                              mp.canEdit && 'E',
                              mp.canDelete && 'D',
                              mp.canPrint && 'P',
                            ]
                              .filter(Boolean)
                              .join('/');
                            return (
                              <span
                                key={s}
                                className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-mono text-[11px]"
                              >
                                {s} ({flags})
                              </span>
                            );
                          })}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setCurrentUserEmail(u.usermail)}
                            className={`px-2 py-1 rounded text-[11px] font-semibold cursor-pointer ${
                              isCurrent
                                ? 'bg-blue-600 text-white'
                                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                            }`}
                          >
                            {isCurrent ? 'Active' : 'Switch'}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleEditUser(u)}
                            className="p-1.5 text-slate-500 hover:text-blue-600 rounded cursor-pointer"
                            title="Edit"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteUserAccess(u.uid)}
                            className="p-1.5 text-slate-400 hover:text-rose-600 rounded cursor-pointer"
                            title="Delete"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};

/**
 * 2. SEPARATE APPROVAL MASTER MODULE
 */
export const ApprovalMasterModule: React.FC = () => {
  const {
    approvalRules,
    approvalRequests,
    toggleApprovalRule,
    reviewApprovalRequest,
    currentPermissions,
  } = useErpData();

  return (
    <div className="flex flex-col h-[calc(100vh-84px)] overflow-hidden gap-4">
      {/* Approval Gate Rules (Static Top Box) */}
      <div className="bg-white rounded-xl border border-slate-200/80 p-5 shadow-xs shrink-0">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-blue-600" />
            Approval Master Rules
          </h3>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {approvalRules.map((rule) => (
            <label
              key={rule.key}
              className={`p-3 rounded-xl border flex items-center justify-between cursor-pointer transition-all ${
                rule.requireApproval
                  ? 'border-blue-500 bg-blue-50/40'
                  : 'border-slate-200 bg-slate-50/50 hover:bg-slate-50'
              }`}
            >
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                  {rule.side}
                </span>
                <span className="text-xs font-semibold text-slate-900">
                  {rule.label}
                </span>
              </div>
              <input
                type="checkbox"
                checked={rule.requireApproval}
                onChange={(e) => toggleApprovalRule(rule.key, e.target.checked)}
                className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500"
              />
            </label>
          ))}
        </div>
      </div>

      {/* Approval Requests Table with Static Header and Scrollable Body */}
      <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs overflow-hidden flex-1 min-h-0 flex flex-col">
        <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between shrink-0 bg-white">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">
            Approval Requests ({approvalRequests.length})
          </h3>
        </div>

        <div className="flex-1 min-h-0 overflow-auto">
          <table className="w-full text-left border-collapse">
            <thead className="sticky top-0 z-10 bg-slate-50 shadow-[0_1px_0_0_#e2e8f0]">
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <th className="py-2.5 px-4 bg-slate-50">Module</th>
                <th className="py-2.5 px-4 bg-slate-50">Product Code</th>
                <th className="py-2.5 px-4 bg-slate-50">Brand</th>
                <th className="py-2.5 px-4 bg-slate-50">Description</th>
                <th className="py-2.5 px-4 bg-slate-50">Unit</th>
                <th className="py-2.5 px-4 text-right bg-slate-50">Qty</th>
                <th className="py-2.5 px-4 bg-slate-50">Status</th>
                <th className="py-2.5 px-4 text-right bg-slate-50">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {approvalRequests.map((req) => {
                const p = req.payload || {};
                const productCode = String(
                  p['Product Code'] ?? p.PRODUCT_CODE ?? p['PRODUCT CODE'] ?? '—'
                );
                const brand = String(
                  p.Brand ?? p['RM Supplier'] ?? p['PAPER SUPPLIER'] ?? 'HOTPACK'
                );
                const description = String(
                  p.Description ?? p['PRODUCT DESCRIPTION'] ?? req.summary ?? '—'
                );
                const unit = String(p.Unit ?? p.UNIT ?? 'CTN');
                const qty = Number(
                  p.QTY ?? p.Qty ?? p.Transfer_QTY ?? p.QTY_IN_STOCK ?? 0
                );

                return (
                  <tr key={req.approval_uid} className="hover:bg-slate-50/80">
                    <td className="py-3 px-4 font-semibold text-slate-800">
                      {req.moduleLabel}
                    </td>
                    <td className="py-3 px-4 font-mono font-semibold text-slate-900">
                      {productCode}
                    </td>
                    <td className="py-3 px-4 text-slate-700">{brand}</td>
                    <td className="py-3 px-4 text-slate-600">{description}</td>
                    <td className="py-3 px-4 font-mono text-slate-600">{unit}</td>
                    <td className="py-3 px-4 text-right font-mono font-bold text-slate-900">
                      {qty.toLocaleString()}
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`text-[11px] font-bold uppercase ${
                          req.status === 'APPROVED'
                            ? 'text-emerald-700'
                            : req.status === 'REJECTED'
                            ? 'text-rose-700'
                            : 'text-amber-700'
                        }`}
                      >
                        {req.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      {req.status === 'PENDING' && currentPermissions.canApprove ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              reviewApprovalRequest(req.approval_uid, 'APPROVED')
                            }
                            className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                          >
                            <Check className="w-3 h-3" />
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              reviewApprovalRequest(req.approval_uid, 'REJECTED')
                            }
                            className="px-2.5 py-1 rounded bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                          >
                            <XCircle className="w-3 h-3" />
                            Reject
                          </button>
                        </div>
                      ) : (
                        <span className="text-[11px] text-slate-400">
                          {req.reviewedBy || '—'}
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
