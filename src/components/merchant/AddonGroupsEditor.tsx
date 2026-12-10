"use client";

import { Plus, Trash2 } from "lucide-react";
import type { ValidatedAddonGroupInput, MenuDiet } from "@/lib/menu-admin";

export function AddonGroupsEditor({
  groups,
  onChange,
  disabled = false,
}: {
  groups: ValidatedAddonGroupInput[];
  onChange: (next: ValidatedAddonGroupInput[]) => void;
  disabled?: boolean;
}) {
  const addGroup = () => {
    onChange([
      ...groups,
      {
        name: "",
        min_select: 0,
        max_select: 2,
        addons: [{ name: "", price: 0, diet: "veg" }],
      },
    ]);
  };

  const removeGroup = (groupIdx: number) => {
    onChange(groups.filter((_, idx) => idx !== groupIdx));
  };

  const updateGroup = (groupIdx: number, patch: Partial<ValidatedAddonGroupInput>) => {
    onChange(groups.map((g, idx) => (idx === groupIdx ? { ...g, ...patch } : g)));
  };

  const addOption = (groupIdx: number) => {
    const target = groups[groupIdx];
    updateGroup(groupIdx, {
      addons: [...target.addons, { name: "", price: 0, diet: "veg" }],
    });
  };

  const removeOption = (groupIdx: number, optionIdx: number) => {
    const target = groups[groupIdx];
    updateGroup(groupIdx, {
      addons: target.addons.filter((_, idx) => idx !== optionIdx),
    });
  };

  const updateOption = (
    groupIdx: number,
    optionIdx: number,
    patch: Partial<{ name: string; price: number; diet: MenuDiet }>
  ) => {
    const target = groups[groupIdx];
    updateGroup(groupIdx, {
      addons: target.addons.map((a, idx) => (idx === optionIdx ? { ...a, ...patch } : a)),
    });
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <p className="text-xs font-extrabold uppercase text-text-secondary">
          Custom Add-on Groups ({groups.length})
        </p>
        <button
          type="button"
          disabled={disabled || groups.length >= 15}
          onClick={addGroup}
          className="min-h-[36px] px-3 rounded-xs bg-brand-secondary text-text-onSecondary text-xs font-extrabold inline-flex items-center gap-1 disabled:opacity-50"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Add Add-on Group</span>
        </button>
      </div>

      {groups.length === 0 && (
        <p className="text-xs text-text-muted">
          No custom add-on groups yet. Standard Fries, Shake, Addons &amp; Beverages are attached automatically.
        </p>
      )}

      {groups.map((group, groupIdx) => (
        <div
          key={groupIdx}
          className="p-3 rounded-xs border border-border-muted bg-surface-raised space-y-3"
        >
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 items-end">
            <div className="sm:col-span-2 space-y-1">
              <label className="block text-[11px] font-bold">Group Name</label>
              <input
                type="text"
                required
                maxLength={60}
                disabled={disabled}
                placeholder="e.g. Extra Toppings or Choice of Dip"
                value={group.name}
                onChange={(e) => updateGroup(groupIdx, { name: e.target.value })}
                className="w-full min-h-[38px] px-2.5 rounded-xs border border-border-muted bg-surface-base text-xs font-bold"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-[11px] font-bold">Min / Max Select</label>
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  min={0}
                  max={20}
                  disabled={disabled}
                  aria-label="Min select"
                  value={group.min_select}
                  onChange={(e) => updateGroup(groupIdx, { min_select: Math.max(0, Number(e.target.value) || 0) })}
                  className="w-16 min-h-[38px] px-2 rounded-xs border border-border-muted bg-surface-base text-xs font-bold"
                />
                <span className="text-xs font-bold text-text-muted">–</span>
                <input
                  type="number"
                  min={1}
                  max={20}
                  disabled={disabled}
                  aria-label="Max select"
                  value={group.max_select}
                  onChange={(e) => updateGroup(groupIdx, { max_select: Math.max(1, Number(e.target.value) || 1) })}
                  className="w-16 min-h-[38px] px-2 rounded-xs border border-border-muted bg-surface-base text-xs font-bold"
                />
              </div>
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                disabled={disabled}
                onClick={() => removeGroup(groupIdx)}
                className="min-h-[38px] px-3 rounded-xs border border-status-error/40 text-status-error text-xs font-bold inline-flex items-center gap-1"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Remove Group</span>
              </button>
            </div>
          </div>

          <div className="space-y-2">
            {group.addons.map((addon, optionIdx) => (
              <div key={optionIdx} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                <input
                  type="text"
                  required
                  maxLength={60}
                  disabled={disabled}
                  placeholder="Option name (e.g. Extra Cheese)"
                  value={addon.name}
                  onChange={(e) => updateOption(groupIdx, optionIdx, { name: e.target.value })}
                  className="sm:col-span-6 min-h-[38px] px-2.5 rounded-xs border border-border-muted bg-surface-base text-xs font-semibold"
                />
                <div className="sm:col-span-3 flex items-center border border-border-muted rounded-xs bg-surface-base h-[38px] px-2">
                  <span className="text-xs font-bold text-text-secondary mr-1">₹</span>
                  <input
                    type="number"
                    min={0}
                    max={10000}
                    step="any"
                    required
                    disabled={disabled}
                    aria-label="Add-on price"
                    value={addon.price}
                    onChange={(e) => updateOption(groupIdx, optionIdx, { price: Math.max(0, Number(e.target.value) || 0) })}
                    className="w-full text-xs font-bold focus:outline-none bg-transparent"
                  />
                </div>
                <select
                  disabled={disabled}
                  aria-label="Add-on diet"
                  value={addon.diet}
                  onChange={(e) => updateOption(groupIdx, optionIdx, { diet: e.target.value as MenuDiet })}
                  className="sm:col-span-2 min-h-[38px] px-2 rounded-xs border border-border-muted bg-surface-base text-xs font-bold"
                >
                  <option value="veg">Veg</option>
                  <option value="nonveg">Non-Veg</option>
                  <option value="egg">Egg</option>
                </select>
                <button
                  type="button"
                  disabled={disabled || group.addons.length <= 1}
                  onClick={() => removeOption(groupIdx, optionIdx)}
                  aria-label="Remove option"
                  className="sm:col-span-1 min-h-[38px] rounded-xs border border-border-muted text-status-error inline-flex items-center justify-center disabled:opacity-40"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
            <button
              type="button"
              disabled={disabled || group.addons.length >= 30}
              onClick={() => addOption(groupIdx)}
              className="min-h-[34px] px-3 rounded-xs border border-border-muted bg-surface-base text-xs font-bold inline-flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Option</span>
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}
