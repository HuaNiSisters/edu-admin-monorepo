import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { ComponentProps } from "react";

interface SelectStatusProps {
  triggerProps?: ComponentProps<typeof SelectTrigger>;
  options: string[];
  value?: string;
  onChange?: (value: string) => void;
  disabled?: boolean;
}

const SelectStatus = (props: SelectStatusProps) => {
  const { triggerProps, options, value, onChange, disabled } = props;

  const mapValueToLabel: Record<string, string> = {
    active: "Active",
    inactive: "Inactive",
  };

  return (
    <Select value={value} onValueChange={onChange} disabled={disabled}>
      <SelectTrigger {...triggerProps} className="w-full min-w-0">
        <SelectValue placeholder="Select a status" />
      </SelectTrigger>
      <SelectContent>
        <SelectGroup>
          <SelectLabel>Status</SelectLabel>
          {options?.map((option) => (
            <SelectItem key={option} value={option}>
              {mapValueToLabel[option] || option}
            </SelectItem>
          ))}
        </SelectGroup>
      </SelectContent>
    </Select>
  );
};

export { SelectStatus };
