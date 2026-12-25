import { AddTexts } from '@/components/texts/AddTexts';
import budget from '@/messages/en.budget.json';
import { Budget } from './Budget';
import type { TabProps } from './TripPage';

/** The budget with its texts. */
export default function BudgetTab(props: TabProps) {
  return (
    <AddTexts texts={budget}>
      <Budget {...props} />
    </AddTexts>
  );
}
