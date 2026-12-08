/* =====================================================================
   THE APP'S ON/OFF SWITCH
   Every switch in the app is this one, so they all look the same: when on,
   an orange track with a TEAL knob; when off, a gray track with a white
   knob. It takes everything React Native's own Switch takes.
   ===================================================================== */

import { Platform, Switch, type SwitchProps } from 'react-native';
import { useColors } from '@/hooks/useTheme';

// The knob's color when a switch is on
const KNOB_ON = '#009688';
const KNOB_OFF = '#ffffff';

export default function AppSwitch(props: SwitchProps) {
  const colors = useColors();
  return (
    <Switch
      {...props}
      trackColor={{ false: colors.switchTrack, true: colors.accent }}
      // The phone app uses one knob color, so it is chosen by whether the switch is on
      thumbColor={props.value ? KNOB_ON : KNOB_OFF}
      // The website colors the "on" knob with a setting of its own, which the phone version doesn't list
      {...(Platform.OS === 'web' ? { activeThumbColor: KNOB_ON } : {})}
    />
  );
}
