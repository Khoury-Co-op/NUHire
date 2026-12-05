import { Card } from '@/app/components/card';
import { Checkbox } from '@/app/components/checkbox';
import Chip from '@/app/components/chip';

interface Props {
  qualifications: string[];
  checked: string[];
  onChange: (checked: string[]) => void;
}

// Renders nothing until the job has qualifications to check.
export default function QualificationsCard({ qualifications, checked, onChange }: Props) {
  if (qualifications.length === 0) return null;
  const met = qualifications.filter((q) => checked.includes(q)).length;
  return (
    <Card className="flex flex-col gap-3 p-5">
      <div className="flex items-center gap-2">
        <h2 className="text-base font-bold leading-6 text-gray-800">Check qualifications</h2>
        <span className="ml-auto">
          <Chip kind="success">
            {met} of {qualifications.length} met
          </Chip>
        </span>
      </div>
      {qualifications.map((qualification) => (
        <Checkbox
          key={qualification}
          label={qualification}
          checked={checked.includes(qualification)}
          onChange={(on) =>
            onChange(on ? [...checked, qualification] : checked.filter((q) => q !== qualification))
          }
        />
      ))}
    </Card>
  );
}
