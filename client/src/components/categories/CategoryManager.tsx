import { useEffect, useRef, useState, type FormEvent } from 'react';
import { EditorSheet } from '@/components/ui/EditorSheet';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { MaterialIcon } from '@/components/ui/MaterialIcon';
import { EmptyState } from '@/components/ui/EmptyState';
import { RowActionMenu } from '@/components/ui/RowActionMenu';
import { useAppData } from '@/store/AppDataContext';
import type { Category } from '@/types/domain';

const iconOptions = [
  'restaurant',
  'directions_car',
  'shopping_bag',
  'receipt_long',
  'inventory_2',
  'medical_services',
  'movie',
  'home_work',
];

const colorOptions = [
  '#5f5e5e',
  '#7a8799',
  '#7a778f',
  '#a79892',
  '#bf7b77',
  '#c98c5d',
  '#b46f8c',
  '#6f8fb5',
  '#4f9a8f',
  '#7ea35f',
  '#d07a6f',
  '#8f78c6',
];

const initialForm = {
  name: '',
  icon: 'restaurant',
  color: '#5f5e5e',
  includeInMonthlyBudget: true,
};

export function CategoryManager({ embedded = false, createRequest = 0, onCreateHandled }: { embedded?: boolean; createRequest?: number; onCreateHandled?: () => void }) {
  const {
    categories,
    saveCategory,
    deleteCategory,
    canPerformServerActions,
  } = useAppData();
  const sortedCategories = [...categories].sort((a, b) => a.name.localeCompare(b.name));
  const [saving, setSaving] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);
  const [draft, setDraft] = useState(initialForm);
  const [editing, setEditing] = useState<Category | null>(null);
  const formCardRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!createRequest) return;
    setDraft(initialForm);
    setEditing(null);
    setEditorOpen(true);
    onCreateHandled?.();
  }, [createRequest, onCreateHandled]);

  function focusComposer() {
    requestAnimationFrame(() => {
      formCardRef.current?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      });
    });
  }

  function resetForm() {
    setDraft(initialForm);
    setEditing(null);
  }

  function startNewCategory() {
    resetForm();
    setEditorOpen(true);
    focusComposer();
  }

  function startEditingCategory(category: Category) {
    setEditorOpen(true);
    setEditing(category);
    setDraft({
      name: category.name,
      icon: category.icon,
      color: category.color,
      includeInMonthlyBudget: category.includeInMonthlyBudget,
    });
    focusComposer();
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!draft.name.trim()) {
      return;
    }

    setSaving(true);
    try {
      const saved = await saveCategory({ name: draft.name.trim(), icon: draft.icon, color: draft.color, includeInMonthlyBudget: draft.includeInMonthlyBudget }, editing?.id);
      if (saved) { resetForm(); setEditorOpen(false); }
    } finally { setSaving(false); }
  }

  return (
    <div className={embedded ? 'space-y-6' : 'space-y-6 pt-2 sm:pt-0'}>
      <section>
        {!embedded && <header className="mb-8">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-on-surface-variant">
                Library
              </p>
              <h1 className="mt-1 text-[1.7rem] font-semibold tracking-tight text-on-surface sm:text-3xl">
                Categories
              </h1>
            </div>

            <Button
              className="gap-2"
              onClick={startNewCategory}
              disabled={saving || !canPerformServerActions}
            >
              <MaterialIcon name="add" filled className="text-[18px]" />
              New Category
            </Button>
          </div>
        </header>}

        {!categories.length ? <EmptyState title="No categories yet" description="Add your first category to organize spending." actionLabel="Add category" onAction={startNewCategory} /> : <div className="category-library">
          {[true, false].map((included) => {
            const group = sortedCategories.filter((category) => category.includeInMonthlyBudget === included);
            if (!group.length) return null;
            return <section key={String(included)}><div className="budget-section-heading"><h2>{included ? 'In monthly budget' : 'Outside monthly budget'}</h2><span className="section-caption">{group.length}</span></div><div className="category-library-grid">
              {group.map((category) => <div className="category-library-tile" key={category.id}>
                <button type="button" className="category-library-edit" onClick={() => startEditingCategory(category)} disabled={saving || !canPerformServerActions} aria-label={`Edit ${category.name}`}><span className="budget-category-icon" style={{ backgroundColor: `${category.color}20`, color: category.color }}><MaterialIcon name={category.icon} className="text-[23px]" /></span><span>{category.name}</span></button>
                <RowActionMenu
                  label={`Actions for ${category.name}`}
                  iconClassName="text-[19px]"
                >
                  {(closeMenu) => (
                    <>
                      <button
                        type="button"
                        disabled={saving || !canPerformServerActions}
                        onClick={() => {
                          closeMenu();
                          startEditingCategory(category);
                        }}
                      >
                        <MaterialIcon name="edit" className="text-[18px]" />
                        Edit category
                      </button>
                      <button
                        type="button"
                        className="text-error"
                        disabled={saving || !canPerformServerActions}
                        onClick={() => {
                          closeMenu();
                          void deleteCategory(category.id);
                        }}
                      >
                        <MaterialIcon name="delete" className="text-[18px]" />
                        Delete category
                      </button>
                    </>
                  )}
                </RowActionMenu>
              </div>)}
            </div></section>;
          })}
        </div>}

      </section>

      <aside className="space-y-6">
        <EditorSheet open={editorOpen} title={editing ? 'Edit category' : 'New category'} onClose={() => { if (!saving) setEditorOpen(false); }}>
        <Card ref={formCardRef} className="bg-surface-container-low">
          {!canPerformServerActions ? (
            <div className="mt-4 rounded-[1.25rem] border border-outline-variant/20 bg-surface-container-lowest px-4 py-3 text-sm text-on-surface-variant">
              Category changes are disabled until the backend is online.
            </div>
          ) : null}

          <form className="mt-6 space-y-5" onSubmit={handleSubmit}>
            <label className="block">
              <span className="text-[11px] font-semibold uppercase tracking-[0.24em] text-on-surface-variant">
                Name
              </span>
              <input
                required
                maxLength={80}
                value={draft.name}
                onChange={(event) =>
                  setDraft((current) => ({ ...current, name: event.target.value }))
                }
                disabled={saving || !canPerformServerActions}
                className="mt-3 w-full rounded-[1.25rem] border-none bg-surface-container-lowest px-4 py-3 text-sm font-medium text-on-surface outline-none"
                placeholder="Food"
              />
            </label>

            <label className="flex items-start gap-3 rounded-[1.25rem] bg-surface-container-lowest px-4 py-4">
              <input
                type="checkbox"
                checked={draft.includeInMonthlyBudget}
                onChange={(event) =>
                  setDraft((current) => ({
                    ...current,
                    includeInMonthlyBudget: event.target.checked,
                  }))
                }
                disabled={saving || !canPerformServerActions}
                className="mt-1 h-4 w-4 rounded border-outline-variant text-primary focus:ring-primary/30"
              />
              <span className="block">
                <span className="text-sm font-semibold text-on-surface">
                  Include this category in monthly budgets
                </span>
                <span className="mt-1 block text-sm leading-6 text-on-surface-variant">
                  Turn this off for tracking buckets like investments, savings, or
                  internal transfers that should stay out of monthly budget usage.
                </span>
              </span>
            </label>

            <details><summary className="min-h-11 cursor-pointer text-sm font-medium text-on-surface-variant">Icon and color</summary>
            <div>
              <span className="text-[11px] font-semibold uppercase tracking-[0.24em] text-on-surface-variant">
                Icon
              </span>
              <div className="mt-3 grid grid-cols-4 gap-3">
                {iconOptions.map((icon) => (
                  <button
                    key={icon}
                    aria-label={icon.replace(/_/g, ' ')}
                    aria-pressed={draft.icon === icon}
                    type="button"
                    onClick={() => setDraft((current) => ({ ...current, icon }))}
                    disabled={saving || !canPerformServerActions}
                    className={`flex h-12 w-full items-center justify-center rounded-2xl transition ${
                      draft.icon === icon
                        ? 'bg-primary text-on-primary'
                        : 'bg-surface-container-lowest text-primary'
                    }`}
                  >
                    <MaterialIcon name={icon} />
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="text-[11px] font-semibold uppercase tracking-[0.24em] text-on-surface-variant">
                Accent
              </span>
              <div className="mt-3 grid grid-cols-5 gap-2">
                {colorOptions.map((color) => (
                  <button
                    key={color}
                    aria-label={`Color ${color}`}
                    aria-pressed={draft.color === color}
                    type="button"
                    onClick={() => setDraft((current) => ({ ...current, color }))}
                    disabled={saving || !canPerformServerActions}
                    className="h-11 w-full rounded-full border-4 border-white shadow-ambient"
                    style={{
                      backgroundColor: color,
                      outline:
                        draft.color === color ? '2px solid rgba(95, 94, 94, 0.5)' : 'none',
                    }}
                  />
                ))}
              </div>
            </div>

            </details>
            <Button type="submit" className="w-full" disabled={saving || !canPerformServerActions}>
              {saving ? 'Saving…' : editing ? 'Save changes' : 'Add category'}
            </Button>
          </form>
        </Card>

        </EditorSheet>

      </aside>
    </div>
  );
}
