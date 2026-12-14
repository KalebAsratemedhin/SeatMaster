"use client";

import * as React from "react";
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { DayPicker, getDefaultClassNames } from "react-day-picker";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export type CalendarProps = React.ComponentProps<typeof DayPicker>;

function Calendar({
  className,
  classNames,
  showOutsideDays = true,
  ...props
}: CalendarProps) {
  const defaultClassNames = getDefaultClassNames();

  return (
    <DayPicker
      showOutsideDays={showOutsideDays}
      className={cn(
        "relative bg-background group/calendar p-3 [--cell-size:--spacing(8)]",
        className
      )}
      classNames={{
        ...defaultClassNames,
        root: cn("w-fit", defaultClassNames.root),
        months: cn("flex flex-col gap-4 sm:flex-row", defaultClassNames.months),
        month: cn("flex flex-col gap-4", defaultClassNames.month),
        month_caption: cn(
          "flex h-(--cell-size) items-center justify-center px-(--cell-size)",
          defaultClassNames.month_caption
        ),
        nav: cn(
          // Pinned inside the root padding so the arrows line up with the first and last day columns.
          "absolute inset-x-3 top-3 z-10 flex h-(--cell-size) items-center justify-between",
          defaultClassNames.nav
        ),
        button_previous: cn(
          buttonVariants({ variant: "ghost" }),
          "size-(--cell-size) p-0 disabled:pointer-events-none disabled:opacity-30",
          defaultClassNames.button_previous
        ),
        button_next: cn(
          buttonVariants({ variant: "ghost" }),
          "size-(--cell-size) p-0 disabled:pointer-events-none disabled:opacity-30",
          defaultClassNames.button_next
        ),
        caption_label: cn("text-sm font-medium", defaultClassNames.caption_label),
        weekdays: cn("flex", defaultClassNames.weekdays),
        weekday: cn(
          "text-muted-foreground rounded-md w-(--cell-size) font-normal text-[0.8rem]",
          defaultClassNames.weekday
        ),
        week: cn("flex mt-2 w-full", defaultClassNames.week),
        day: cn(
          "group/day relative w-(--cell-size) h-(--cell-size) p-0 text-center text-sm focus-within:relative",
          defaultClassNames.day
        ),
        day_button: cn(
          buttonVariants({ variant: "ghost" }),
          // react-day-picker v9 sets data-selected/today/outside/disabled on the day cell, not the button.
          "size-(--cell-size) p-0 font-normal group-data-[today]/day:bg-accent group-data-[today]/day:font-semibold group-data-[today]/day:text-accent-foreground group-data-[outside]/day:text-muted-foreground group-data-[outside]/day:opacity-50 group-data-[disabled]/day:pointer-events-none group-data-[disabled]/day:text-muted-foreground group-data-[disabled]/day:opacity-40 group-data-[selected]/day:bg-primary group-data-[selected]/day:font-medium group-data-[selected]/day:text-primary-foreground group-data-[selected]/day:opacity-100 group-data-[selected]/day:hover:bg-primary group-data-[selected]/day:hover:text-primary-foreground",
          defaultClassNames.day_button
        ),
        ...classNames,
      }}
      components={{
        Chevron: ({ orientation, ...p }) =>
          orientation === "left" ? (
            <ChevronLeftIcon className="size-4" {...p} />
          ) : (
            <ChevronRightIcon className="size-4" {...p} />
          ),
      }}
      {...props}
    />
  );
}
Calendar.displayName = "Calendar";

export { Calendar };
