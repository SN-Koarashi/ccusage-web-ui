"use client";

import { forwardRef } from "react";
import Button, { type ButtonProps } from "@mui/material/Button";
import ArrowDropDown from "@mui/icons-material/ArrowDropDown";

import { m3 } from "@/theme/m3Tokens.generated";

/** M3 filter chip with a menu: 32px, 8px corners, tonal fill when active. */
export const FilterButton = forwardRef<HTMLButtonElement, ButtonProps & { active?: boolean }>(
  function FilterButton({ active = false, sx, ...props }, ref) {
    return (
      <Button
        ref={ref}
        variant="outlined"
        endIcon={<ArrowDropDown />}
        aria-haspopup="menu"
        {...props}
        sx={[
          {
            height: 32,
            borderRadius: "8px",
            px: 1.5,
            color: m3.onSurfaceVariant,
            borderColor: m3.outline,
            whiteSpace: "nowrap",
          },
          active && {
            bgcolor: m3.secondaryContainer,
            color: m3.onSecondaryContainer,
            borderColor: "transparent",
            "&:hover": { bgcolor: m3.secondaryContainer, borderColor: "transparent" },
          },
          ...(Array.isArray(sx) ? sx : [sx]),
        ]}
      />
    );
  },
);
