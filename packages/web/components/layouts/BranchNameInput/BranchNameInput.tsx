"use client"

import { useBranchNameInput } from "./hooks/useBranchNameInput"
import {
  PresentationalBranchNameInput,
  type PresentationalBranchNameInputProps,
} from "./PresentationalBranchNameInput"

export interface BranchNameInputProps
  extends Omit<PresentationalBranchNameInputProps, "view"> {
  onValueChange: (value: string) => void
}

export function BranchNameInput({
  value,
  onValueChange,
  ...rest
}: BranchNameInputProps) {
  const view = useBranchNameInput({ value, onValueChange })
  return <PresentationalBranchNameInput {...rest} value={value} view={view} />
}
