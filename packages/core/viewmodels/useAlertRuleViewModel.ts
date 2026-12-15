import { useRouter } from 'expo-router';
import { usePaths } from '../navigation/paths';
import { useState } from 'react';
import { shortAddress } from '../domain/config';
import { parseThreshold } from '../domain/threshold';
import { useStoreSelector } from '../state/hooks';
import { useSession } from '../state/SessionProvider';
import { THRESHOLD_PRESETS, thresholdInputFromRule, thresholdPreview } from './presenters';

export interface AlertRuleViewModel {
  readonly label: string;
  readonly shortAddress: string;
  readonly profileName: string;
  readonly input: string;
  readonly enabled: boolean;
  /** Shown once the field was left or a save was attempted. */
  readonly error: string | null;
  /** Positive inline feedback while the amount is valid: the rule in words, amount in full. */
  readonly preview: string | null;
  readonly presets: readonly { readonly value: string; readonly selected: boolean }[];
  readonly setInput: (t: string) => void;
  readonly selectPreset: (value: string) => void;
  readonly setEnabled: (on: boolean) => void;
  readonly onBlur: () => void;
  readonly save: () => void;
}

export function useAlertRuleViewModel(address: string, label: string): AlertRuleViewModel {
  const session = useSession();
  const router = useRouter();
  const paths = usePaths();
  const rule = useStoreSelector(session.alerts.state, (s) => s.rules[address]);
  const [input, setInput] = useState(() => thresholdInputFromRule(rule));
  const [enabled, setEnabled] = useState(rule?.enabled ?? true);
  const [touched, setTouched] = useState(false);
  const validation = parseThreshold(input);

  const save = () => {
    setTouched(true);
    const res = session.alerts.setRule(address, input, enabled, rule ? { kind: rule.kind, coin: rule.coin, side: rule.side } : undefined);
    if (!res.ok) return;
    if (router.canGoBack()) router.back();
    else router.replace(paths.wallet(address));
  };

  return {
    label,
    shortAddress: shortAddress(address),
    profileName: session.profile.name,
    input,
    enabled,
    error: touched && !validation.ok ? validation.error : null,
    preview: thresholdPreview(validation),
    presets: THRESHOLD_PRESETS.map((value) => ({ value, selected: input === value })),
    setInput,
    selectPreset: (value) => {
      setInput(value);
      setTouched(false);
    },
    setEnabled,
    onBlur: () => setTouched(true),
    save,
  };
}
