import { useCallback, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { format } from 'date-fns';
import { BudgetManager } from '@/components/budgets/BudgetManager';
import { CategoryManager } from '@/components/categories/CategoryManager';
import { MaterialIcon } from '@/components/ui/MaterialIcon';
import { useAppData } from '@/store/AppDataContext';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { ViewTransition } from '@/components/ui/ViewTransition';

const tabs = [{ value: 'overview', label: 'Overview' }, { value: 'categories', label: 'Categories' }] as const;
export function BudgetsPage() {
  const { canPerformServerActions } = useAppData();
  const [params, setParams] = useSearchParams();
  const requestedView = params.get('view');
  const view = requestedView === 'categories' ? 'categories' : 'overview';
  const [month, setMonth] = useState(format(new Date(), 'yyyy-MM'));
  const [createRequest, setCreateRequest] = useState(0);
  const createHandled = useCallback(() => setCreateRequest(0), []);
  const changeView = (next: string) => setParams(next === 'overview' ? {} : { view: next });
  return <div className="budgets-screen">
    <header className="budget-page-header"><h1>Budgets</h1><button type="button" className="budget-add" disabled={!canPerformServerActions} onClick={() => { changeView('categories'); setCreateRequest((value) => value + 1); }}><MaterialIcon name="add" className="text-[18px]" />Add category</button></header>
    <SegmentedControl label="Budget views" value={view} options={tabs} onChange={changeView} panelId="budget-view" />
    {view === 'overview' && <label className="budget-month"><span className="sr-only">Month</span><input aria-label="Month" type="month" value={month} max={format(new Date(), 'yyyy-MM')} onChange={(event) => { if (event.target.value) setMonth(event.target.value); }} /></label>}
    <ViewTransition viewKey={view} id="budget-view" labelledBy={`budget-view-tab-${view}`}>
      {view === 'categories' ? <CategoryManager embedded createRequest={createRequest} onCreateHandled={createHandled} /> : <BudgetManager month={month} onViewCategories={() => changeView('categories')} />}
    </ViewTransition>
  </div>;
}
