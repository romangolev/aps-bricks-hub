import { describe, expect, it } from 'vitest';
import { useSettings } from '../settings/SettingsContext.js';
import { fireEvent, render, screen } from '../test/render.js';
import { translateNow } from './i18n.js';

function Switch() {
  const { setSetting } = useSettings();
  return (
    <button type="button" onClick={() => setSetting('language', 'de')}>
      Switch
    </button>
  );
}

describe('translateNow', () => {
  it('follows the provider language without reading storage', () => {
    render(<Switch />);
    expect(translateNow('settings.title')).toBe('Settings');
    fireEvent.click(screen.getByText('Switch'));
    expect(translateNow('settings.title')).toBe('Einstellungen');
  });
});
