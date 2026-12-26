// Fork customization: a global setting for the spacing between sidebar threads.
/* oxlint-disable t3code/no-untranslated-copy -- fork-only labels stay plain English so rebases never touch upstream translation catalogs */
import {
  applyForkThreadRowSpacing,
  FORK_THREAD_ROW_SPACING_MAX,
  FORK_THREAD_ROW_SPACING_MIN,
  FORK_THREAD_ROW_SPACING_STORAGE_KEY,
  ForkThreadRowSpacing,
} from "../../forkAppearance";
import { useLocalStorage } from "../../hooks/useLocalStorage";
import { Select, SelectItem, SelectPopup, SelectTrigger, SelectValue } from "../ui/select";
import { SettingResetButton, SettingsRow } from "./settingsLayout";

const DEFAULT_VALUE = "default";

export function ForkThreadSpacingRow() {
  const [spacing, setSpacing] = useLocalStorage(
    FORK_THREAD_ROW_SPACING_STORAGE_KEY,
    null,
    ForkThreadRowSpacing,
  );
  const update = (next: number | null) => {
    setSpacing(next);
    applyForkThreadRowSpacing(document.documentElement, next);
  };
  const choices = Array.from(
    { length: FORK_THREAD_ROW_SPACING_MAX - FORK_THREAD_ROW_SPACING_MIN + 1 },
    (_, index) => FORK_THREAD_ROW_SPACING_MIN + index,
  );
  return (
    <SettingsRow
      title={"Thread spacing"}
      description={"Space above and below each thread in the sidebar, for every theme."}
      resetAction={
        spacing !== null ? (
          <SettingResetButton
            ariaLabel={"Reset thread spacing to default"}
            onClick={() => update(null)}
          />
        ) : null
      }
      control={
        <Select
          value={spacing === null ? DEFAULT_VALUE : String(spacing)}
          onValueChange={(next) => {
            if (typeof next !== "string") return;
            update(next === DEFAULT_VALUE ? null : Number(next));
          }}
        >
          <SelectTrigger size="sm" className="w-28 shrink-0" aria-label={"Thread spacing"}>
            <SelectValue>{spacing === null ? "Default" : `${spacing} px`}</SelectValue>
          </SelectTrigger>
          <SelectPopup align="end" alignItemWithTrigger={false}>
            <SelectItem hideIndicator value={DEFAULT_VALUE}>
              Default
            </SelectItem>
            {choices.map((px) => (
              <SelectItem hideIndicator key={px} value={String(px)}>
                {px} px
              </SelectItem>
            ))}
          </SelectPopup>
        </Select>
      }
    />
  );
}
