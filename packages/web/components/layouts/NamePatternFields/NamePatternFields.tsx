import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { InfoHint } from "../InfoHint"

export type NamingMode = "pattern" | "individual"

export interface PlaceholderSpec {
  name: string
  description: string
}

export interface NamePatternFieldsProps {
  /** 入力欄の id の接頭辞(例: `tag-create`)。 */
  idPrefix: string
  /** 何の名前か(例: 「タグ名」)。 */
  noun: string
  mode: NamingMode
  onModeChange: (mode: NamingMode) => void
  pattern: string
  onPatternChange: (value: string) => void
  patternExample: string
  placeholders: readonly PlaceholderSpec[]
  dateFormat: string
  dateFormatOptions: readonly string[]
  onDateFormatChange: (value: string) => void
  datetimeFormat: string
  datetimeFormatOptions: readonly string[]
  onDatetimeFormatChange: (value: string) => void
  /** プレビューが出ているか。個別入力の説明を「入力欄が出る」から「入力を反映する」に替える。 */
  previewReady: boolean
}

const MODE_LABEL: Readonly<Record<NamingMode, string>> = {
  pattern: "パターン",
  individual: "個別入力",
}

function isNamingMode(value: string): value is NamingMode {
  return value === "pattern" || value === "individual"
}

function FormatSelect({
  id,
  label,
  value,
  options,
  onChange,
}: {
  id: string
  label: string
  value: string
  options: readonly string[]
  onChange: (value: string) => void
}) {
  return (
    <div className="flex items-center gap-2">
      <Label
        htmlFor={id}
        className="font-mono text-xs font-normal text-muted-foreground"
      >
        {label}
      </Label>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger id={id} size="sm" className="w-44 font-mono text-xs">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem
              key={option}
              value={option}
              className="font-mono text-xs"
            >
              {option}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}

/**
 * 名前の決め方(パターン/個別入力の排他)と、パターンの入力欄。タグ作成とブランチ作成が使う。
 *
 * プレースホルダのチップは押すとパターンの末尾に足す。日付の書式は、そのプレースホルダを
 * パターンが含むときだけ出す。
 */
export function NamePatternFields({
  idPrefix,
  noun,
  mode,
  onModeChange,
  pattern,
  onPatternChange,
  patternExample,
  placeholders,
  dateFormat,
  dateFormatOptions,
  onDateFormatChange,
  datetimeFormat,
  datetimeFormatOptions,
  onDatetimeFormatChange,
  previewReady,
}: NamePatternFieldsProps) {
  const labelId = `${idPrefix}-naming-label`
  const usesDate = pattern.includes("{date}")
  const usesDatetime = pattern.includes("{datetime}")

  return (
    <div className="flex min-w-0 flex-col gap-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="flex items-center gap-1">
          <span id={labelId} className="text-sm font-medium">
            {noun}の決め方
          </span>
          {mode === "individual" && (
            <InfoHint label={`${noun}の個別入力について`}>
              {previewReady
                ? `一覧の入力欄に${noun}を入れたら、「プレビューを作成」をもう一度押して事前チェックに反映します。入力は画面を離れるまで保持されます。`
                : `プレビューを作成すると、一覧の行ごとに${noun}の入力欄が出ます。入力は画面を離れるまで保持されます。`}
            </InfoHint>
          )}
        </span>
        <ToggleGroup
          type="single"
          variant="outline"
          size="sm"
          value={mode}
          onValueChange={(value) => {
            if (isNamingMode(value)) onModeChange(value)
          }}
          aria-labelledby={labelId}
        >
          {(["pattern", "individual"] as const).map((option) => (
            <ToggleGroupItem key={option} value={option} className="px-3">
              {MODE_LABEL[option]}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>

      {mode === "pattern" ? (
        <>
          <Input
            id={`${idPrefix}-pattern`}
            type="text"
            className="font-mono"
            value={pattern}
            onChange={(event) => onPatternChange(event.target.value)}
            placeholder={`例: ${patternExample}`}
            aria-label={`${noun}のパターン`}
            autoComplete="off"
            spellCheck={false}
          />
          <div className="flex flex-wrap items-center gap-1.5">
            {placeholders.map((placeholder) => (
              <Tooltip key={placeholder.name}>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    className="rounded-md border bg-muted/60 px-1.5 py-0.5 font-mono text-xs text-muted-foreground transition-colors hover:border-ring/60 hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
                    onClick={() =>
                      onPatternChange(`${pattern}${placeholder.name}`)
                    }
                    aria-label={`${placeholder.name} をパターンの末尾に追加(${placeholder.description})`}
                  >
                    {placeholder.name}
                  </button>
                </TooltipTrigger>
                <TooltipContent>{placeholder.description}</TooltipContent>
              </Tooltip>
            ))}
          </div>
          {(usesDate || usesDatetime) && (
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-0.5">
              {usesDate && (
                <FormatSelect
                  id={`${idPrefix}-date-format`}
                  label="{date} の書式"
                  value={dateFormat}
                  options={dateFormatOptions}
                  onChange={onDateFormatChange}
                />
              )}
              {usesDatetime && (
                <FormatSelect
                  id={`${idPrefix}-datetime-format`}
                  label="{datetime} の書式"
                  value={datetimeFormat}
                  options={datetimeFormatOptions}
                  onChange={onDatetimeFormatChange}
                />
              )}
            </div>
          )}
        </>
      ) : null}
    </div>
  )
}
