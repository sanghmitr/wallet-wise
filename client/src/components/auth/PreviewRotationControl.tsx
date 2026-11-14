import { MaterialIcon } from '@/components/ui/MaterialIcon';

export function PreviewRotationControl({ paused, onToggle }: { paused: boolean; onToggle: () => void }) {
  return <button type="button" className="landing-rotation-control" onClick={onToggle} aria-label={paused ? 'Resume automatic tab rotation' : 'Pause automatic tab rotation'} aria-pressed={paused} title={paused ? 'Resume automatic tab rotation' : 'Pause automatic tab rotation'}><MaterialIcon name={paused ? 'play_arrow' : 'pause'} className="text-[18px]" /></button>;
}
