import { Icon } from '../components/icons.js';
import { useT } from '../i18n/i18n.js';
import { IconButton } from '../ui/IconButton.js';
import { useTheme } from './ThemeContext.js';

export function ThemeToggle() {
  const t = useT();
  const { scheme, toggleTheme } = useTheme();
  const label =
    scheme === 'dark' ? t('theme.switchToLight') : t('theme.switchToDark');
  return (
    <IconButton
      className="theme-toggle"
      label={label}
      tooltip
      onClick={toggleTheme}
    >
      {scheme === 'dark' ? (
        <Icon name="sun" size={18} />
      ) : (
        <Icon name="moon" size={18} />
      )}
    </IconButton>
  );
}
