import {
  Chart as ChartJS, CategoryScale, LinearScale, BarElement,
  Title, Tooltip, Legend
} from 'chart.js';
import { Bar } from 'react-chartjs-2';

ChartJS.register(CategoryScale, LinearScale, BarElement, Title, Tooltip, Legend);

export default function WeeklyCaloriesChart({ labels, data, isLight, calorieGoal }) {
  const chartData = {
    labels,
    datasets: [{
      label: 'Calories',
      data,
      backgroundColor: data.map((_, i) => (
        i === 6
          ? (isLight ? '#237A4D' : '#79D8A0')
          : (isLight ? '#C9DEC9' : '#2F4236')
      )),
      borderRadius: 6,
    }],
  };

  const chartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: isLight ? '#FFFFFF' : '#1D2922',
        borderColor: isLight ? '#DCE5DD' : '#34463A',
        borderWidth: 1,
        titleColor: isLight ? '#203028' : '#EDF4EF',
        bodyColor: isLight ? '#53665B' : '#ADBCB2',
      },
    },
    scales: {
      x: { grid: { display: false }, ticks: { color: isLight ? '#53665B' : '#ADBCB2' } },
      y: {
        grid: { color: isLight ? '#DCE5DD' : 'rgba(52, 70, 58, 0.5)' },
        ticks: { color: isLight ? '#53665B' : '#ADBCB2' },
        suggestedMax: Math.max((calorieGoal || 2000) * 1.15, ...data, 500),
      },
    },
  };

  return <Bar data={chartData} options={chartOptions} />;
}
