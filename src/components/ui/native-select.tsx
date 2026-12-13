import type { ComponentProps } from "react";
import { ChevronDownIcon } from "lucide-react";
import { twMerge } from "tailwind-merge";

// shadcn/ui Native Select, adapted for OpenBracket's form and filter layouts.
// Keep refs, labels, form data and keyboard input on the real select. The
// wrapper owns the layout so the icon always follows the width of the field.
type NativeSelectProps = Omit<ComponentProps<"select">, "size" | "multiple"> & {
  size?: "default" | "sm";
  light?: boolean;
};

export function NativeSelect({ className, size = "default", light, ...props }: NativeSelectProps) {
  return (
    <span
      data-slot="native-select-wrapper"
      className={twMerge("relative inline-flex min-w-0 max-w-full items-center align-middle", className)}
    >
      <select
        data-slot="native-select"
        data-size={size}
        className={twMerge(
          "peer h-11 w-full min-w-0 appearance-none truncate rounded-[7px] border ps-2.5 pe-9 text-base leading-5 transition-[border-color,box-shadow] sm:ps-3.5 sm:pe-10 sm:text-sm",
          "focus-visible:border-amber focus-visible:ring-[3px] focus-visible:ring-amber/20 focus-visible:outline-none",
          "aria-invalid:border-crimson aria-invalid:ring-crimson/20 disabled:opacity-65 forced-colors:appearance-auto forced-colors:pe-2 forced-colors:focus-visible:outline-solid",
          light
            ? "border-slate-300 bg-white text-slate-900 scheme-light enabled:not-focus:hover:border-slate-500"
            : "border-field bg-surface text-chalk enabled:not-focus:hover:border-pewter",
          size === "sm" && "pe-8 sm:ps-2.5 sm:pe-8 sm:pointer-fine:h-9 sm:text-[13px]",
        )}
        {...props}
      />
      <ChevronDownIcon
        aria-hidden="true"
        data-slot="native-select-icon"
        className={twMerge(
          "pointer-events-none absolute end-2.5 size-[18px] sm:end-3 select-none peer-disabled:opacity-60 motion-safe:transition-[color,rotate] forced-colors:hidden",
          light
            ? "text-slate-600 peer-[:enabled:hover:not(:focus)]:text-slate-900"
            : "text-pewter peer-[:enabled:hover:not(:focus)]:text-chalk",
          "peer-focus-visible:text-amber peer-[:open]:rotate-180 peer-[:open]:text-amber",
          size === "sm" && "end-2 size-4 sm:end-2",
        )}
      />
    </span>
  );
}

export function NativeSelectOption(props: ComponentProps<"option">) {
  return <option data-slot="native-select-option" {...props} />;
}
