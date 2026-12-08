import { addFoodReport } from '../data/storage';
import FeedbackModal from './FeedbackModal';

export default function ReportFoodModal({ food, onClose }) {
  if (!food) return null;

  return (
    <FeedbackModal
      open={Boolean(food)}
      initialCategory="incorrect_food"
      initialFood={food}
      onClose={onClose}
      onSubmitted={({ message: note, submission }) => {
        // Keep local history entry in sync too
        addFoodReport({
          foodId: food.foodId || food.id || null,
          foodName: food.name,
          sourceLabel: food.sourceLabel || food.source || 'Unknown',
          currentCalories: food.calories ?? null,
          issueType: 'Food nutrition report',
          note,
          ticketId: submission?.id || null,
        });
      }}
    />
  );
}
