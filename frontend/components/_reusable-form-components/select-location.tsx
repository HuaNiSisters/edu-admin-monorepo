import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { formatValuesRemoveUnderscores } from "@/utils/text-utils";
import type { ComponentProps } from "react";

interface SelectLocationProps {
  triggerProps?: ComponentProps<typeof SelectTrigger>;
  options: string[];
  value?: string;
  onChange?: (value: string) => void;
  disabled?: boolean;
}

const SelectLocation = (props: SelectLocationProps) => {
  const { triggerProps, options, value, onChange, disabled } = props;
  const locationName = value ? formatValuesRemoveUnderscores(value) : "";

  return (
    <Select value={value} onValueChange={onChange} disabled={disabled}>
      <SelectTrigger {...triggerProps} className="w-full min-w-0">
        <span className="min-w-0 flex-1 truncate text-left">
          <SelectValue>{locationName}</SelectValue>
        </span>
      </SelectTrigger>
      <SelectContent>
        <SelectGroup>
          <SelectLabel>Locations</SelectLabel>
          {options?.map((option) => (
            <SelectItem key={option} value={option}>
              {formatValuesRemoveUnderscores(option)}
            </SelectItem>
          ))}
        </SelectGroup>
      </SelectContent>
    </Select>
  );
};

export { SelectLocation };
